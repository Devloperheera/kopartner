import React, { useState, useEffect } from 'react';
import { 
  Plus, Edit, Trash2, Crown, Users, Calendar, DollarSign, 
  CheckCircle, XCircle, Sparkles, Rocket, Star, Gift, TrendingUp,
  Zap, Shield, Clock, Infinity, Layers, Award, Heart, ArrowRight,
  X, Save, AlertCircle, RefreshCw, Search, Filter, ChevronDown,
  MoreVertical, Eye, Copy, Archive, Loader2, GripVertical,
  Home, List, Globe, Grid, LayoutGrid
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { Can, useAdminAccess } from '../admin/access/AdminAccess';
import { formatServicePrice, getServiceDurationMinutes } from '../../utils/servicePricing';

const ServiceCatalogManagement = () => {
  const { can } = useAdminAccess();
  const canEdit = can('service_plans.edit');
  // ✅ State Management
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedService, setSelectedService] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [serviceToDelete, setServiceToDelete] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [viewMode, setViewMode] = useState('grid');

  // ✅ Form Data
  const [formData, setFormData] = useState({
    id: null,
    key: '',
    name: '',
    display_name: '',
    icon: '',
    description: '',
    default_rate: '',
    offer_price: '',
    is_active: true,
    is_home_active: true,
    is_listing_active: true,
    display_order: 0,
    duration_minutes: 60,
    rebook_discount_percent: 10,
    rebook_reminder_minutes_before: 10,
    rebook_reminder_interval_minutes: 1,
  });

  const DURATION_OPTIONS = [
    { minutes: 30, label: 'Half hour' },
    ...Array.from({ length: 47 }, (_, i) => {
      const h = 1 + i * 0.5;
      return { minutes: Math.round(h * 60), label: `${h} hour${h === 1 ? '' : 's'}` };
    }),
    { minutes: 2880, label: '2 days' },
    { minutes: 4320, label: '3 days' },
    { minutes: 10080, label: '1 week' },
    { minutes: 20160, label: '2 weeks' },
    { minutes: 43200, label: '1 month' },
  ];

  const durationLabel = (minutes) =>
    DURATION_OPTIONS.find((o) => o.minutes === Number(minutes))?.label || `${minutes} min`;

  // ✅ Common Emojis for Icon Selector
  const emojiOptions = [
    '👴', '🤝', '🎉', '🎬', '🛍️', '🩺', '🏠', '✈️', '👤', '💬',
    '📌', '⭐', '❤️', '🔥', '💎', '🌈', '🎯', '🏆', '🎨', '💼',
    '📱', '💻', '⌚', '📷', '🎵', '📚', '🎮', '🧘', '🏋️', '🚴',
    '🏊', '🎳', '🎪', '🎭', '🎨', '🎼', '🎹', '🎸', '🥁', '🎺'
  ];

  // ✅ Fetch Services
  const fetchServices = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminAxios.get(`${API}/admin/plans`);
      console.log('📥 Services Response:', res.data);
      const servicesList = res.data.data?.plans || res.data.plans || [];
      setServices(servicesList);
    } catch (err) {
      console.error('❌ Failed to fetch services:', err);
      setError(err.response?.data?.message || 'Failed to load services');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchServices();
  }, []);

  // ✅ Handle Add/Edit Service
  const handleOpenModal = (service = null) => {
    if (service) {
      setFormData({
        id: service.id,
        key: service.key || '',
        name: service.name || '',
        display_name: service.display_name || '',
        icon: service.icon || '📌',
        description: service.description || '',
        default_rate: service.default_rate || '',
        offer_price: service.offer_price || '',
        is_active: service.is_active !== undefined ? service.is_active : true,
        is_home_active: service.is_home_active !== undefined ? service.is_home_active : true,
        is_listing_active: service.is_listing_active !== undefined ? service.is_listing_active : true,
        display_order: service.display_order || 0,
        duration_minutes: service.duration_minutes || 60,
        rebook_discount_percent: service.rebook_discount_percent ?? 10,
        rebook_reminder_minutes_before: service.rebook_reminder_minutes_before ?? 10,
        rebook_reminder_interval_minutes: service.rebook_reminder_interval_minutes ?? 1,
      });
      setSelectedService(service.id);
    } else {
      setFormData({
        id: null,
        key: '',
        name: '',
        display_name: '',
        icon: '📌',
        description: '',
        default_rate: '',
        offer_price: '',
        is_active: true,
        is_home_active: true,
        is_listing_active: true,
        display_order: 0,
        duration_minutes: 60,
        rebook_discount_percent: 10,
        rebook_reminder_minutes_before: 10,
        rebook_reminder_interval_minutes: 1,
      });
      setSelectedService(null);
    }
    setError(null);
    setSuccess(null);
    setIsModalOpen(true);
  };

  // ✅ Handle Delete Service
  const handleDeleteService = (serviceId) => {
    setServiceToDelete(serviceId);
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    try {
      await adminAxios.delete(`${API}/admin/plans/${serviceToDelete}`);
      setSuccess('Service deleted successfully!');
      await fetchServices();
      setIsDeleteModalOpen(false);
      setServiceToDelete(null);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete service');
      setTimeout(() => setError(null), 3000);
    }
  };

  // ✅ Handle Save Service
  const handleSaveService = async () => {
    if (!formData.key.trim()) {
      setError('Service key is required');
      return;
    }
    if (!formData.display_name.trim()) {
      setError('Display name is required');
      return;
    }
    if (formData.default_rate === '' || formData.default_rate === undefined) {
      setError('Default rate is required');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const payload = {
        key: formData.key.trim(),
        name: formData.name.trim() || formData.display_name.trim(),
        display_name: formData.display_name.trim(),
        icon: formData.icon || '📌',
        description: formData.description?.trim() || null,
        default_rate: parseFloat(formData.default_rate) || 0,
        offer_price: formData.offer_price ? parseFloat(formData.offer_price) : null,
        is_active: formData.is_active,
        is_home_active: formData.is_home_active,
        is_listing_active: formData.is_listing_active,
        display_order: parseInt(formData.display_order) || 0,
        duration_minutes: parseInt(formData.duration_minutes, 10) || 60,
        rebook_discount_percent: Number(formData.rebook_discount_percent) || 0,
        rebook_reminder_minutes_before: parseInt(formData.rebook_reminder_minutes_before, 10) || 10,
        rebook_reminder_interval_minutes: parseInt(formData.rebook_reminder_interval_minutes, 10) || 1,
      };

      let res;
      if (formData.id) {
        res = await adminAxios.put(`${API}/admin/plans/${formData.id}`, payload);
        setSuccess('Service updated successfully!');
      } else {
        res = await adminAxios.post(`${API}/admin/plans`, payload);
        setSuccess('Service created successfully!');
      }

      await fetchServices();
      setIsModalOpen(false);
      resetForm();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('❌ Save error:', err);
      setError(err.response?.data?.message || 'Failed to save service');
      setTimeout(() => setError(null), 3000);
    } finally {
      setSubmitting(false);
    }
  };

  // ✅ Toggle Service Status
  const toggleStatus = async (serviceId, field, currentValue) => {
    try {
      await adminAxios.patch(`${API}/admin/plans/${serviceId}/toggle-field`, {
        field: field,
        value: !currentValue
      });
      await fetchServices();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to toggle status');
      setTimeout(() => setError(null), 3000);
    }
  };

  // ✅ Reset Form
  const resetForm = () => {
    setFormData({
      id: null,
      key: '',
      name: '',
      display_name: '',
      icon: '📌',
      description: '',
      default_rate: '',
      offer_price: '',
      is_active: true,
      is_home_active: true,
      is_listing_active: true,
      display_order: 0,
      duration_minutes: 60,
      rebook_discount_percent: 10,
      rebook_reminder_minutes_before: 10,
      rebook_reminder_interval_minutes: 1,
    });
    setSelectedService(null);
    setError(null);
  };

  // ✅ Filter services based on search
  const filteredServices = services.filter(service =>
    service.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    service.display_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    service.key?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // ✅ Status Badge Component
  const StatusBadge = ({ value, label, onToggle, serviceId, field, icon: Icon }) => (
    <button
      onClick={() => onToggle(serviceId, field, value)}
      disabled={!canEdit}
      className={`px-2 py-1 rounded-lg text-xs font-medium transition flex items-center gap-1 ${
        value 
          ? 'bg-green-100 text-green-700 hover:bg-green-200' 
          : 'bg-red-100 text-red-700 hover:bg-red-200'
      }`}
    >
      {Icon && <Icon className="h-3 w-3" />}
      {label}
    </button>
  );

  // ✅ Loading Skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-purple-50/30 p-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex justify-between items-center mb-8">
            <div>
              <div className="h-10 w-48 bg-gray-200 rounded-xl animate-pulse"></div>
              <div className="h-6 w-64 bg-gray-200 rounded-lg mt-2 animate-pulse"></div>
            </div>
            <div className="h-12 w-36 bg-gray-200 rounded-xl animate-pulse"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="bg-white rounded-2xl shadow-lg overflow-hidden animate-pulse">
                <div className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-gray-200 rounded-xl"></div>
                    <div className="flex-1">
                      <div className="h-5 w-32 bg-gray-200 rounded"></div>
                      <div className="h-4 w-24 bg-gray-200 rounded mt-2"></div>
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-4 w-full bg-gray-200 rounded"></div>
                    <div className="h-4 w-3/4 bg-gray-200 rounded"></div>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <div className="h-8 w-20 bg-gray-200 rounded-lg"></div>
                    <div className="h-8 w-20 bg-gray-200 rounded-lg"></div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-purple-50/30 p-6">
      <div className="max-w-7xl mx-auto">
        
        {/* ✅ Toast Messages */}
        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-3 text-red-700 animate-slideDown">
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            <span className="text-sm font-medium">{error}</span>
            <button onClick={() => setError(null)} className="ml-auto hover:bg-red-100 rounded-lg p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {success && (
          <div className="mb-4 bg-green-50 border border-green-200 rounded-xl p-4 flex items-center gap-3 text-green-700 animate-slideDown">
            <CheckCircle className="h-5 w-5 flex-shrink-0" />
            <span className="text-sm font-medium">{success}</span>
            <button onClick={() => setSuccess(null)} className="ml-auto hover:bg-green-100 rounded-lg p-1">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ✅ Header Section */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-pink-600 bg-clip-text text-transparent flex items-center gap-3">
              <Layers className="h-8 w-8 text-purple-600" />
              Service Catalog
            </h1>
            <p className="text-gray-500 mt-1 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>
              {services.length} Services • {services.filter(s => s.is_active).length} Active
            </p>
          </div>
          <div className="flex gap-3">
            {/* View Toggle */}
            <div className="bg-white rounded-xl border border-gray-200 p-1 flex">
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-lg transition ${viewMode === 'grid' ? 'bg-purple-100 text-purple-600' : 'text-gray-400 hover:text-gray-600'}`}
                title="Grid View"
              >
                <Grid className="h-5 w-5" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg transition ${viewMode === 'list' ? 'bg-purple-100 text-purple-600' : 'text-gray-400 hover:text-gray-600'}`}
                title="List View"
              >
                <LayoutGrid className="h-5 w-5" />
              </button>
            </div>
            <Can perm="service_plans.create">
              <button 
                onClick={() => handleOpenModal()}
                className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/30 transition-all duration-300 flex items-center gap-2 font-medium"
              >
                <Plus className="h-5 w-5" />
                Add New Service
              </button>
            </Can>
          </div>
        </div>

        {/* ✅ Search Bar */}
        <div className="bg-white/80 backdrop-blur-sm rounded-2xl shadow-sm border border-gray-100 p-4 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name, display name, or key..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent transition-all"
              />
            </div>
            <button 
              onClick={fetchServices}
              className="px-4 py-2.5 border border-gray-200 rounded-xl hover:bg-gray-50 transition flex items-center gap-2"
            >
              <RefreshCw className="h-5 w-5 text-gray-500" />
              Refresh
            </button>
          </div>
        </div>

        {/* ✅ Services Grid/List View */}
        {filteredServices.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-12 text-center">
            <div className="text-6xl mb-4">📋</div>
            <h3 className="text-xl font-semibold text-gray-600">No Services Found</h3>
            <p className="text-gray-400 mt-1">Try adjusting your search or add a new service</p>
            <Can perm="service_plans.create">
              <button
                onClick={() => handleOpenModal()}
                className="mt-4 px-6 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl hover:shadow-lg transition"
              >
                Add New Service
              </button>
            </Can>
          </div>
        ) : viewMode === 'grid' ? (
          // ✅ Grid View
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredServices.map((service) => (
              <div 
                key={service.id} 
                className="bg-white rounded-2xl shadow-lg border border-gray-100 hover:shadow-xl hover:border-purple-200 transition-all duration-300 overflow-hidden group"
              >
                {/* Card Header with Icon and Status */}
                <div className="relative p-6 pb-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 bg-gradient-to-br from-purple-100 to-pink-100 rounded-2xl flex items-center justify-center text-4xl shadow-inner">
                        {service.icon || '📌'}
                      </div>
                      <div>
                        <h3 className="font-bold text-gray-900 text-lg">
                          {service.display_name || service.name}
                        </h3>
                        <code className="text-xs bg-gray-100 px-2 py-0.5 rounded text-gray-600">
                          {service.key}
                        </code>
                        <p className="text-xs text-purple-600 mt-1 font-medium">
                          {durationLabel(service.duration_minutes || 60)} · {Number(service.rebook_discount_percent || 0)}% rebook off
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <Can perm="service_plans.edit">
                        <button
                          onClick={() => handleOpenModal(service)}
                          className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg transition opacity-0 group-hover:opacity-100"
                          title="Edit"
                        >
                          <Edit className="h-4 w-4" />
                        </button>
                      </Can>
                      <Can perm="service_plans.delete">
                        <button
                          onClick={() => handleDeleteService(service.id)}
                          className="p-1.5 hover:bg-red-50 text-red-500 rounded-lg transition opacity-0 group-hover:opacity-100"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </Can>
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="px-6 pb-4">
                  {service.description && (
                    <p className="text-sm text-gray-500 line-clamp-2 mb-3">
                      {service.description}
                    </p>
                  )}
                  
                  <div className="flex items-center gap-4 mb-3">
                    <div className="flex items-center gap-1">
                      <DollarSign className="h-4 w-4 text-green-600" />
                      <span className="font-bold text-gray-900">
                        {formatServicePrice(service.default_rate, getServiceDurationMinutes(service))}
                      </span>
                    </div>
                    {service.offer_price && (
                      <div className="flex items-center gap-1 bg-red-50 px-2 py-0.5 rounded-lg">
                        <span className="text-xs text-red-600 line-through">
                          {formatServicePrice(service.default_rate, getServiceDurationMinutes(service))}
                        </span>
                        <span className="text-xs font-bold text-red-600">
                          {formatServicePrice(service.offer_price, getServiceDurationMinutes(service))}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <StatusBadge
                      value={service.is_active}
                      label="Active"
                      onToggle={toggleStatus}
                      serviceId={service.id}
                      field="is_active"
                      icon={CheckCircle}
                    />
                    <StatusBadge
                      value={service.is_home_active}
                      label="Home"
                      onToggle={toggleStatus}
                      serviceId={service.id}
                      field="is_home_active"
                      icon={Home}
                    />
                    <StatusBadge
                      value={service.is_listing_active}
                      label="Listing"
                      onToggle={toggleStatus}
                      serviceId={service.id}
                      field="is_listing_active"
                      icon={List}
                    />
                  </div>
                </div>

                {/* Card Footer */}
                <div className="px-6 py-3 bg-gray-50 border-t border-gray-100 flex justify-between items-center">
                  <span className="text-xs text-gray-400">
                    Order: {service.display_order || 0}
                  </span>
                  <span className="text-xs text-gray-400">
                    ID: {service.id}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          // ✅ List View
          <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-900 to-gray-800 border-b border-gray-700">
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">#</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Icon</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Name</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Key</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Price</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Offer</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Active</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Home</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Listing</th>
                    <th className="px-4 py-3.5 text-left text-xs font-semibold text-white uppercase tracking-wider">Order</th>
                    <th className="px-4 py-3.5 text-center text-xs font-semibold text-white uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredServices.map((service, index) => (
                    <tr 
                      key={service.id} 
                      className={`hover:bg-purple-50/50 transition-colors ${
                        index % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'
                      }`}
                    >
                      <td className="px-4 py-3.5 text-gray-500 text-xs">
                        {service.display_order || index + 1}
                      </td>
                      <td className="px-4 py-3.5 text-2xl">
                        {service.icon || '📌'}
                      </td>
                      <td className="px-4 py-3.5">
                        <div>
                          <p className="font-semibold text-gray-900">{service.display_name || service.name}</p>
                          <p className="text-xs text-gray-400">{service.name}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <code className="px-2 py-1 bg-gray-100 rounded text-xs text-gray-600">
                          {service.key}
                        </code>
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-gray-700">
                        {formatServicePrice(service.default_rate, getServiceDurationMinutes(service))}
                      </td>
                      <td className="px-4 py-3.5">
                        {service.offer_price ? (
                          <span className="text-green-600 font-medium">
                            {formatServicePrice(service.offer_price, getServiceDurationMinutes(service))}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          value={service.is_active}
                          label=""
                          onToggle={toggleStatus}
                          serviceId={service.id}
                          field="is_active"
                          icon={CheckCircle}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          value={service.is_home_active}
                          label=""
                          onToggle={toggleStatus}
                          serviceId={service.id}
                          field="is_home_active"
                          icon={Home}
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge
                          value={service.is_listing_active}
                          label=""
                          onToggle={toggleStatus}
                          serviceId={service.id}
                          field="is_listing_active"
                          icon={List}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-gray-500 text-xs">
                        {service.display_order || 0}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center justify-center gap-1.5">
                          <Can perm="service_plans.edit">
                            <button
                              onClick={() => handleOpenModal(service)}
                              className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg transition border border-transparent hover:border-blue-200"
                              title="Edit Service"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                          </Can>
                          <Can perm="service_plans.delete">
                            <button
                              onClick={() => handleDeleteService(service.id)}
                              className="p-2 hover:bg-red-50 text-red-500 rounded-lg transition border border-transparent hover:border-red-200"
                              title="Delete Service"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ✅ Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            {/* Modal Header */}
            <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex justify-between items-center z-10">
              <h2 className="text-xl font-bold flex items-center gap-2">
                {formData.id ? (
                  <>
                    <Edit className="h-5 w-5 text-purple-600" />
                    Edit Service
                  </>
                ) : (
                  <>
                    <Plus className="h-5 w-5 text-purple-600" />
                    Add New Service
                  </>
                )}
              </h2>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-2 hover:bg-gray-100 rounded-xl transition"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="px-6 py-6 space-y-6">
              {/* Basic Information */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Service Key * <span className="text-xs text-gray-400">(unique identifier)</span>
                  </label>
                  <input
                    type="text"
                    value={formData.key}
                    onChange={(e) => setFormData({...formData, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_')})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., elder_care"
                    disabled={!!formData.id}
                  />
                  {formData.id && (
                    <p className="text-xs text-gray-400 mt-1">Key cannot be changed after creation</p>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Display Name *
                  </label>
                  <input
                    type="text"
                    value={formData.display_name}
                    onChange={(e) => setFormData({...formData, display_name: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., Elder Care"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Internal Name
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., Elder Care"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Icon <span className="text-xs text-gray-400">(click to change)</span>
                  </label>
                  <div className="flex gap-2 items-center">
                    <div className="w-12 h-12 rounded-xl bg-purple-50 border-2 border-purple-200 flex items-center justify-center text-2xl">
                      {formData.icon || '📌'}
                    </div>
                    <div className="flex-1 grid grid-cols-8 gap-1 max-h-16 overflow-y-auto p-1 bg-gray-50 rounded-xl border border-gray-200">
                      {emojiOptions.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => setFormData({...formData, icon: emoji})}
                          className={`w-8 h-8 rounded-lg text-xl hover:bg-purple-100 transition flex items-center justify-center ${
                            formData.icon === emoji ? 'bg-purple-200 ring-2 ring-purple-500' : ''
                          }`}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({...formData, description: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  rows="2"
                  placeholder="Service description..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Default Rate (₹) *
                  </label>
                  <input
                    type="number"
                    value={formData.default_rate}
                    onChange={(e) => setFormData({...formData, default_rate: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., 1000"
                    step="1"
                    min="0"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Offer Price (₹) <span className="text-xs text-gray-400">(optional)</span>
                  </label>
                  <input
                    type="number"
                    value={formData.offer_price}
                    onChange={(e) => setFormData({...formData, offer_price: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="e.g., 800"
                    step="1"
                    min="0"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Display Order
                </label>
                <input
                  type="number"
                  value={formData.display_order}
                  onChange={(e) => setFormData({...formData, display_order: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="e.g., 1"
                  step="1"
                  min="0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Service duration *
                </label>
                <select
                  value={formData.duration_minutes}
                  onChange={(e) => setFormData({ ...formData, duration_minutes: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-white"
                >
                  {DURATION_OPTIONS.map((o) => (
                    <option key={o.minutes} value={o.minutes}>{o.label}</option>
                  ))}
                </select>
                <p className="text-xs text-gray-400 mt-1">OTP ke baad My Bookings timer issi duration tak chalegi</p>
              </div>

              <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 space-y-3">
                <h4 className="font-medium text-amber-900 text-sm">Rebook discount (in-progress)</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">Discount %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={formData.rebook_discount_percent}
                      onChange={(e) => setFormData({ ...formData, rebook_discount_percent: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">Remind before (min)</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.rebook_reminder_minutes_before}
                      onChange={(e) => setFormData({ ...formData, rebook_reminder_minutes_before: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-600 mb-1">Every (min)</label>
                    <input
                      type="number"
                      min={1}
                      value={formData.rebook_reminder_interval_minutes}
                      onChange={(e) => setFormData({ ...formData, rebook_reminder_interval_minutes: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
                <p className="text-xs text-amber-800">
                  Session khatam hone se pehle itne minutes me reminder, har interval pe. Us window me dubara buy pe ye % OFF.
                </p>
              </div>

              {/* Status Toggles */}
              <div className="bg-gray-50 rounded-xl p-4 space-y-3">
                <h4 className="font-medium text-gray-700 text-sm">Visibility Settings</h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-purple-300 transition">
                    <input
                      type="checkbox"
                      checked={formData.is_active}
                      onChange={(e) => setFormData({...formData, is_active: e.target.checked})}
                      className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Active</span>
                  </label>
                  <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-purple-300 transition">
                    <input
                      type="checkbox"
                      checked={formData.is_home_active}
                      onChange={(e) => setFormData({...formData, is_home_active: e.target.checked})}
                      className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Show on Home</span>
                  </label>
                  <label className="flex items-center gap-3 p-3 bg-white rounded-lg border border-gray-200 cursor-pointer hover:border-purple-300 transition">
                    <input
                      type="checkbox"
                      checked={formData.is_listing_active}
                      onChange={(e) => setFormData({...formData, is_listing_active: e.target.checked})}
                      className="w-4 h-4 text-purple-600 rounded focus:ring-purple-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Show in Listing</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 flex justify-end gap-3">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-6 py-2.5 border border-gray-200 rounded-xl hover:bg-gray-50 transition font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveService}
                disabled={submitting}
                className="px-6 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/30 transition font-medium flex items-center gap-2 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Save className="h-5 w-5" />}
                {formData.id ? 'Update Service' : 'Create Service'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ✅ Delete Confirmation Modal */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="text-center">
              <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="h-8 w-8 text-red-600" />
              </div>
              <h3 className="text-xl font-bold text-gray-800 mb-2">Delete Service</h3>
              <p className="text-gray-500 mb-6">
                Are you sure you want to delete this service? This action cannot be undone.
              </p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setIsDeleteModalOpen(false)}
                  className="px-6 py-2.5 border border-gray-200 rounded-xl hover:bg-gray-50 transition font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={confirmDelete}
                  className="px-6 py-2.5 bg-red-600 text-white rounded-xl hover:bg-red-700 transition font-medium flex items-center gap-2"
                >
                  <Trash2 className="h-5 w-5" />
                  Delete Service
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ✅ CSS Animations */}
      <style jsx>{`
        @keyframes slideDown {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-slideDown {
          animation: slideDown 0.3s ease-out;
        }
        .line-clamp-2 {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      `}</style>
    </div>
  );
};

export default ServiceCatalogManagement;