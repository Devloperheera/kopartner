import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Eye, Edit2, Save, X, Loader2,
  CheckCircle, AlertCircle,
  Calendar, User,
  RefreshCw, Download, Trash2,
  ChevronLeft, ChevronRight,
  Filter, Users, Package, Star
} from 'lucide-react';
import { adminAxios, API, downloadAdminFile } from '../../utils/adminAxios';
import { Can } from './access/AdminAccess';

const AdminReviews = () => {
  const navigate = useNavigate();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [filterRating, setFilterRating] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [selectedReview, setSelectedReview] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [stats, setStats] = useState(null);

  // Edit states
  const [editingId, setEditingId] = useState(null);
  const [editType, setEditType] = useState('client_review');
  const [editRating, setEditRating] = useState(5);
  const [editReview, setEditReview] = useState('');
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState(null);
  const [editSuccess, setEditSuccess] = useState(null);
  
  const isMounted = useRef(true);
  const fetchTimeout = useRef(null);

  const pageSizeOptions = [10, 25, 50, 100, 200];

  useEffect(() => {
    return () => {
      isMounted.current = false;
      if (fetchTimeout.current) {
        clearTimeout(fetchTimeout.current);
      }
    };
  }, []);

  // ✅ FETCH REVIEWS
  const fetchReviews = useCallback(async () => {
    if (fetchTimeout.current) {
      clearTimeout(fetchTimeout.current);
    }
    
    setLoading(true);
    
    try {
      let url = `${API}/admin/reviews?page=${page}&page_size=${pageSize}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;
      if (filterRating) url += `&rating=${filterRating}`;
      if (filterDateFrom) url += `&from=${filterDateFrom}`;
      if (filterDateTo) url += `&to=${filterDateTo}`;
      
      console.log('📤 Request URL:', url);
      
      const res = await adminAxios.get(url, { timeout: 45000 });
      console.log('📥 Full Response:', res.data);
      
      let reviewsList = [];
      let totalCount = 0;
      
      if (res.data?.data) {
        if (Array.isArray(res.data.data)) {
          reviewsList = res.data.data;
          totalCount = res.data.pagination?.total || reviewsList.length;
        } else if (res.data.data.reviews) {
          reviewsList = res.data.data.reviews;
          totalCount = res.data.data.total || res.data.pagination?.total || reviewsList.length;
        } else if (res.data.data.items) {
          reviewsList = res.data.data.items;
          totalCount = res.data.data.total || res.data.pagination?.total || reviewsList.length;
        } else if (typeof res.data.data === 'object') {
          for (const key of Object.keys(res.data.data)) {
            if (Array.isArray(res.data.data[key])) {
              reviewsList = res.data.data[key];
              totalCount = res.data.data.total || res.data.pagination?.total || reviewsList.length;
              break;
            }
          }
        }
      }
      
      console.log(`✅ Found ${reviewsList.length} reviews, Total: ${totalCount}`);
      
      setReviews(reviewsList);
      setTotal(totalCount);
      
    } catch (err) {
      console.error('❌ Failed to fetch reviews:', err);
      setReviews([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, filterRating, filterDateFrom, filterDateTo]);

  // ✅ FETCH STATS
  const fetchStats = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/reviews/stats`, { timeout: 15000 });
      if (!isMounted.current) return;
      
      let statsData = {};
      if (res.data?.data) {
        statsData = res.data.data;
      } else if (res.data) {
        statsData = res.data;
      }
      console.log('📊 Stats Data:', statsData);
      setStats(statsData);
    } catch (err) {
      console.warn('⚠️ Stats not available:', err.message);
      setStats({
        total_bookings: 0,
        total_client_reviews: 0,
        total_kopartner_reviews: 0,
        average_client_rating: 0,
        average_kopartner_rating: 0,
        rating_distribution: {},
        top_kopartners: []
      });
    }
  }, []);

  // ✅ COMBINED FETCH
  const fetchAllData = useCallback(() => {
    if (fetchTimeout.current) {
      clearTimeout(fetchTimeout.current);
    }
    fetchTimeout.current = setTimeout(() => {
      fetchReviews();
      fetchStats().catch(() => {});
    }, 300);
  }, [fetchReviews, fetchStats]);

  useEffect(() => {
    setPage(1);
  }, [pageSize, search, filterRating, filterDateFrom, filterDateTo]);

  useEffect(() => {
    fetchAllData();
    return () => {
      if (fetchTimeout.current) {
        clearTimeout(fetchTimeout.current);
      }
    };
  }, [page, pageSize, search, filterRating, filterDateFrom, filterDateTo]);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
  };

  // ============================================
  // EDIT REVIEW
  // ============================================

  const startEditing = (review, type) => {
    setEditingId(review.id);
    setEditType(type);
    if (type === 'client_review') {
      setEditRating(review.client_review?.rating || 5);
      setEditReview(review.client_review?.review || '');
    } else {
      setEditRating(review.kopartner_review?.rating || 5);
      setEditReview(review.kopartner_review?.review || '');
    }
    setEditError(null);
    setEditSuccess(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditRating(5);
    setEditReview('');
    setEditError(null);
    setEditSuccess(null);
    setEditLoading(false);
  };

  const saveReviewEdit = async () => {
    setEditLoading(true);
    setEditError(null);
    setEditSuccess(null);

    try {
      await adminAxios.patch(
        `${API}/admin/reviews/${editingId}`,
        {
          rating: editRating,
          review: editReview,
          type: editType
        },
        { timeout: 30000 }
      );

      setEditSuccess('Review updated successfully!');
      setTimeout(() => {
        fetchReviews();
        cancelEditing();
      }, 1500);
    } catch (err) {
      setEditError(err.response?.data?.message || 'Failed to update');
    } finally {
      setEditLoading(false);
    }
  };

  // ============================================
  // DELETE REVIEW
  // ============================================

  const deleteReview = async (reviewId, type) => {
    if (!window.confirm(`Are you sure you want to delete this ${type === 'client_review' ? 'Client' : 'KoPartner'} review?`)) return;

    try {
      await adminAxios.delete(`${API}/admin/reviews/${reviewId}?type=${type}`);
      alert('Review deleted successfully!');
      fetchReviews();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete review');
    }
  };

  // ============================================
  // VIEW DETAILS
  // ============================================

  const viewDetails = async (reviewId) => {
    try {
      const res = await adminAxios.get(`${API}/admin/reviews/${reviewId}`);
      setSelectedReview(res.data.data || res.data);
      setIsModalOpen(true);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to fetch details');
    }
  };

  // ============================================
  // FORMAT FUNCTIONS
  // ============================================

  const formatDate = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderStars = (rating) => {
    if (!rating) return '—';
    return (
      <div className="flex items-center gap-0.5">
        {[1,2,3,4,5].map((star) => (
          <Star
            key={star}
            className={`h-3 w-3 ${
              star <= rating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
            }`}
          />
        ))}
        <span className="ml-0.5 text-[10px] font-medium text-gray-500">({rating})</span>
      </div>
    );
  };

  const statusBadge = (status) => {
    const map = {
      completed: 'bg-emerald-100 text-emerald-700',
      accepted: 'bg-blue-100 text-blue-700',
      pending: 'bg-yellow-100 text-yellow-700',
      rejected: 'bg-rose-100 text-rose-700',
      cancelled: 'bg-gray-100 text-gray-600',
    };
    return map[status] || 'bg-gray-100 text-gray-600';
  };

  // ============================================
  // PAGINATION
  // ============================================

  const totalPages = Math.ceil(total / pageSize);
  const startIndex = (page - 1) * pageSize + 1;
  const endIndex = Math.min(page * pageSize, total);

  const handlePageSizeChange = (newSize) => {
    setPageSize(newSize);
    setPage(1);
  };

  // ============================================
  // STATS CARDS
  // ============================================

  const StatsCard = ({ label, value, icon: Icon, color }) => (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm px-2 py-2 text-center">
      <div className={`inline-flex p-1.5 rounded-lg ${color} mb-1`}>
        <Icon className="h-3.5 w-3.5 text-white" />
      </div>
      <p className="text-sm font-bold text-gray-900 leading-tight">{value}</p>
      <p className="text-[10px] text-gray-500 font-medium">{label}</p>
    </div>
  );

  // ============================================
  // CLEAR FILTERS
  // ============================================

  const clearFilters = () => {
    setSearch('');
    setSearchInput('');
    setFilterRating('');
    setFilterDateFrom('');
    setFilterDateTo('');
    setPage(1);
  };

  // ============================================
  // MAIN RENDER
  // ============================================

  return (
    <div className="space-y-4 min-w-0 max-w-full overflow-x-hidden">
      <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-4 text-white shadow-lg shadow-orange-500/20 border border-white/10">
        <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-0.5">
              <div className="p-1.5 bg-white/20 backdrop-blur-sm rounded-lg border border-white/10">
                <Star className="h-4 w-4" />
              </div>
              <h1 className="text-lg font-bold">Reviews</h1>
            </div>
            <p className="text-orange-100 text-xs">View, edit and manage all user reviews</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="bg-white/20 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-white/10">
              <span className="text-xs font-medium">
                Total: <span className="font-bold text-white">{(total ?? 0).toLocaleString()}</span>
              </span>
            </div>
            <button
              onClick={() => downloadAdminFile('/admin/reviews/export', 'reviews_export.csv')}
              className="px-2.5 py-1.5 bg-white/20 border border-white/20 text-white rounded-lg hover:bg-white/30 transition flex items-center gap-1 text-[10px] font-medium"
            >
              <Download className="h-3 w-3" />
              Export
            </button>
            <button
              onClick={fetchReviews}
              className="px-2.5 py-1.5 bg-white/20 border border-white/20 text-white rounded-lg hover:bg-white/30 transition flex items-center gap-1 text-[10px] font-medium"
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <StatsCard
            label="Total Reviews"
            value={stats.total_bookings || 0}
            icon={Star}
            color="bg-gradient-to-r from-purple-500 to-purple-600"
          />
          <StatsCard
            label="Client Reviews"
            value={stats.total_client_reviews || 0}
            icon={User}
            color="bg-gradient-to-r from-blue-500 to-blue-600"
          />
          <StatsCard
            label="KoPartner Reviews"
            value={stats.total_kopartner_reviews || 0}
            icon={Users}
            color="bg-gradient-to-r from-emerald-500 to-emerald-600"
          />
          <StatsCard
            label="Avg Client Rating"
            value={stats.average_client_rating || 0}
            icon={Star}
            color="bg-gradient-to-r from-amber-500 to-amber-600"
          />
          <StatsCard
            label="Avg KoPartner Rating"
            value={stats.average_kopartner_rating || 0}
            icon={Star}
            color="bg-gradient-to-r from-rose-500 to-rose-600"
          />
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-3">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="flex items-center gap-2 bg-orange-50 px-2 py-1 rounded-xl border border-orange-100">
            <Calendar className="h-3.5 w-3.5 text-orange-600" />
            <input
              type="date"
              value={filterDateFrom}
              onChange={(e) => { setFilterDateFrom(e.target.value); setPage(1); }}
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-32"
            />
            <span className="text-gray-400 text-xs">→</span>
            <input
              type="date"
              value={filterDateTo}
              onChange={(e) => { setFilterDateTo(e.target.value); setPage(1); }}
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700 w-32"
            />
          </div>
          <div className="flex items-center gap-1 bg-blue-50 px-2 py-1 rounded-xl border border-blue-100">
            <Filter className="h-3.5 w-3.5 text-blue-600" />
            <select
              value={filterRating}
              onChange={(e) => { setFilterRating(e.target.value); setPage(1); }}
              className="bg-transparent border-none text-xs focus:ring-0 text-gray-700"
            >
              <option value="">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>
          <form onSubmit={handleSearch} className="flex gap-1.5 ml-auto">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, phone, email..."
                className="pl-8 pr-3 py-1.5 border border-gray-200 rounded-xl text-xs w-56 focus:ring-2 focus:ring-orange-500 focus:border-transparent bg-gray-50 hover:bg-white transition"
              />
            </div>
            <button type="submit" className="px-3 py-1.5 bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-xl text-[10px] font-medium hover:from-orange-700 hover:to-amber-700 transition">
              Search
            </button>
            {(search || filterRating || filterDateFrom || filterDateTo) && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-2.5 py-1.5 border border-gray-200 rounded-xl text-[10px] text-gray-600 hover:bg-gray-50 transition"
              >
                Clear
              </button>
            )}
          </form>
        </div>
        {search && (
          <div className="mt-2 pt-2 border-t border-gray-100 flex items-center gap-2">
            <span className="text-[10px] text-gray-400">Active:</span>
            <span className="inline-flex bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-[10px]">
              Search: {search}
            </span>
            <span className="text-[10px] text-gray-400 ml-auto">
              Showing {reviews.length} of {total} reviews
            </span>
          </div>
        )}
      </div>

      {/* Toast messages */}
      {editError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-rose-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {editError}
        </div>
      )}
      {editSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-emerald-700 text-sm flex items-center gap-2">
          <CheckCircle className="h-4 w-4 flex-shrink-0" />
          {editSuccess}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-3 overflow-hidden min-w-0 max-w-full">
        <div className="overflow-x-auto max-w-full">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-gradient-to-r from-gray-900 via-orange-900 to-gray-900 border-b border-gray-700">
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Client</th>
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">KoPartner</th>
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Service</th>
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Client Review</th>
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">KoPartner Review</th>
                <th className="px-2 py-2 text-left text-[10px] font-semibold text-white uppercase tracking-wider border-r border-gray-700/50">Status</th>
                <th className="px-2 py-2 text-center text-[10px] font-semibold text-white uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="text-center py-10">
                    <Loader2 className="animate-spin h-8 w-8 text-orange-600 mx-auto" />
                    <p className="text-xs text-gray-400 mt-2">Loading reviews...</p>
                  </td>
                </tr>
              ) : reviews.length === 0 ? (
                <tr>
                  <td colSpan="7" className="text-center py-10">
                    <Package className="h-8 w-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-gray-500 text-xs font-medium">No reviews found</p>
                  </td>
                </tr>
              ) : (
                reviews.map((review, index) => (
                  <tr
                    key={review.id}
                    className={`hover:bg-orange-50/40 transition ${
                      index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'
                    }`}
                  >
                    <td className="px-2 py-2 border-r border-gray-100">
                      <div className="flex items-center gap-1.5 cursor-pointer min-w-0" onClick={() => navigate(`/admin/users/${review.client?.id}`)}>
                        {review.client?.profile_photo ? (
                          <img src={review.client.profile_photo} className="w-7 h-7 rounded-full object-cover border border-orange-100 flex-shrink-0" alt={review.client.name} />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center text-blue-700 font-bold text-[10px] border border-blue-200 flex-shrink-0">
                            {review.client?.name?.[0]?.toUpperCase() || 'U'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 text-xs truncate">{review.client?.name || 'N/A'}</p>
                          <p className="text-[10px] text-gray-400 truncate">{review.client?.phone || 'N/A'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 border-r border-gray-100">
                      <div className="flex items-center gap-1.5 cursor-pointer min-w-0" onClick={() => navigate(`/admin/users/${review.kopartner?.id}`)}>
                        {review.kopartner?.profile_photo ? (
                          <img src={review.kopartner.profile_photo} className="w-7 h-7 rounded-full object-cover border border-purple-100 flex-shrink-0" alt={review.kopartner.name} />
                        ) : (
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-100 to-purple-200 flex items-center justify-center text-purple-700 font-bold text-[10px] border border-purple-200 flex-shrink-0">
                            {review.kopartner?.name?.[0]?.toUpperCase() || 'K'}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 text-xs truncate">{review.kopartner?.name || 'N/A'}</p>
                          <p className="text-[10px] text-gray-400 truncate">{review.kopartner?.phone || 'N/A'}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className="text-[10px] text-gray-700">{review.service_names || 'N/A'}</span>
                    </td>
                    <td className="px-2 py-2 border-r border-gray-100">
                      {review.client_review ? (
                        <div>
                          {renderStars(review.client_review.rating)}
                          <p className="text-[10px] text-gray-500 mt-0.5 max-w-[140px] truncate">
                            {review.client_review.review || 'No review text'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-400">No review</span>
                      )}
                    </td>
                    <td className="px-2 py-2 border-r border-gray-100">
                      {review.kopartner_review ? (
                        <div>
                          {renderStars(review.kopartner_review.rating)}
                          <p className="text-[10px] text-gray-500 mt-0.5 max-w-[140px] truncate">
                            {review.kopartner_review.review || 'No review text'}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-400">No review</span>
                      )}
                    </td>
                    <td className="px-2 py-2 border-r border-gray-100">
                      <span className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-medium ${statusBadge(review.status)}`}>
                        {review.status}
                      </span>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex items-center justify-center gap-0.5">
                        <button
                          onClick={() => viewDetails(review.id)}
                          className="p-1 hover:bg-blue-50 text-blue-500 rounded transition"
                          title="View Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>

                        {review.client_review && (
                          <Can perm="reviews.edit">
                            <button
                              onClick={() => startEditing(review, 'client_review')}
                              className="p-1 hover:bg-purple-50 text-purple-500 rounded transition"
                              title="Edit Client Review"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}

                        {review.kopartner_review && (
                          <Can perm="reviews.edit">
                            <button
                              onClick={() => startEditing(review, 'kopartner_review')}
                              className="p-1 hover:bg-indigo-50 text-indigo-500 rounded transition"
                              title="Edit KoPartner Review"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}

                        {review.client_review && (
                          <Can perm="reviews.delete">
                            <button
                              onClick={() => deleteReview(review.id, 'client_review')}
                              className="p-1 hover:bg-rose-50 text-rose-500 rounded transition"
                              title="Delete Client Review"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}

                        {review.kopartner_review && (
                          <Can perm="reviews.delete">
                            <button
                              onClick={() => deleteReview(review.id, 'kopartner_review')}
                              className="p-1 hover:bg-rose-50 text-rose-500 rounded transition"
                              title="Delete KoPartner Review"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </Can>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      {/* Pagination */}
      {total > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center gap-2 bg-white rounded-2xl border border-gray-100 shadow-sm px-3 py-2">
          <p className="text-[10px] text-gray-500">
            Showing <span className="font-medium text-gray-700">{startIndex}</span> -{' '}
            <span className="font-medium text-gray-700">{endIndex}</span> of{' '}
            <span className="font-medium text-gray-700">{total}</span> reviews
          </p>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-1">
              <span className="text-[10px] text-gray-400">Show:</span>
              <select
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
                className="px-1.5 py-1 border border-gray-300 rounded-lg text-[10px] bg-white"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white"
              >
                <ChevronLeft className="h-3 w-3" />
              </button>
              <span className="px-2 py-1 text-[10px] font-medium text-orange-700 bg-orange-50 rounded-lg border border-orange-100 min-w-[48px] text-center">
                {page} / {totalPages}
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="flex items-center gap-0.5 px-2 py-1 border border-gray-300 rounded-lg text-[10px] disabled:opacity-40 hover:bg-white transition bg-white"
              >
                <ChevronRight className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {isModalOpen && selectedReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={() => setIsModalOpen(false)}>
          <div className="relative max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-5 flex items-center justify-between rounded-t-2xl">
              <h3 className="text-white font-bold text-xl flex items-center gap-2">
                <Star className="h-5 w-5" />
                Review Details
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-white hover:text-gray-200 transition-all duration-200">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 rounded-xl p-4">
                  <h4 className="font-semibold text-gray-700 mb-2">Client</h4>
                  <p className="font-medium">{selectedReview.client?.name || 'N/A'}</p>
                  <p className="text-sm text-gray-500">{selectedReview.client?.phone || 'N/A'}</p>
                  <p className="text-sm text-gray-500">{selectedReview.client?.email || 'N/A'}</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <h4 className="font-semibold text-gray-700 mb-2">KoPartner</h4>
                  <p className="font-medium">{selectedReview.kopartner?.name || 'N/A'}</p>
                  <p className="text-sm text-gray-500">{selectedReview.kopartner?.phone || 'N/A'}</p>
                  <p className="text-sm text-gray-500">{selectedReview.kopartner?.email || 'N/A'}</p>
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-2">Services</h4>
                <p className="text-sm text-gray-600">{selectedReview.service_names || 'N/A'}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                  <h4 className="font-semibold text-blue-700 mb-2 flex items-center gap-2">
                    <User className="h-4 w-4" />
                    Client Review
                  </h4>
                  {selectedReview.client_review ? (
                    <>
                      {renderStars(selectedReview.client_review.rating)}
                      <p className="text-sm text-gray-600 mt-2">{selectedReview.client_review.review || 'No review text'}</p>
                      <p className="text-xs text-gray-400 mt-2">Reviewed: {formatDate(selectedReview.client_review.reviewed_at)}</p>
                    </>
                  ) : (
                    <p className="text-sm text-gray-400">No review yet</p>
                  )}
                </div>
                <div className="bg-emerald-50 rounded-xl p-4 border border-emerald-100">
                  <h4 className="font-semibold text-emerald-700 mb-2 flex items-center gap-2">
                    <Users className="h-4 w-4" />
                    KoPartner Review
                  </h4>
                  {selectedReview.kopartner_review ? (
                    <>
                      {renderStars(selectedReview.kopartner_review.rating)}
                      <p className="text-sm text-gray-600 mt-2">{selectedReview.kopartner_review.review || 'No review text'}</p>
                      <p className="text-xs text-gray-400 mt-2">Reviewed: {formatDate(selectedReview.kopartner_review.reviewed_at)}</p>
                    </>
                  ) : (
                    <p className="text-sm text-gray-400">No review yet</p>
                  )}
                </div>
              </div>

              <div className="bg-gray-50 rounded-xl p-4">
                <h4 className="font-semibold text-gray-700 mb-2">Details</h4>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <p><span className="text-gray-500">Status:</span> <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusBadge(selectedReview.status)}`}>{selectedReview.status}</span></p>
                  <p><span className="text-gray-500">Created:</span> {formatDate(selectedReview.created_at)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="relative max-w-md w-full mx-4 bg-white rounded-2xl shadow-2xl">
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-6 py-5 rounded-t-2xl">
              <h3 className="text-white font-bold text-xl flex items-center gap-2">
                <Edit2 className="h-5 w-5" />
                Edit Review
              </h3>
              <p className="text-purple-200 text-sm">{editType === 'client_review' ? 'Client' : 'KoPartner'} Review</p>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Rating</label>
                <div className="flex items-center gap-2">
                  {[1,2,3,4,5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setEditRating(star)}
                      className="transition-all duration-200 hover:scale-110"
                    >
                      <Star
                        className={`h-8 w-8 ${
                          star <= editRating ? 'text-yellow-400 fill-yellow-400' : 'text-gray-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-sm font-medium text-gray-600">({editRating}/5)</span>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Review Text</label>
                <textarea
                  value={editReview}
                  onChange={(e) => setEditReview(e.target.value)}
                  placeholder="Enter review text..."
                  className="w-full px-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-purple-500 focus:border-transparent resize-none"
                  rows="4"
                />
              </div>

              {editError && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-rose-700 text-sm flex items-center gap-2">
                  <AlertCircle className="h-4 w-4" />
                  {editError}
                </div>
              )}
              {editSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-emerald-700 text-sm flex items-center gap-2">
                  <CheckCircle className="h-4 w-4" />
                  {editSuccess}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={cancelEditing}
                  className="flex-1 px-4 py-3 border rounded-xl hover:bg-gray-50 transition-all duration-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={saveReviewEdit}
                  disabled={editLoading}
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl hover:shadow-lg transition-all duration-200 font-medium disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {editLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminReviews;