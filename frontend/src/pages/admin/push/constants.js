export const EMPTY_CAMPAIGN_FORM = {
  title: '',
  body: '',
  image_url: '',
  deep_link: '',
  target_type: 'filtered',
  group_id: '',
  user_ids: '',
  filters: {
    countries: [],
    roles: [],
    has_fcm: true,
    is_active: true,
    device_types: [],
    registered_from: '',
    registered_to: '',
    last_active_from: '',
    last_active_to: '',
  },
};

export const EMPTY_GROUP_FORM = {
  name: '',
  description: '',
  filters: {
    countries: [],
    roles: [],
    has_fcm: true,
    is_active: true,
    device_types: [],
    registered_from: '',
    registered_to: '',
    last_active_from: '',
    last_active_to: '',
  },
  user_ids: '',
};

export const DEFAULT_CAMPAIGN_PAGE_SIZE = 15;
export const DEFAULT_GROUP_PAGE_SIZE = 12;

export const DEFAULT_AUDIENCE_FILTERS = {
  has_fcm: 'true',
  is_active: '',
  countries: '',
  roles: '',
  device_types: '',
  search: '',
  registered_from: '',
  registered_to: '',
  last_active_from: '',
  last_active_to: '',
  page: 1,
  page_size: 25,
};

export const STATUS_COLOR = {
  draft: 'bg-gray-100 text-gray-700 border-gray-200',
  scheduled: 'bg-blue-100 text-blue-700 border-blue-200',
  sending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  sent: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  partial: 'bg-orange-100 text-orange-700 border-orange-200',
  failed: 'bg-rose-100 text-rose-700 border-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const TARGET_TYPES = [
  { value: 'filtered', label: 'Filtered (country / role / FCM / device)' },
  { value: 'all', label: 'All users (with filters)' },
  { value: 'group', label: 'Saved group' },
  { value: 'users', label: 'Specific user IDs' },
];

export const FCM_OPTIONS = [
  { value: '', label: 'Sab users' },
  { value: 'true', label: 'Sirf FCM wale' },
  { value: 'false', label: 'FCM nahi hai' },
];

export const ACTIVE_OPTIONS = [
  { value: '', label: 'Active + Inactive' },
  { value: 'true', label: 'Sirf active' },
  { value: 'false', label: 'Sirf inactive' },
];
