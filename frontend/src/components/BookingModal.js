/**
 * BookingModal — assign a paid service credit to a KoPartner.
 * User has already paid for services. This modal just picks date/time/note.
 *
 * Props:
 *   - kopartner: { id, name } — the KoPartner being booked
 *   - isOpen: boolean
 *   - onClose: () => void
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authAxios } from '../context/AuthContext';
import { Calendar, Clock, Loader2, CheckCircle, ShoppingBag } from 'lucide-react';

const API = '/api/v1';

const BookingModal = ({ kopartner, isOpen, onClose }) => {
  const navigate = useNavigate();

  const [credits, setCredits] = useState([]);
  const [selectedCredit, setSelectedCredit] = useState(null);
  const [bookingDate, setBookingDate] = useState('');
  const [bookingTime, setBookingTime] = useState('');
  const [bookingNotes, setBookingNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      fetchCredits();
      setBookingDate('');
      setBookingTime('');
      setBookingNotes('');
      setSelectedCredit(null);
      setError('');
    }
  }, [isOpen]);

  const fetchCredits = async () => {
    setLoading(true);
    try {
      const res = await authAxios.get(`${API}/payments/credits`);
      
      console.log('📥 Credits Response:', res.data);
      
      const allCredits = res.data.data?.credits || [];
      
      console.log('📋 All credits:', allCredits);
      
      // Only unused credits
      const unusedCredits = allCredits.filter(c => !c.used);
      
      console.log('📋 Unused credits:', unusedCredits);
      
      // ✅ Debug: Check transaction_id
      unusedCredits.forEach((c, i) => {
        console.log(`Credit ${i}:`, {
          id: c.id,
          transaction_id: c.transaction_id,
          services: c.services,
          amount: c.amount
        });
      });

      // Try to filter by KoPartner's offered services
      let filtered = unusedCredits;
      try {
        const kpRes = await authAxios.get(`${API}/search/kopartners/${kopartner.id}`);
        const kpServices = (kpRes.data.data?.services || []).map(s => s.service_key).filter(Boolean);

        console.log('📋 KoPartner services:', kpServices);

        if (kpServices.length > 0) {
          const matched = unusedCredits.filter((c) => {
            const creditServiceKeys = (c.services || []).map(s => s.service_key);
            return creditServiceKeys.some(key => kpServices.includes(key));
          });
          
          console.log('📋 Matched credits:', matched);
          
          // Only apply the service filter if it actually matched something
          if (matched.length > 0) filtered = matched;
        }
      } catch (err) {
        console.warn('⚠️ KoPartner profile fetch failed:', err);
        // KoPartner profile fetch failed — show all unused credits
      }

      setCredits(filtered);
      if (filtered.length === 1) setSelectedCredit(filtered[0]);
      
      console.log('✅ Final credits:', filtered);
      console.log('✅ Selected credit:', filtered.length === 1 ? filtered[0] : null);
      
    } catch (err) {
      console.error('❌ Failed to fetch credits:', err);
    }
    setLoading(false);
  };

  const handleSubmit = async () => {
    setError('');
    if (!selectedCredit) { setError('Select a service credit to use'); return; }
    if (!bookingDate) { setError('Select a date'); return; }
    if (!bookingTime) { setError('Select a time'); return; }

    // ✅ Debug: Check payload before sending
    const payload = {
      transaction_id: selectedCredit.transaction_id,
      kopartner_id: kopartner.id,
      preferred_date: bookingDate,
      preferred_time: bookingTime,
      notes: bookingNotes || undefined,
    };
    
    console.log('📤 Booking Request Payload:', payload);
    console.log('📤 Selected Credit:', selectedCredit);
    console.log('📤 Transaction ID:', selectedCredit.transaction_id);

    setSubmitting(true);
    try {
      const response = await authAxios.post(`${API}/payments/assign-booking`, payload);
      console.log('✅ Booking Response:', response.data);
      
      onClose();
      navigate('/bookings');
    } catch (err) {
      console.error('❌ Booking Error:', err.response?.data || err.message);
      setError(err.response?.data?.message || 'Failed to create booking');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !kopartner) return null;

  return (
    <div
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Book {kopartner.name}</h2>
          <p className="text-sm text-gray-500 mb-4">Use your service credit to book this KoPartner</p>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg mb-4 text-sm">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 size={24} className="animate-spin text-purple-500" />
            </div>
          ) : credits.length === 0 ? (
            /* No credits — redirect to buy */
            <div className="text-center py-6">
              <ShoppingBag size={40} className="mx-auto text-gray-300 mb-3" />
              <p className="text-gray-600 mb-4">You don't have any service credits. Purchase a service first.</p>
              <button
                onClick={() => { onClose(); navigate('/services'); }}
                className="px-6 py-2.5 bg-purple-600 text-white rounded-xl font-semibold hover:bg-purple-700"
              >
                Buy Services
              </button>
            </div>
          ) : (
            <>
              {/* Select Credit */}
              {credits.length > 1 && (
                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Select Service Credit</label>
                  <div className="space-y-2">
                    {credits.map((c) => (
                      <button
                        key={c.transaction_id || c.id}
                        type="button"
                        onClick={() => setSelectedCredit(c)}
                        className={`w-full text-left p-3 rounded-lg border-2 transition ${
                          selectedCredit?.transaction_id === c.transaction_id
                            ? 'border-purple-600 bg-purple-50'
                            : 'border-gray-200 hover:border-purple-300'
                        }`}
                      >
                        <p className="font-medium text-sm">
                          {(c.services || []).map(s => s.name || s.service_key?.replace(/_/g, ' ')).join(', ')}
                        </p>
                        <p className="text-xs text-gray-500">₹{c.amount} · {new Date(c.created_at).toLocaleDateString()}</p>
                        <p className="text-xs text-gray-400">ID: {c.transaction_id?.slice(0, 8)}...</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Show selected credit info */}
              {selectedCredit && credits.length === 1 && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-3 mb-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle size={16} className="text-green-600" />
                    <p className="text-sm font-medium text-green-800">
                      Services: {(selectedCredit.services || []).map(s => s.name || s.service_key?.replace(/_/g, ' ')).join(', ')}
                    </p>
                  </div>
                  <p className="text-xs text-green-600 mt-1">₹{selectedCredit.amount} · Purchased {new Date(selectedCredit.created_at).toLocaleDateString()}</p>
                  <p className="text-xs text-gray-500 mt-1">Transaction ID: {selectedCredit.transaction_id?.slice(0, 8)}...</p>
                </div>
              )}

              {/* Date & Time */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Calendar size={13} className="inline mr-1" /> Date
                  </label>
                  <input
                    type="date"
                    value={bookingDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <Clock size={13} className="inline mr-1" /> Time
                  </label>
                  <input
                    type="time"
                    value={bookingTime}
                    onChange={(e) => setBookingTime(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  rows={2}
                  placeholder="Any special requirements..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 resize-none"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button onClick={onClose} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50">
                  Cancel
                </button>
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !selectedCredit}
                  className="flex-1 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl text-sm font-semibold hover:shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : null}
                  {submitting ? 'Booking...' : 'Confirm Booking'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BookingModal;