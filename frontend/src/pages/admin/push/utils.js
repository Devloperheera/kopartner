export const formatDate = (v) => {
  if (!v) return '—';
  try {
    return new Date(v).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

export const buildCampaignPayload = (form) => ({
  title: form.title.trim(),
  body: form.body.trim(),
  image_url: form.image_url.trim() || null,
  deep_link: form.deep_link.trim() || null,
  target_type: form.target_type,
  group_id: form.target_type === 'group' ? form.group_id || null : null,
  user_ids:
    form.target_type === 'users'
      ? form.user_ids.split(',').map((s) => s.trim()).filter(Boolean)
      : [],
  filters:
    form.target_type === 'filtered' || form.target_type === 'all' || form.target_type === 'group'
      ? {
        ...form.filters,
        registered_from: form.filters.registered_from || undefined,
        registered_to: form.filters.registered_to || undefined,
        last_active_from: form.filters.last_active_from || undefined,
        last_active_to: form.filters.last_active_to || undefined,
      }
      : {},
});

export const buildAudienceQuery = (filters, pageSize) => {
  const size = pageSize || filters.page_size || 25;
  const params = new URLSearchParams();
  if (filters.has_fcm) params.set('has_fcm', filters.has_fcm);
  if (filters.is_active) params.set('is_active', filters.is_active);
  if (filters.countries) params.set('countries', filters.countries);
  if (filters.roles) params.set('roles', filters.roles);
  if (filters.device_types) params.set('device_types', filters.device_types);
  if (filters.search) params.set('search', filters.search);
  if (filters.registered_from) params.set('registered_from', filters.registered_from);
  if (filters.registered_to) params.set('registered_to', filters.registered_to);
  if (filters.last_active_from) params.set('last_active_from', filters.last_active_from);
  if (filters.last_active_to) params.set('last_active_to', filters.last_active_to);
  params.set('page', String(filters.page || 1));
  params.set('page_size', String(size));
  return params;
};

export const toggleFilterValue = (arr = [], value) =>
  (arr.includes(value) ? arr.filter((x) => x !== value) : [...arr, value]);

export const formatCount = (n) => {
  if (n == null) return '0';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
  return String(n);
};
