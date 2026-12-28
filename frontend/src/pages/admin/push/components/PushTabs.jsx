import React from 'react';
import { Bell, Users, Smartphone } from 'lucide-react';

const TABS = [
  { key: 'campaigns', label: 'Campaigns', icon: Bell },
  { key: 'groups', label: 'Groups', icon: Users },
  { key: 'audience', label: 'FCM Audience', icon: Smartphone },
];

const PushTabs = ({ tab, onChange }) => (
  <div className="flex gap-1 bg-white rounded-xl p-1 border border-gray-100 shadow-sm">
    {TABS.map((t) => (
      <button
        key={t.key}
        type="button"
        onClick={() => onChange(t.key)}
        className={`flex-1 px-4 py-2.5 text-sm font-medium flex items-center justify-center gap-2 rounded-lg transition ${
          tab === t.key
            ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-md'
            : 'text-gray-600 hover:bg-gray-50'
        }`}
      >
        <t.icon className="h-4 w-4" /> {t.label}
      </button>
    ))}
  </div>
);

export default PushTabs;
