import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth, authAxios } from '../context/AuthContext';
import {
  Star, MapPin, Clock, Wifi, WifiOff, ArrowLeft, Calendar,
  Loader2, User, Heart,
} from 'lucide-react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import BookingModal from '../components/BookingModal';

const API = '/api/v1';

const KoPartnerProfile = () => {
  const { userId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const goBackToSearch = () => {
    if (location.state?.returnTo) {
      navigate(location.state.returnTo);
    } else {
      navigate(-1);
    }
  };

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showBooking, setShowBooking] = useState(false);

  useEffect(() => {
    if (!user) { navigate('/'); return; }
    fetchProfile();
  }, [userId, user]);

  const fetchProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authAxios.get(`${API}/search/kopartners/${userId}`);
      setProfile(res.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load profile');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="flex items-center justify-center pt-32">
          <Loader2 size={32} className="animate-spin text-purple-600" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header />
        <div className="max-w-3xl mx-auto px-4 pt-28 text-center">
          <User size={64} className="mx-auto text-gray-300 mb-4" />
          <h2 className="text-xl font-bold text-gray-700 mb-2">Profile Not Found</h2>
          <p className="text-gray-500 mb-6">{error || 'This KoPartner profile is not available.'}</p>
          <button
            onClick={goBackToSearch}
            className="px-6 py-3 bg-purple-600 text-white rounded-lg font-semibold hover:bg-purple-700 transition"
          >
            Back to Search
          </button>
        </div>
      </div>
    );
  }

  const dayOrder = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  return (
    <div className="min-h-screen bg-gray-50">
      <Header />

      <div className="max-w-4xl mx-auto px-4 py-8 pt-28">
        <button
          type="button"
          onClick={goBackToSearch}
          className="mb-4 inline-flex items-center gap-2 text-purple-700 font-semibold hover:text-purple-900"
        >
          <ArrowLeft size={18} />
          Back to search results
        </button>

        {/* Profile Header */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
          <div className="bg-gradient-to-r from-purple-600 to-pink-600 h-32" />
          <div className="px-6 pb-6 -mt-16">
            <div className="flex items-end gap-4">
              {profile.profile_photo ? (
                <img
                  src={profile.profile_photo}
                  alt={profile.name}
                  className="w-28 h-28 rounded-full object-cover border-4 border-white shadow-lg"
                />
              ) : (
                <div className="w-28 h-28 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-white text-3xl font-bold border-4 border-white shadow-lg">
                  {(profile.name || 'K')[0].toUpperCase()}
                </div>
              )}
              <div className="pb-2">
                <h1 className="text-2xl font-bold text-gray-900">{profile.name}</h1>
                <div className="flex items-center gap-3 mt-1 text-sm text-gray-600">
                  {profile.city && (
                    <span className="flex items-center gap-1">
                      <MapPin size={14} /> {profile.city}
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    {profile.is_online
                      ? <><Wifi size={14} className="text-green-500" /> Online</>
                      : <><WifiOff size={14} className="text-gray-400" /> Offline</>
                    }
                  </span>
                </div>
              </div>
            </div>

            {/* Rating */}
            <div className="flex items-center gap-4 mt-4">
              <div className="flex items-center gap-1">
                <Star size={18} className="text-yellow-500 fill-yellow-500" />
                <span className="text-lg font-bold">{Number(profile.rating).toFixed(2)}</span>
                <span className="text-sm text-gray-500">({profile.total_reviews} reviews)</span>
              </div>
              {profile.member_since && (
                <span className="text-sm text-gray-500 flex items-center gap-1">
                  <Calendar size={14} />
                  Member since {new Date(profile.member_since).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left column — Bio, Hobbies, Reviews */}
          <div className="lg:col-span-2 space-y-6">
            {/* Bio */}
            {profile.bio && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-3">About</h3>
                <p className="text-gray-700 leading-relaxed whitespace-pre-line">{profile.bio}</p>
              </div>
            )}

            {/* Hobbies */}
            {profile.hobbies && profile.hobbies.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-3">Hobbies & Interests</h3>
                <div className="flex flex-wrap gap-2">
                  {profile.hobbies.map((h, i) => (
                    <span key={i} className="px-3 py-1.5 bg-purple-50 text-purple-700 text-sm rounded-full border border-purple-200">
                      {h}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Reviews */}
            {profile.recent_reviews && profile.recent_reviews.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-4">Recent Reviews</h3>
                <div className="space-y-4">
                  {profile.recent_reviews.map((review, i) => (
                    <div key={i} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex items-center">
                          {[...Array(5)].map((_, idx) => (
                            <Star
                              key={idx}
                              size={14}
                              className={idx < review.rating ? 'text-yellow-500 fill-yellow-500' : 'text-gray-300'}
                            />
                          ))}
                        </div>
                        {review.reviewed_at && (
                          <span className="text-xs text-gray-400">
                            {new Date(review.reviewed_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {review.review && (
                        <p className="text-sm text-gray-700">{review.review}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column — Services, Availability, Book button */}
          <div className="space-y-6">
            {/* Services */}
            {profile.services && profile.services.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-3">Services</h3>
                <div className="space-y-2">
                  {profile.services.map((svc, i) => (
                    <div key={i} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                      <span className="text-sm text-gray-700 capitalize">{(svc.service_key || svc.name || '').replace(/_/g, ' ')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Availability */}
            {profile.availability && profile.availability.length > 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                <h3 className="text-lg font-bold text-gray-900 mb-3">Availability</h3>
                <div className="space-y-1.5">
                  {dayOrder.map((day) => {
                    const slot = profile.availability.find((s) => s.day === day);
                    const isEnabled = slot?.enabled;
                    return (
                      <div key={day} className="flex items-center justify-between text-sm">
                        <span className={`font-medium ${isEnabled ? 'text-gray-800' : 'text-gray-400'}`}>
                          {day.slice(0, 3)}
                        </span>
                        {isEnabled ? (
                          <span className="text-gray-600 flex items-center gap-1">
                            <Clock size={12} /> {slot.start} – {slot.end}
                          </span>
                        ) : (
                          <span className="text-gray-400 text-xs">Unavailable</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Book Button */}
            <button
              onClick={() => setShowBooking(true)}
              className="w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 text-white rounded-xl font-bold text-lg hover:shadow-lg transition flex items-center justify-center gap-2"
            >
              <Heart size={20} />
              Book This KoPartner
            </button>
          </div>
        </div>
      </div>

      <BookingModal
        kopartner={profile ? { id: profile.id, name: profile.name } : null}
        isOpen={showBooking}
        onClose={() => setShowBooking(false)}
      />

      <Footer />
    </div>
  );
};

export default KoPartnerProfile;
