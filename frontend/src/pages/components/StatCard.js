import React from 'react';
import { Sparkles, TrendingUp, TrendingDown } from 'lucide-react';

const StatCard = ({ label, value, icon: Icon, gradient, subtitle, trend, trendValue, action }) => {
  const gradients = {
    purple: 'from-purple-500 to-purple-700',
    blue: 'from-blue-500 to-blue-700',
    green: 'from-emerald-500 to-emerald-700',
    orange: 'from-orange-500 to-orange-700',
    pink: 'from-pink-500 to-pink-700',
    cyan: 'from-cyan-500 to-cyan-700',
    indigo: 'from-indigo-500 to-indigo-700',
    rose: 'from-rose-500 to-rose-700',
    amber: 'from-amber-500 to-amber-700',
    teal: 'from-teal-500 to-teal-700',
  };

  return (
    <div className={`relative bg-gradient-to-br ${gradients[gradient]} rounded-2xl p-6 text-white shadow-xl hover:shadow-2xl transition-all duration-300 hover:-translate-y-1 overflow-hidden group border border-white/20`}>
      <div className="absolute inset-0 bg-gradient-to-r from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      <div className="absolute -top-20 -right-20 w-40 h-40 bg-white/10 rounded-full blur-2xl animate-pulse"></div>
      <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-white/5 rounded-full blur-2xl animate-pulse delay-1000"></div>
      <Sparkles className="absolute top-2 right-2 h-4 w-4 text-white/30 animate-pulse" />
      <div className="relative z-10">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-white/80 tracking-wide">{label}{action}</p>
            <p className="text-2xl font-bold mt-1 tracking-tight">{value}</p>
            {subtitle && <p className="text-xs text-white/60 mt-1">{subtitle}</p>}
            {trend && (
              <div className="flex items-center gap-1 mt-2 bg-white/20 backdrop-blur-sm px-2 py-1 rounded-full inline-flex">
                {trend === 'up' ? <TrendingUp className="h-3 w-3 text-green-300" /> : <TrendingDown className="h-3 w-3 text-red-300" />}
                <span className={`text-xs font-medium ${trend === 'up' ? 'text-green-300' : 'text-red-300'}`}>{trendValue}</span>
              </div>
            )}
          </div>
          <div className="p-3 rounded-xl bg-white/20 backdrop-blur-sm border border-white/20 shadow-lg group-hover:scale-110 transition-transform duration-300">
            <Icon className="h-6 w-6 text-white" />
          </div>
        </div>
        <div className="mt-4 w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-white/80 to-white/40 rounded-full animate-pulse" style={{ width: '65%' }}></div>
        </div>
      </div>
    </div>
  );
};

export default StatCard;