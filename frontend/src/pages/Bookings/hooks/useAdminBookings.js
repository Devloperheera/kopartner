import { useState, useEffect, useRef, useCallback } from 'react';
import { adminAxios, API } from '../../../utils/adminAxios';

const CACHE_PREFIX = 'kopartner_admin_bookings_v2_';

function buildParams({
  page,
  pageSize,
  statusFilter,
  payoutFilter,
  search,
  startDate,
  endDate,
}) {
  const params = new URLSearchParams();
  if (statusFilter) params.append('status', statusFilter);
  if (payoutFilter) params.append('payout_done', payoutFilter);
  if (search) params.append('search', search);
  if (startDate) params.append('start_date', startDate);
  if (endDate) params.append('end_date', endDate);
  params.append('page', page);
  params.append('page_size', pageSize);
  return params;
}

function readSessionCache(key) {
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.bookings) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionCache(key, data) {
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify({
      bookings: data.bookings,
      total: data.total,
      cachedAt: Date.now(),
    }));
  } catch {
    // ignore quota errors
  }
}

export function useAdminBookings({
  page,
  pageSize,
  statusFilter,
  payoutFilter,
  search,
  startDate,
  endDate,
}) {
  const [bookings, setBookings] = useState([]);
  const [total, setTotal] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const abortRef = useRef(null);
  const hasDataRef = useRef(false);
  const requestSeqRef = useRef(0);

  const fetchBookings = useCallback(async () => {
    const params = buildParams({
      page,
      pageSize,
      statusFilter,
      payoutFilter,
      search,
      startDate,
      endDate,
    });
    const cacheKey = params.toString();
    const seq = ++requestSeqRef.current;

    const cached = readSessionCache(cacheKey);
    if (cached) {
      setBookings(cached.bookings);
      setTotal(cached.total ?? 0);
      hasDataRef.current = true;
      setInitialLoading(false);
    } else if (!hasDataRef.current) {
      setInitialLoading(true);
    } else {
      setRefreshing(true);
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await adminAxios.get(`${API}/admin/bookings?${params}`, {
        signal: controller.signal,
        timeout: 25000,
      });

      if (seq !== requestSeqRef.current) return;

      const payload = res.data?.data || {};
      const bookingsList = payload.bookings || (Array.isArray(payload) ? payload : []);
      const nextTotal = payload.total ?? res.data?.pagination?.total ?? 0;

      setBookings(bookingsList);
      setTotal(nextTotal);
      hasDataRef.current = true;
      writeSessionCache(cacheKey, { bookings: bookingsList, total: nextTotal });
    } catch (err) {
      if (err.code === 'ERR_CANCELED' || err.name === 'CanceledError') return;
      if (seq !== requestSeqRef.current) return;
      console.error('Failed to fetch bookings:', err);
    } finally {
      if (seq === requestSeqRef.current) {
        setInitialLoading(false);
        setRefreshing(false);
      }
    }
  }, [page, pageSize, statusFilter, payoutFilter, search, startDate, endDate]);

  useEffect(() => {
    fetchBookings();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [fetchBookings]);

  return {
    bookings,
    total,
    initialLoading,
    refreshing,
    fetchBookings,
    setBookings,
    setTotal,
  };
}
