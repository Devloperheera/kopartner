import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Edit2, Save, X, Loader2,
  CheckCircle, XCircle, AlertCircle,
  RefreshCw, Trash2,
  Image, Plus, Upload
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { Can } from './access/AdminAccess';

const BannerManagement = () => {
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('');
  const [stats, setStats] = useState(null);
  const [error, setError] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [formData, setFormData] = useState({
    display_order: 0,
    is_active: true,
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [formLoading, setFormLoading] = useState(false);

  const isMounted = useRef(true);
  const fetchTimeout = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    return () => {
      isMounted.current = false;
      if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
      if (previewUrl && !previewUrl.startsWith('http')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // ✅ FETCH BANNERS - Using full URL with API
  const fetchBanners = useCallback(async () => {
    if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    setLoading(true);
    setError('');

    try {
      let url = `${API}/admin/banners`;  // ✅ Full URL: /api/v1/admin/banners
      if (filterStatus) {
        url += `?is_active=${filterStatus}`;
      }

      console.log('📤 [BannerManagement] Fetching:', url);

      const res = await adminAxios.get(url, { timeout: 30000 });
      
      console.log('📥 [BannerManagement] Response:', res.data);
      
      let bannersData = [];
      if (res.data?.data) {
        if (Array.isArray(res.data.data)) {
          bannersData = res.data.data;
        } else if (res.data.data.banners) {
          bannersData = res.data.data.banners;
        }
      }

      console.log('✅ [BannerManagement] Found:', bannersData.length);
      setBanners(bannersData);
    } catch (err) {
      console.error('❌ [BannerManagement] Error:', err);
      setError(err.response?.data?.message || 'Failed to fetch banners');
      setBanners([]);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  // ✅ FETCH STATS - Using full URL with API
  const fetchStats = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/banners/stats`, { timeout: 15000 });
      
      let statsData = {
        total_banners: 0,
        active_banners: 0,
        inactive_banners: 0,
      };
      
      if (res.data?.data) {
        statsData = res.data.data;
      }
      
      setStats(statsData);
    } catch (err) {
      console.error('❌ [BannerManagement] Stats error:', err);
    }
  }, []);

  const fetchAllData = useCallback(() => {
    if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    fetchTimeout.current = setTimeout(() => {
      fetchBanners();
      fetchStats();
    }, 300);
  }, [fetchBanners, fetchStats]);

  useEffect(() => {
    fetchAllData();
    return () => {
      if (fetchTimeout.current) clearTimeout(fetchTimeout.current);
    };
  }, [filterStatus]);

  // ============================================
  // MODAL HANDLERS
  // ============================================

  const openModal = (banner = null) => {
    if (banner) {
      setEditingBanner(banner);
      setFormData({
        display_order: banner.display_order || 0,
        is_active: banner.is_active,
      });
      setPreviewUrl(banner.file_url);
      setSelectedFile(null);
    } else {
      setEditingBanner(null);
      setFormData({
        display_order: 0,
        is_active: true,
      });
      setPreviewUrl(null);
      setSelectedFile(null);
    }
    setIsModalOpen(true);
    setFormError('');
    setFormSuccess('');
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingBanner(null);
    setFormData({
      display_order: 0,
      is_active: true,
    });
    setSelectedFile(null);
    if (previewUrl && !previewUrl.startsWith('http')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setFormError('');
    setFormSuccess('');
    setFormLoading(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setFormError('File size should be less than 5MB');
      return;
    }

    setSelectedFile(file);
    if (previewUrl && !previewUrl.startsWith('http')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(URL.createObjectURL(file));
    setFormError('');
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setFormLoading(true);

    if (!editingBanner && !selectedFile) {
      setFormError('Please select an image');
      setFormLoading(false);
      return;
    }

    try {
      const formDataObj = new FormData();
      formDataObj.append('display_order', formData.display_order);
      formDataObj.append('is_active', formData.is_active);
      if (selectedFile) {
        formDataObj.append('image', selectedFile);
      }

      if (editingBanner) {
        await adminAxios.put(
          `${API}/admin/banners/${editingBanner.id}`,
          formDataObj,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        setFormSuccess('Banner updated successfully!');
      } else {
        await adminAxios.post(
          `${API}/admin/banners`,
          formDataObj,
          { headers: { 'Content-Type': 'multipart/form-data' } }
        );
        setFormSuccess('Banner created successfully!');
      }

      setTimeout(() => {
        fetchBanners();
        fetchStats();
        closeModal();
      }, 1500);
    } catch (err) {
      setFormError(err.response?.data?.message || 'Failed to save banner');
    } finally {
      setFormLoading(false);
    }
  };

  // ============================================
  // TOGGLE STATUS
  // ============================================

  const toggleStatus = async (banner) => {
    try {
      await adminAxios.patch(`${API}/admin/banners/${banner.id}/toggle-status`);
      fetchBanners();
      fetchStats();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to toggle status');
    }
  };

  // ============================================
  // DELETE BANNER
  // ============================================

  const deleteBanner = async (banner) => {
    if (!window.confirm('Are you sure you want to delete this banner?')) return;
    try {
      await adminAxios.delete(`${API}/admin/banners/${banner.id}`);
      fetchBanners();
      fetchStats();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete banner');
    }
  };

  // ============================================
  // HELPERS
  // ============================================

  const formatDate = (v) => {
    if (!v) return '—';
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  // ============================================
  // STATS CARDS
  // ============================================

  const StatsCard = ({ label, value, icon: Icon, gradient }) => (
    <div className={`bg-gradient-to-br ${gradient} rounded-2xl p-5 shadow-lg hover:shadow-xl transition-all duration-300`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-white/80 text-sm font-medium">{label}</p>
          <p className="text-3xl font-bold text-white mt-1">{value}</p>
        </div>
        <div className="p-3 rounded-xl bg-white/20 backdrop-blur-sm">
          <Icon className="h-6 w-6 text-white" />
        </div>
      </div>
    </div>
  );

  // ============================================
  // MAIN RENDER
  // ============================================

  return (
    <div className="p-6 space-y-6 bg-gradient-to-br from-gray-50 via-white to-purple-50/30 min-h-screen">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl p-8 bg-gradient-to-r from-[#8f2fd9] via-[#d9277a] to-[#f97917] shadow-2xl">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full blur-3xl -mr-32 -mt-32"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full blur-2xl -ml-24 -mb-24"></div>
        
        <div className="relative flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-white/20 backdrop-blur-sm rounded-2xl">
              <Image className="h-8 w-8 text-white" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-white">Banner Management</h1>
              <p className="text-white/80 mt-1">Manage home page banners</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-4 py-2.5 bg-white/20 backdrop-blur-sm text-white rounded-xl text-sm focus:ring-2 focus:ring-white/50 border border-white/20 cursor-pointer"
            >
              <option value="" className="text-gray-900">All Status</option>
              <option value="true" className="text-gray-900">✅ Active</option>
              <option value="false" className="text-gray-900">❌ Inactive</option>
            </select>
            <button
              onClick={fetchBanners}
              className="px-4 py-2.5 bg-white/20 backdrop-blur-sm text-white rounded-xl hover:bg-white/30 transition-all duration-200 flex items-center gap-2 text-sm font-medium border border-white/20"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
            <Can perm="banners.create">
              <button
                onClick={() => openModal()}
                className="px-5 py-2.5 bg-white text-[#8f2fd9] rounded-xl hover:shadow-xl hover:scale-105 transition-all duration-200 flex items-center gap-2 text-sm font-semibold"
              >
                <Plus className="h-4 w-4" />
                Add Banner
              </button>
            </Can>
          </div>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-3 gap-4">
          <StatsCard
            label="Total Banners"
            value={stats.total_banners || 0}
            icon={Image}
            gradient="from-[#8f2fd9] to-[#ae2ebf]"
          />
          <StatsCard
            label="Active Banners"
            value={stats.active_banners || 0}
            icon={CheckCircle}
            gradient="from-[#086c6c] to-[#0a8a8a]"
          />
          <StatsCard
            label="Inactive Banners"
            value={stats.inactive_banners || 0}
            icon={XCircle}
            gradient="from-[#d9277a] to-[#f97917]"
          />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border-2 border-red-200 rounded-xl p-3 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4" />
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin h-12 w-12 text-[#8f2fd9]" />
        </div>
      )}

      {/* Banner Grid - 4 per row */}
      {!loading && (
        <>
          {banners.length === 0 ? (
            <div className="bg-white rounded-2xl border-2 border-[#8f2fd9]/20 shadow-sm p-16 text-center">
              <Image className="h-20 w-20 text-[#8f2fd9]/30 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700">No Banners Found</h3>
              <p className="text-sm text-gray-400 mt-2">Click "Add Banner" to create your first banner</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {banners.map((banner) => (
                <div
                  key={banner.id}
                  className={`group relative bg-white rounded-2xl border-2 shadow-lg hover:shadow-2xl transition-all duration-300 hover:-translate-y-2 ${
                    banner.is_active 
                      ? 'border-[#8f2fd9]/20 hover:border-[#8f2fd9]/50' 
                      : 'border-gray-200 opacity-60 hover:opacity-80'
                  }`}
                >
                  {/* Status Badge */}
                  <div className="absolute top-3 right-3 z-10">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      banner.is_active
                        ? 'bg-[#086c6c] text-white'
                        : 'bg-gray-400 text-white'
                    }`}>
                      {banner.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {/* Image */}
                  <div className="relative h-48 rounded-t-2xl overflow-hidden bg-gray-100">
                    {banner.file_url ? (
                      <img
                        src={banner.file_url}
                        alt="Banner"
                        className="w-full h-full object-contain group-hover:scale-105 transition-all duration-300"
                        onError={(e) => {
                          e.target.src = 'https://via.placeholder.com/400x200?text=No+Image';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-gray-400">
                        <Image className="h-12 w-12" />
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-500">Order: {banner.display_order}</span>
                      <span className="text-xs text-gray-400">{formatDate(banner.created_at)}</span>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                      <Can perm="banners.edit">
                        <button
                          onClick={() => openModal(banner)}
                          className="p-2 hover:bg-[#8f2fd9]/10 text-[#8f2fd9] rounded-xl transition-all duration-200 hover:scale-110"
                          title="Edit Banner"
                        >
                          <Edit2 className="h-4 w-4" />
                        </button>
                      </Can>
                      <Can perm="banners.edit">
                        <button
                          onClick={() => toggleStatus(banner)}
                          className={`p-2 rounded-xl transition-all duration-200 hover:scale-110 ${
                            banner.is_active
                              ? 'hover:bg-red-50 text-red-500'
                              : 'hover:bg-[#086c6c]/10 text-[#086c6c]'
                          }`}
                          title={banner.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {banner.is_active ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                        </button>
                      </Can>
                      <Can perm="banners.delete">
                        <button
                          onClick={() => deleteBanner(banner)}
                          className="p-2 hover:bg-red-50 text-red-500 rounded-xl transition-all duration-200 hover:scale-110"
                          title="Delete Banner"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </Can>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={closeModal}>
          <div className="relative max-w-lg w-full mx-4 bg-white rounded-2xl shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className={`bg-gradient-to-r ${editingBanner ? 'from-[#f97917] to-[#d9277a]' : 'from-[#8f2fd9] to-[#ae2ebf]'} px-6 py-5 rounded-t-2xl flex items-center justify-between`}>
              <h3 className="text-white font-bold text-xl flex items-center gap-2">
                {editingBanner ? <Edit2 className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
                {editingBanner ? 'Edit Banner' : 'Add New Banner'}
              </h3>
              <button onClick={closeModal} className="text-white hover:text-gray-200 transition">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 max-h-[70vh] overflow-y-auto">
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Image Upload */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Banner Image {!editingBanner && <span className="text-red-500">*</span>}
                  </label>
                  <div className="relative">
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                    />
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-gray-300 rounded-xl p-6 text-center cursor-pointer hover:border-[#8f2fd9] transition-all duration-200"
                    >
                      {previewUrl ? (
                        <div className="relative">
                          <img
                            src={previewUrl}
                            alt="Preview"
                            className="max-h-48 mx-auto rounded-lg object-contain"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPreviewUrl(null);
                              setSelectedFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                            className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <div>
                          <Upload className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                          <p className="text-gray-500">Click to upload image</p>
                          <p className="text-xs text-gray-400 mt-1">JPEG, PNG, WebP, GIF (Max 5MB)</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Display Order
                    </label>
                    <input
                      type="number"
                      name="display_order"
                      value={formData.display_order}
                      onChange={handleChange}
                      placeholder="e.g., 1"
                      className="w-full px-3 py-2.5 border-2 border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#8f2fd9] focus:border-transparent"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-6">
                    <input
                      type="checkbox"
                      name="is_active"
                      checked={formData.is_active}
                      onChange={handleChange}
                      className="w-4 h-4 text-[#8f2fd9] border-gray-300 rounded focus:ring-[#8f2fd9]"
                    />
                    <label className="text-sm font-medium text-gray-700">Active</label>
                  </div>
                </div>

                {formError && (
                  <div className="bg-red-50 border-2 border-red-200 rounded-xl p-3 text-red-700 text-sm flex items-center gap-2">
                    <AlertCircle className="h-4 w-4" />
                    {formError}
                  </div>
                )}
                {formSuccess && (
                  <div className="bg-[#086c6c]/10 border-2 border-[#086c6c]/30 rounded-xl p-3 text-[#086c6c] text-sm flex items-center gap-2">
                    <CheckCircle className="h-4 w-4" />
                    {formSuccess}
                  </div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formLoading}
                    className={`flex-1 px-4 py-3 bg-gradient-to-r ${editingBanner ? 'from-[#f97917] to-[#d9277a]' : 'from-[#8f2fd9] to-[#ae2ebf]'} text-white rounded-xl hover:shadow-xl transition font-medium disabled:opacity-50 flex items-center justify-center gap-2`}
                  >
                    {formLoading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        {editingBanner ? 'Update Banner' : 'Create Banner'}
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BannerManagement;