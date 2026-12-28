import React from 'react';
import { Bell, Plus, RefreshCw } from 'lucide-react';

const PushHeader = ({ stats, tab, onRefresh, onNewCampaign, onNewGroup }) => (
  <div className="relative overflow-hidden bg-gradient-to-r from-purple-600 via-pink-600 to-purple-600 rounded-2xl p-6 text-white shadow-2xl shadow-purple-500/20 border border-white/10">
    <div className="absolute inset-0 opacity-10">
      <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl" />
      <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-pink-400/20 rounded-full blur-3xl" />
    </div>
    <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10">
            <Bell className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold">Push Notifications</h1>
        </div>
        <p className="text-purple-100 text-sm">
          FCM campaigns · advanced filters · groups · 14L+ users support
        </p>
      </div>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10">
          <span className="text-sm font-medium">
            Total: <span className="font-bold text-white">{stats?.total_campaigns || 0}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="px-4 py-2 bg-white/20 backdrop-blur-sm text-white rounded-xl hover:bg-white/30 transition flex items-center gap-2 text-sm border border-white/10"
        >
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
        {tab === 'campaigns' && (
          <button
            type="button"
            onClick={onNewCampaign}
            className="px-4 py-2 bg-white text-purple-600 rounded-xl font-semibold hover:shadow-lg hover:scale-105 transition flex items-center gap-2 text-sm"
          >
            <Plus className="h-4 w-4" /> New Campaign
          </button>
        )}
        {tab === 'groups' && (
          <button
            type="button"
            onClick={onNewGroup}
            className="px-4 py-2 bg-white text-purple-600 rounded-xl font-semibold hover:shadow-lg hover:scale-105 transition flex items-center gap-2 text-sm"
          >
            <Plus className="h-4 w-4" /> New Group
          </button>
        )}
      </div>
    </div>
  </div>
);

export default PushHeader;
