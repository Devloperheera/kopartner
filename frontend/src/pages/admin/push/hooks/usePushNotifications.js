import { useCallback, useEffect, useMemo, useState } from 'react';
import { adminAxios, API } from '../../../utils/adminAxios';
import {
  EMPTY_CAMPAIGN_FORM,
  EMPTY_GROUP_FORM,
  DEFAULT_AUDIENCE_FILTERS,
  DEFAULT_CAMPAIGN_PAGE_SIZE,
  DEFAULT_GROUP_PAGE_SIZE,
} from '../constants';
import { buildCampaignPayload, buildAudienceQuery } from '../utils';

export default function usePushNotifications(mode = 'campaigns') {
  const [stats, setStats] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [campaigns, setCampaigns] = useState([]);
  const [campaignPage, setCampaignPage] = useState(1);
  const [campaignPageSize, setCampaignPageSize] = useState(DEFAULT_CAMPAIGN_PAGE_SIZE);
  const [campaignPagination, setCampaignPagination] = useState(null);
  const [groups, setGroups] = useState([]);
  const [groupPage, setGroupPage] = useState(1);
  const [groupPageSize, setGroupPageSize] = useState(DEFAULT_GROUP_PAGE_SIZE);
  const [audience, setAudience] = useState([]);
  const [audiencePagination, setAudiencePagination] = useState(null);
  const [audienceSummary, setAudienceSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_CAMPAIGN_FORM);
  const [formLoading, setFormLoading] = useState(false);
  const [preview, setPreview] = useState(null);

  const [groupModal, setGroupModal] = useState(false);
  const [groupForm, setGroupForm] = useState(EMPTY_GROUP_FORM);
  const [editingGroup, setEditingGroup] = useState(null);
  const [groupPreview, setGroupPreview] = useState(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyRows, setHistoryRows] = useState([]);
  const [historyCampaign, setHistoryCampaign] = useState(null);

  const [audienceFilters, setAudienceFilters] = useState(DEFAULT_AUDIENCE_FILTERS);

  const showMsg = useCallback((msg, isError = false) => {
    if (isError) {
      setError(msg);
      setSuccess('');
    } else {
      setSuccess(msg);
      setError('');
    }
    setTimeout(() => {
      setError('');
      setSuccess('');
    }, 4000);
  }, []);

  const fetchMeta = useCallback(async () => {
    try {
      const [s, f] = await Promise.all([
        adminAxios.get(`${API}/admin/push-notifications/stats`),
        adminAxios.get(`${API}/admin/push-notifications/filter-options`),
      ]);
      setStats(s.data?.data || s.data || null);
      setFilterOptions(f.data?.data || f.data || null);
    } catch {
      setStats({
        total_campaigns: 0,
        draft: 0,
        sent: 0,
        failed: 0,
        scheduled: 0,
        users_with_fcm: 0,
        fcm_ready: true,
        fcm_error: null,
      });
      setFilterOptions({
        countries: [{ code: 'IN', name: 'India' }],
        roles: [{ value: 'client', label: 'Client' }, { value: 'kopartner', label: 'KoPartner' }],
        device_types: ['android', 'ios'],
      });
    }
  }, []);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAxios.get(
        `${API}/admin/push-notifications?page=${campaignPage}&page_size=${campaignPageSize}`
      );
      setCampaigns(res.data?.data?.campaigns || []);
      setCampaignPagination(res.data?.data?.pagination || null);
    } catch {
      setCampaigns([]);
      setCampaignPagination(null);
    } finally {
      setLoading(false);
    }
  }, [campaignPage, campaignPageSize]);

  const fetchGroups = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/push-groups`);
      setGroups(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch {
      setGroups([]);
    }
  }, []);

  const fetchAudienceSummary = useCallback(async (filters) => {
    try {
      const params = buildAudienceQuery(filters, 1);
      params.delete('page');
      params.delete('page_size');
      const res = await adminAxios.get(`${API}/admin/push-notifications/audience/count?${params}`);
      setAudienceSummary(res.data?.data || null);
    } catch {
      setAudienceSummary(null);
    }
  }, []);

  const fetchAudience = useCallback(async () => {
    setLoading(true);
    try {
      const params = buildAudienceQuery(audienceFilters);
      const [listRes] = await Promise.all([
        adminAxios.get(`${API}/admin/push-notifications/audience?${params}`),
        fetchAudienceSummary(audienceFilters),
      ]);
      setAudience(listRes.data?.data?.users || []);
      setAudiencePagination(listRes.data?.data?.pagination || null);
    } catch {
      setAudience([]);
      setAudiencePagination(null);
    } finally {
      setLoading(false);
    }
  }, [audienceFilters, fetchAudienceSummary]);

  useEffect(() => {
    fetchMeta();
    if (mode === 'groups') {
      fetchGroups();
    }
  }, [mode, fetchMeta, fetchGroups]);

  useEffect(() => {
    if (mode !== 'campaigns') return;
    fetchCampaigns();
    fetchGroups();
  }, [mode, fetchCampaigns, fetchGroups]);

  useEffect(() => {
    if (mode !== 'audience') return;
    fetchAudience();
  }, [mode, audienceFilters.page, audienceFilters.page_size, fetchAudience]);

  const paginatedGroups = useMemo(() => {
    const start = (groupPage - 1) * groupPageSize;
    return groups.slice(start, start + groupPageSize);
  }, [groups, groupPage, groupPageSize]);

  const groupPagination = useMemo(() => ({
    page: groupPage,
    page_size: groupPageSize,
    total: groups.length,
    total_pages: Math.max(1, Math.ceil(groups.length / groupPageSize) || 1),
  }), [groups.length, groupPage, groupPageSize]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(groups.length / groupPageSize) || 1);
    if (groupPage > maxPage) setGroupPage(maxPage);
  }, [groups.length, groupPage, groupPageSize]);

  const handleCampaignPageChange = useCallback((page) => {
    setCampaignPage(page);
  }, []);

  const handleCampaignPageSizeChange = useCallback((size) => {
    setCampaignPageSize(size);
    setCampaignPage(1);
  }, []);

  const handleGroupPageChange = useCallback((page) => {
    setGroupPage(page);
  }, []);

  const handleGroupPageSizeChange = useCallback((size) => {
    setGroupPageSize(size);
    setGroupPage(1);
  }, []);

  const handleAudiencePageChange = useCallback((page) => {
    setAudienceFilters((prev) => ({ ...prev, page }));
  }, []);

  const handleAudiencePageSizeChange = useCallback((size) => {
    setAudienceFilters((prev) => ({ ...prev, page_size: size, page: 1 }));
  }, []);

  const refreshAll = () => {
    fetchMeta();
    if (mode === 'campaigns') {
      fetchCampaigns();
      fetchGroups();
    } else if (mode === 'groups') {
      fetchGroups();
    } else if (mode === 'audience') {
      fetchAudience();
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_CAMPAIGN_FORM);
    setPreview(null);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      title: c.title || '',
      body: c.body || '',
      image_url: c.image_url || '',
      deep_link: c.deep_link || '',
      target_type: c.target_type || 'filtered',
      group_id: c.group_id || '',
      user_ids: Array.isArray(c.user_ids) ? c.user_ids.join(',') : '',
      filters: {
        ...EMPTY_CAMPAIGN_FORM.filters,
        ...(c.filters || {}),
      },
    });
    setPreview(null);
    setModalOpen(true);
  };

  const openNewGroup = () => {
    setEditingGroup(null);
    setGroupForm(EMPTY_GROUP_FORM);
    setGroupPreview(null);
    setGroupModal(true);
  };

  const openEditGroup = (g) => {
    setEditingGroup(g);
    setGroupForm({
      name: g.name,
      description: g.description || '',
      filters: { ...EMPTY_GROUP_FORM.filters, ...(g.filters || {}) },
      user_ids: '',
    });
    setGroupPreview(null);
    setGroupModal(true);
  };

  const handlePreview = async () => {
    setFormLoading(true);
    try {
      const res = await adminAxios.post(
        `${API}/admin/push-notifications/preview-audience`,
        buildCampaignPayload(form)
      );
      setPreview(res.data?.data || null);
    } catch (err) {
      showMsg(err.response?.data?.message || 'Preview fail', true);
    } finally {
      setFormLoading(false);
    }
  };

  const handleGroupPreview = async () => {
    if (!editingGroup?.id && !groupForm.name.trim()) {
      showMsg('Pehle group save karein ya preview ke liye existing group edit karein', true);
      return;
    }
    setFormLoading(true);
    try {
      if (editingGroup?.id) {
        const res = await adminAxios.post(
          `${API}/admin/push-groups/${editingGroup.id}/preview-audience`,
          { filters: groupForm.filters }
        );
        setGroupPreview(res.data?.data || null);
      } else {
        const res = await adminAxios.post(`${API}/admin/push-notifications/preview-audience`, {
          target_type: 'filtered',
          filters: groupForm.filters,
          user_ids: groupForm.user_ids
            ? groupForm.user_ids.split(',').map((s) => s.trim()).filter(Boolean)
            : [],
        });
        setGroupPreview(res.data?.data || null);
      }
    } catch (err) {
      showMsg(err.response?.data?.message || 'Group preview fail', true);
    } finally {
      setFormLoading(false);
    }
  };

  const handleSave = async (andSend = false) => {
    if (!form.title.trim() || !form.body.trim()) {
      showMsg('Title aur body zaroori hain', true);
      return;
    }
    setFormLoading(true);
    try {
      let campaignId = editing?.id;
      const payload = buildCampaignPayload(form);
      if (editing) {
        await adminAxios.put(`${API}/admin/push-notifications/${editing.id}`, payload);
      } else {
        const res = await adminAxios.post(`${API}/admin/push-notifications`, payload);
        campaignId = res.data?.data?.id;
      }
      if (andSend && campaignId) {
        if (!window.confirm('Kya aap is push notification ko abhi send karna chahte ho?')) {
          setFormLoading(false);
          await fetchCampaigns();
          setModalOpen(false);
          return;
        }
        await adminAxios.post(`${API}/admin/push-notifications/${campaignId}/send`);
        showMsg('✅ Notification send ho gayi');
      } else {
        showMsg(editing ? '✅ Campaign update ho gaya' : '✅ Campaign draft save ho gaya');
      }
      setModalOpen(false);
      fetchCampaigns();
      fetchMeta();
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ Save fail', true);
    } finally {
      setFormLoading(false);
    }
  };

  const handleSend = async (id) => {
    if (!window.confirm('Is campaign ko abhi FCM se send karein?')) return;
    try {
      await adminAxios.post(`${API}/admin/push-notifications/${id}/send`);
      showMsg('✅ Send complete');
      fetchCampaigns();
      fetchMeta();
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ Send fail', true);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Campaign delete karein?')) return;
    try {
      await adminAxios.delete(`${API}/admin/push-notifications/${id}`);
      showMsg('✅ Deleted');
      fetchCampaigns();
      fetchMeta();
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ Delete fail', true);
    }
  };

  const openHistory = async (c) => {
    setHistoryCampaign(c);
    setHistoryOpen(true);
    try {
      const res = await adminAxios.get(
        `${API}/admin/push-notifications/${c.id}/history?page_size=100`
      );
      setHistoryRows(res.data?.data?.history || []);
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ History fail', true);
      setHistoryRows([]);
    }
  };

  const saveGroup = async () => {
    if (!groupForm.name.trim()) {
      showMsg('Group name required', true);
      return;
    }
    setFormLoading(true);
    try {
      const payload = {
        name: groupForm.name.trim(),
        description: groupForm.description,
        filters: groupForm.filters,
        user_ids: groupForm.user_ids
          ? groupForm.user_ids.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
      };
      if (editingGroup) {
        await adminAxios.put(`${API}/admin/push-groups/${editingGroup.id}`, payload);
      } else {
        await adminAxios.post(`${API}/admin/push-groups`, payload);
      }
      showMsg('✅ Group saved');
      setGroupModal(false);
      fetchGroups();
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ Group save fail', true);
    } finally {
      setFormLoading(false);
    }
  };

  const deleteGroup = async (id) => {
    if (!window.confirm('Group delete?')) return;
    try {
      await adminAxios.delete(`${API}/admin/push-groups/${id}`);
      showMsg('✅ Group deleted');
      fetchGroups();
    } catch (err) {
      showMsg(err.response?.data?.message || '❌ Delete fail', true);
    }
  };

  return {
    mode,
    stats,
    filterOptions,
    campaigns,
    campaignPage,
    campaignPageSize,
    campaignPagination,
    handleCampaignPageChange,
    handleCampaignPageSizeChange,
    groups,
    paginatedGroups,
    groupPage,
    groupPageSize,
    groupPagination,
    handleGroupPageChange,
    handleGroupPageSizeChange,
    audience,
    audiencePagination,
    audienceSummary,
    loading,
    error,
    success,
    modalOpen,
    setModalOpen,
    editing,
    form,
    setForm,
    formLoading,
    preview,
    groupModal,
    setGroupModal,
    groupForm,
    setGroupForm,
    editingGroup,
    groupPreview,
    historyOpen,
    setHistoryOpen,
    historyRows,
    historyCampaign,
    audienceFilters,
    setAudienceFilters,
    showMsg,
    refreshAll,
    openCreate,
    openEdit,
    openNewGroup,
    openEditGroup,
    handlePreview,
    handleGroupPreview,
    handleSave,
    handleSend,
    handleDelete,
    openHistory,
    saveGroup,
    deleteGroup,
    fetchAudience,
    handleAudiencePageChange,
    handleAudiencePageSizeChange,
  };
}
