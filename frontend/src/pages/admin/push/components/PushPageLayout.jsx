import React from 'react';
import { RefreshCw, Plus } from 'lucide-react';
import PushStatsBar, { PushAlerts } from './PushStatsBar';

/**
 * Shared Bookings-style shell for push admin pages.
 */
const PushPageLayout = ({
  icon: Icon,
  title,
  subtitle,
  stats,
  statLabel = 'Total',
  statValue,
  error,
  success,
  onRefresh,
  primaryAction,
  showStats = true,
  children,
}) => (
  <div className="space-y-6 min-w-0 max-w-full overflow-x-hidden">
    <div className="relative overflow-hidden bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 rounded-2xl p-6 text-white shadow-2xl shadow-orange-500/20 border border-white/10">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-20 -left-20 w-64 h-64 bg-amber-400/20 rounded-full blur-3xl" />
      </div>
      <div className="relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10">
              <Icon className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold">{title}</h1>
          </div>
          <p className="text-orange-100 text-sm">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {statValue != null && (
            <div className="bg-white/20 backdrop-blur-sm px-4 py-2 rounded-xl border border-white/10">
              <span className="text-sm font-medium">
                {statLabel}: <span className="font-bold text-white">{statValue}</span>
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl border border-white/10 text-white text-sm font-medium hover:bg-white/30 transition flex items-center gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
          {primaryAction && (
            <button
              type="button"
              onClick={primaryAction.onClick}
              className="px-4 py-2 bg-white text-orange-700 rounded-xl text-sm font-semibold hover:shadow-lg transition flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              {primaryAction.label}
            </button>
          )}
        </div>
      </div>
    </div>

    <PushAlerts error={error} success={success} />
    {showStats && stats && <PushStatsBar stats={stats} />}
    {children}
  </div>
);

export default PushPageLayout;
