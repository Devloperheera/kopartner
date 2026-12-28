import { useMemo } from 'react';

export function getProfilePhoto(user) {
  if (!user) return null;
  return user?.profile_photo || user?.profile?.profile_photo || null;
}

export function getUserName(user) {
  if (!user) return '—';
  return user?.name || user?.profile?.name || '—';
}

export function getUserPhone(user) {
  if (!user) return '';
  return user?.phone || '';
}

function roundMoney(n) {
  return Math.round(Number(n || 0) * 100) / 100;
}

/** AMT = base (GST excluded); GST = 18% of base; TOTAL = AMT + GST (actual paid) */
function computeBookingAmounts(baseAmount) {
  const amountWithoutGst = roundMoney(baseAmount);
  const gstAmount = amountWithoutGst > 0 ? roundMoney(amountWithoutGst * 0.18) : 0;
  const totalWithGst = roundMoney(amountWithoutGst + gstAmount);
  const commissionAmount = amountWithoutGst > 0 ? roundMoney(amountWithoutGst * 0.20) : 0;
  return { amountWithoutGst, gstAmount, totalWithGst, commissionAmount };
}

function sumServiceRates(services) {
  if (!services?.length) return 0;
  return services.reduce((sum, s) => sum + Number(s.rate || s.price || 0), 0);
}

function resolveBaseAmount(booking) {
  const fromServices = sumServiceRates(booking.selected_services);
  if (fromServices > 0) return fromServices;

  if (booking.amount_without_gst != null && Number(booking.amount_without_gst) > 0) {
    return roundMoney(booking.amount_without_gst);
  }

  if (Number(booking.amount) > 0 && booking.gst != null && booking.total_amount != null) {
    const base = roundMoney(booking.amount);
    const expectedTotal = roundMoney(base + Number(booking.gst));
    if (Math.abs(expectedTotal - Number(booking.total_amount)) < 0.05) {
      return base;
    }
  }

  if (Number(booking.amount) > 0) {
    return roundMoney(Number(booking.amount) / 1.18);
  }

  if (booking.payout_amount) {
    return roundMoney(Number(booking.payout_amount));
  }

  return 0;
}

export function calculateAmountBreakdown(booking) {
  if (
    booking.amount != null
    && booking.gst != null
    && booking.total_amount != null
  ) {
    const base = roundMoney(booking.amount);
    const gst = roundMoney(booking.gst);
    const total = roundMoney(booking.total_amount);
    if (Math.abs(roundMoney(base + gst) - total) < 0.05) {
      return {
        amountWithoutGst: base,
        gstAmount: gst,
        totalWithGst: total,
        commissionAmount: roundMoney(booking.commission ?? base * 0.20),
      };
    }
  }
  return computeBookingAmounts(resolveBaseAmount(booking));
}

export function getOtpServiceInfo(booking) {
  const otpVerified = Boolean(booking.otp_verified) || Boolean(booking.started_at) || booking.status === 'in_progress';
  const serviceStarted = Boolean(booking.service_started) || Boolean(booking.started_at) || booking.status === 'in_progress';
  return { otpVerified, serviceStarted };
}

export function formatDateTime(value) {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return String(value);
  }
}

/** "__cafe___food_partner" → "Cafe Food Partner" */
function prettifyServiceKey(value) {
  return String(value || '')
    .replace(/[_\-–]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Booking ki service ka naam — backend service_name, warna selected_services se */
export function getBookingServiceName(booking) {
  if (!booking) return 'Service';
  if (booking.service_name) return booking.service_name;
  const names = (booking.selected_services || [])
    .map((s) => {
      const name = s?.name || s?.service_key;
      // Old bookings stored the key (e.g. "hangingout") as name
      return name && /[_]|^[a-z0-9]+$/.test(name) ? prettifyServiceKey(name) : name;
    })
    .filter(Boolean);
  return names.length ? names.join(', ') : 'Service';
}

export function formatCurrency(amount) {
  return `₹${Number(amount || 0).toFixed(2)}`;
}

/** KoPartner ko service amount (GST hata kar) ka 80% — 20% platform commission */
export function getKoPartnerEarningsAmount(booking) {
  if (Number(booking.display_kopartner_share) > 0) {
    return roundMoney(booking.display_kopartner_share);
  }
  const { amountWithoutGst } = calculateAmountBreakdown(booking);
  return amountWithoutGst > 0 ? roundMoney(amountWithoutGst * 0.8) : 0;
}

/** Booking list / modal — hirer = total paid (with GST), KoPartner = 80% of base */
export function getBookingListDisplayAmount(booking, { forKoPartner = false } = {}) {
  if (!booking) return null;
  if (forKoPartner) {
    const earn = getKoPartnerEarningsAmount(booking);
    return earn > 0 ? earn : null;
  }
  // Backend sends the real paid amount (handles rebook discount)
  if (Number(booking.display_total_paid) > 0) return roundMoney(booking.display_total_paid);
  const { totalWithGst, amountWithoutGst } = calculateAmountBreakdown(booking);
  if (totalWithGst > 0) return totalWithGst;
  if (amountWithoutGst > 0) return roundMoney(amountWithoutGst * 1.18);
  const raw = Number(booking.amount || 0);
  return raw > 0 ? raw : null;
}

export function buildBookingRowView(booking) {
  const breakdown = calculateAmountBreakdown(booking);
  return {
    booking,
    hirerPhoto: getProfilePhoto(booking.hirer),
    providerPhoto: getProfilePhoto(booking.provider),
    hirerName: getUserName(booking.hirer),
    providerName: getUserName(booking.provider),
    hirerPhone: getUserPhone(booking.hirer),
    providerPhone: getUserPhone(booking.provider),
    ...breakdown,
    ...getOtpServiceInfo(booking),
    startedLabel: formatDateTime(booking.started_at),
  };
}

export function useBookingRows(bookings) {
  return useMemo(
    () => (bookings || []).map((b) => buildBookingRowView(b)),
    [bookings],
  );
}

export const STATUS_COLORS = {
  pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  accepted: 'bg-blue-100 text-blue-700 border-blue-200',
  in_progress: 'bg-indigo-100 text-indigo-700 border-indigo-200',
  otp_pending: 'bg-violet-100 text-violet-700 border-violet-200',
  completed: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  rejected: 'bg-rose-100 text-rose-700 border-rose-200',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  payment_pending: 'bg-amber-100 text-amber-700 border-amber-200',
};

export const STATUS_LABELS = {
  pending: 'Pending',
  accepted: 'Accepted',
  in_progress: 'In Progress',
  otp_pending: 'OTP Pending',
  completed: 'Completed',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  payment_pending: 'Payment Pending',
};

export const paymentStatusColors = {
  success: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  pending: 'bg-yellow-100 text-yellow-700 border-yellow-200',
  failed: 'bg-rose-100 text-rose-700 border-rose-200',
};

export const CHAT_VIEW_STATUSES = ['accepted', 'in_progress', 'otp_pending', 'completed'];
