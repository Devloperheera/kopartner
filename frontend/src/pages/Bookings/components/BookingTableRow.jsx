/** @typedef {import('./bookingsUtils').buildBookingRowView} RowView */

import React, { memo } from 'react';
import {
  Eye, FileText, MessageCircle, Trash2, CheckCircle, DollarSign, PlayCircle, Key,
} from 'lucide-react';
import {
  formatCurrency,
  formatDateTime,
  STATUS_COLORS,
  STATUS_LABELS,
  paymentStatusColors,
  CHAT_VIEW_STATUSES,
} from '../bookingsUtils';
import { useAdminAccess } from '../../admin/access/AdminAccess';
import { Amount } from '../../admin/access/Amount';

const canViewBookingChat = (status) => CHAT_VIEW_STATUSES.includes(status);
const canCancelBooking = (status) => ['pending', 'accepted'].includes(status);
const canComplete = (status) => ['accepted', 'in_progress'].includes(status);
const canMarkPaid = (status) => status === 'completed';

function BookingTableRow({
  row,
  index,
  onOpenImage,
  onOpenName,
  onOpenChat,
  onGenerateInvoice,
  onOpenCancel,
  onOpenComplete,
  onOpenMarkPaid,
}) {
  const { can } = useAdminAccess();
  const b = row.booking;
  const {
    hirerPhoto,
    providerPhoto,
    hirerName,
    providerName,
    hirerPhone,
    providerPhone,
    amountWithoutGst,
    gstAmount,
    commissionAmount,
    totalWithGst,
    otpVerified,
    serviceStarted,
    startedLabel,
  } = row;

  return (
    <tr
      className={`transition-colors border-b border-gray-100 hover:bg-orange-50/70 ${
        index % 2 === 0 ? 'bg-white' : 'bg-slate-50'
      }`}
    >
      <td className="font-medium text-gray-900 border-r border-gray-100 whitespace-nowrap overflow-hidden text-ellipsis text-xs" title={b.service || b.service_type || b.service_key || '—'}>
        {b.service || b.service_type || b.service_key || '—'}
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            className="w-7 h-7 rounded-full border-2 border-blue-200 overflow-hidden cursor-pointer hover:ring-2 hover:ring-blue-400 transition-all flex-shrink-0 group relative"
            onClick={() => (hirerPhoto ? onOpenImage(hirerPhoto, hirerName) : null)}
          >
            {hirerPhoto ? (
              <img src={hirerPhoto} alt={hirerName} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-blue-100 to-blue-200 flex items-center justify-center text-blue-700 font-bold text-[10px]">
                {(hirerName || '?')[0]?.toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenName(b.hirer, 'Hirer', b)}
              className="font-medium text-gray-900 hover:text-blue-600 hover:underline transition text-left block truncate max-w-[90px] text-xs"
              title={hirerName}
            >
              {hirerName}
            </button>
            <div className="text-[10px] text-gray-400 truncate" title={hirerPhone}>{hirerPhone}</div>
          </div>
        </div>
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        <div className="flex items-center gap-1.5 min-w-0">
          <div
            className="w-7 h-7 rounded-full border-2 border-purple-200 overflow-hidden cursor-pointer hover:ring-2 hover:ring-purple-400 transition-all flex-shrink-0"
            onClick={() => (providerPhoto ? onOpenImage(providerPhoto, providerName) : null)}
          >
            {providerPhoto ? (
              <img src={providerPhoto} alt={providerName} loading="lazy" decoding="async" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-purple-100 to-purple-200 flex items-center justify-center text-purple-700 font-bold text-[10px]">
                {(providerName || '?')[0]?.toUpperCase()}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpenName(b.provider, 'Provider', b)}
              className="font-medium text-gray-900 hover:text-purple-600 hover:underline transition text-left block truncate max-w-[90px] text-xs"
              title={providerName}
            >
              {providerName}
            </button>
            <div className="text-[10px] text-gray-400 truncate" title={providerPhone}>{providerPhone}</div>
          </div>
        </div>
      </td>

      <td className="px-2 py-2 text-gray-600 border-r border-gray-100 whitespace-nowrap">
        <div className="font-medium text-gray-800 text-xs">{b.date || b.scheduled_date || '—'}</div>
        <div className="text-[10px] text-gray-400">{b.time || b.preferred_time || ''}</div>
      </td>

      <td className="px-2 py-2 font-medium text-gray-700 border-r border-gray-100 whitespace-nowrap text-xs">
        <Amount>{formatCurrency(amountWithoutGst)}</Amount>
      </td>
      <td className="px-2 py-2 text-purple-600 border-r border-gray-100 whitespace-nowrap text-xs">
        <Amount>{formatCurrency(gstAmount)}</Amount>
      </td>
      <td className="px-2 py-2 text-blue-600 border-r border-gray-100 whitespace-nowrap text-xs">
        <Amount>{formatCurrency(commissionAmount)}</Amount>
      </td>
      <td className="px-2 py-2 font-semibold text-emerald-600 border-r border-gray-100 whitespace-nowrap text-xs">
        <Amount>{formatCurrency(totalWithGst)}</Amount>
      </td>

      <td className="px-2 py-2 border-r border-gray-100 whitespace-nowrap text-xs">
        {Number(b.discount_percent) > 0 ? (
          <div>
            <span className="inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
              {Number(b.discount_percent)}%
            </span>
            {b.discount_amount != null && (
              <div className="text-[10px] text-amber-600 mt-0.5"><Amount>−{formatCurrency(b.discount_amount)}</Amount></div>
            )}
          </div>
        ) : (
          <span className="text-gray-400">—</span>
        )}
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        <span className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap ${STATUS_COLORS[b.status] || 'bg-gray-100 text-gray-600'}`}>
          {STATUS_LABELS[b.status] || b.status || 'pending'}
        </span>
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        <div className="flex gap-1">
          {otpVerified ? (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200 whitespace-nowrap w-fit">
              <Key className="h-2.5 w-2.5" /> OTP
            </span>
          ) : b.status === 'accepted' ? (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 border border-amber-200 whitespace-nowrap w-fit">
              <Key className="h-2.5 w-2.5" /> Pending
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500 border border-gray-200 whitespace-nowrap w-fit">
              OTP —
            </span>
          )}
          {(serviceStarted || b.status === 'in_progress') && startedLabel && startedLabel !== '—' ? (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 border border-indigo-200 whitespace-nowrap w-fit" title={startedLabel}>
              <PlayCircle className="h-2.5 w-2.5" /> {startedLabel}
            </span>
          ) : serviceStarted || b.status === 'in_progress' ? (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-100 text-indigo-700 border border-indigo-200 whitespace-nowrap w-fit">
              <PlayCircle className="h-2.5 w-2.5" /> Started
            </span>
          ) : b.status === 'completed' && otpVerified ? (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap w-fit">
              <CheckCircle className="h-2.5 w-2.5" /> Done
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-400 border border-gray-200 whitespace-nowrap w-fit">
              Not Started
            </span>
          )}
        </div>
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        {b.completed_at ? (
          <div className="flex flex-col">
            <span className="text-emerald-600 font-medium text-xs">{formatDateTime(b.completed_at)}</span>
            {b.auto_completed && <span className="text-[9px] text-gray-400">(Auto)</span>}
          </div>
        ) : b.status === 'completed' ? (
          <span className="text-emerald-600 text-xs">✓ Completed</span>
        ) : (
          <span className="text-gray-400 text-xs">—</span>
        )}
      </td>

      <td className="px-2 py-2 border-r border-gray-100">
        <span className={`inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-medium border whitespace-nowrap ${paymentStatusColors[b.payment_status] || 'bg-gray-100 text-gray-500'}`}>
          {b.payment_status || '—'}
        </span>
      </td>

      <td className="px-2 py-2">
        <div className="flex items-center gap-1 flex-nowrap">
          <button type="button" onClick={() => onGenerateInvoice(b)} className="p-1.5 rounded-lg hover:bg-indigo-50 text-indigo-600 transition border border-transparent hover:border-indigo-200 flex-shrink-0" title="Invoice">
            <FileText className="h-3.5 w-3.5" />
          </button>
          {can('bookings.chat') && canViewBookingChat(b.status) && (
            <button type="button" onClick={() => onOpenChat(b)} className="px-2 py-1 rounded-lg text-[10px] font-medium bg-purple-600 text-white hover:bg-purple-700 transition flex items-center gap-0.5 whitespace-nowrap flex-shrink-0" title="View chat">
              <MessageCircle className="h-2.5 w-2.5" /> Chat
            </button>
          )}
          {can('bookings.cancel') && canCancelBooking(b.status) && (
            <button type="button" onClick={() => onOpenCancel(b.id)} className="p-1.5 rounded-lg hover:bg-rose-50 text-rose-500 transition border border-transparent hover:border-rose-200 flex-shrink-0" title="Cancel">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {can('bookings.complete') && !b.payout_done && canComplete(b.status) && (
            <button type="button" onClick={() => onOpenComplete(b)} className="px-2 py-1 rounded-lg text-[10px] font-medium bg-gradient-to-r from-purple-600 to-indigo-600 text-white border border-purple-200 hover:shadow-lg transition flex items-center gap-0.5 whitespace-nowrap flex-shrink-0" title={can('bookings.payout') ? 'Complete & Paid' : 'Complete'}>
              <CheckCircle className="h-2.5 w-2.5" /> Complete
            </button>
          )}
          {can('bookings.payout') && !b.payout_done && canMarkPaid(b.status) && (
            <button type="button" onClick={() => onOpenMarkPaid(b)} className="px-2 py-1 rounded-lg text-[10px] font-medium bg-amber-600 text-white hover:shadow-lg transition flex items-center gap-0.5 whitespace-nowrap flex-shrink-0" title="Mark Paid">
              <DollarSign className="h-2.5 w-2.5" /> Paid
            </button>
          )}
          {b.payout_done && (
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-0.5 whitespace-nowrap">
              <CheckCircle className="h-2.5 w-2.5" /> Paid
            </span>
          )}
        </div>
      </td>
    </tr>
  );
}

export default memo(BookingTableRow);
