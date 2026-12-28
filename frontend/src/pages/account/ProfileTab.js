import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useAuth, authAxios } from '../../context/AuthContext';
import { resolveMediaUrl } from '../../utils/mediaUrl';
import { Camera, Trash2, CheckCircle, Loader2, Plus, X, ShieldCheck, ShieldAlert, Send, FileText, Upload, Eye, AlertCircle } from 'lucide-react';
import VerifyOtpModal from '../../components/VerifyOtpModal';
import { getServiceDisplayPrice } from '../../utils/servicePricing';

const API = '/api/v1';

const CURRENT_YEAR = new Date().getFullYear();
const BIRTH_YEARS = Array.from({ length: 53 }, (_, i) => CURRENT_YEAR - 18 - i);

const DEFAULT_AVAILABILITY = [
  { day: 'Monday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Tuesday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Wednesday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Thursday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Friday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Saturday', enabled: false, start: '09:00', end: '18:00' },
  { day: 'Sunday', enabled: false, start: '09:00', end: '18:00' },
];

// Older versions kept the Aadhar link in the browser; links are now short-lived and fetched on demand
const LEGACY_AADHAR_KEYS = ['aadhar_upload_url', 'aadhar_upload_doc_id', 'aadhar_upload_s3_key'];

const fetchDocumentUrl = async (docId) => {
  const res = await authAxios.get(`${API}/user/me/documents/${docId}`);
  return res.data?.data?.file_url || null;
};

const ProfileTab = () => {
  const { user, refreshUser, updateProfilePhoto } = useAuth();
  const fileInputRef = useRef(null);
  const aadharInputRef = useRef(null);
  const isFirstRender = useRef(true);
  const isUpdating = useRef(false);

  // ── State ──────────────────────────────────────────────────────────────────
  const [form, setForm] = useState({
    name: '',
    city: '',
    pincode: '',
    birth_year: '',
    bio: '',
    hobbies: [],
    upi_id: '',
  });
  const [hobbyInput, setHobbyInput] = useState('');
  const [availability, setAvailability] = useState(DEFAULT_AVAILABILITY);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [serviceCatalog, setServiceCatalog] = useState([]);
  const [selectedServices, setSelectedServices] = useState([]);

  // ── Document Types State ────────────────────────────────────────────────
  const [docTypes, setDocTypes] = useState([]);
  const [aadharDocKey, setAadharDocKey] = useState(null);
  const [docTypesLoaded, setDocTypesLoaded] = useState(false);

  // ── Aadhar Document State ────────────────────────────────────────────────
  const [aadharUploaded, setAadharUploaded] = useState(false);
  const [aadharUrl, setAadharUrl] = useState(null);
  const [uploadingAadhar, setUploadingAadhar] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [aadharDocId, setAadharDocId] = useState(null);
  const [aadharFileInfo, setAadharFileInfo] = useState(null);

  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [originalForm, setOriginalForm] = useState({});
  const [isLoading, setIsLoading] = useState(true);

  // ✅ ERROR MODAL STATE
  const [errorModal, setErrorModal] = useState({
    open: false,
    title: '',
    message: '',
    details: null
  });

  // ── Verification modal state ──────────────────────────────────────────────
  const [verifyModal, setVerifyModal] = useState(null);
  const [changeModal, setChangeModal] = useState(null);
  const [changeNewValue, setChangeNewValue] = useState('');
  const [changeOtpSent, setChangeOtpSent] = useState(false);
  const [changeOtp, setChangeOtp] = useState('');
  const [changeSending, setChangeSending] = useState(false);
  const [changeError, setChangeError] = useState('');

  // ── Fetch Documents ──────────────────────────────────────────────────────
  const fetchAadharDocument = useCallback(async () => {
    try {
      console.log('🔄 Fetching documents from API...');
      const res = await authAxios.get(`${API}/user/me/documents`);
      const documents = res.data.data?.documents || [];
      const types = res.data.data?.document_types || [];
      
      console.log('📄 Document types from API:', types);
      console.log('📄 All documents:', documents);
      
      setDocTypes(types);
      setDocTypesLoaded(true);
      
      const aadharType = types.find(
        dt => dt.key && (
          dt.key.toLowerCase().includes('aadhar') || 
          dt.key.toLowerCase().includes('aadhaar')
        )
      );
      
      if (aadharType) {
        setAadharDocKey(aadharType.key);
        console.log('✅ Found Aadhar document type key:', aadharType.key);
      } else if (types.length > 0) {
        setAadharDocKey(types[0].key);
        console.log('⚠️ Using fallback document type:', types[0].key);
      }
      
      const aadharDoc = documents.find(d => {
        const key = d.doc_type_key?.toLowerCase() || '';
        return key.includes('aadhar') || key.includes('aadhaar');
      });
      
      if (aadharDoc) {
        console.log('✅ Found Aadhar document:', aadharDoc);
        
        setAadharDocId(aadharDoc.id);
        setAadharUploaded(true);
        
        try {
          setAadharUrl(await fetchDocumentUrl(aadharDoc.id));
        } catch (urlErr) {
          console.error('Failed to get Aadhar link:', urlErr);
          setAadharUrl(null);
        }
        
        setAadharFileInfo({
          name: aadharDoc.file_name || 'Aadhar Document',
          size: aadharDoc.file_size || 0,
          uploadedAt: aadharDoc.uploaded_at || aadharDoc.created_at
        });
      } else {
        console.log('❌ No Aadhar document found');
        setAadharUploaded(false);
        setAadharUrl(null);
        setAadharDocId(null);
        setAadharFileInfo(null);
      }
      
      return { aadharDoc, types };
    } catch (err) {
      console.error('Failed to fetch documents:', err);
      setDocTypesLoaded(true);
      return null;
    }
  }, []);

  // ── Cleanup previews on unmount ─────────────────────────────────────────
  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  // ── Check Aadhar on page load ──────────────────────────────────────────
  useEffect(() => {
    LEGACY_AADHAR_KEYS.forEach((key) => localStorage.removeItem(key));
    fetchAadharDocument();
  }, [fetchAadharDocument]);

  // ── Reset change modal ────────────────────────────────────────────────────
  const resetChangeModal = useCallback(() => {
    setChangeModal(null);
    setChangeNewValue('');
    setChangeOtpSent(false);
    setChangeOtp('');
    setChangeSending(false);
    setChangeError('');
  }, []);

  // ── OTP Handlers ──────────────────────────────────────────────────────────
  const handleSendChangeOtp = useCallback(async () => {
    setChangeError('');
    setChangeSending(true);
    try {
      const endpoint = changeModal === 'phone' ? '/user/me/change-phone' : '/user/me/change-email';
      const body = changeModal === 'phone' ? { new_phone: changeNewValue.trim() } : { new_email: changeNewValue.trim() };
      await authAxios.post(`${API}${endpoint}`, body);
      setChangeOtpSent(true);
    } catch (err) {
      setChangeError(err.response?.data?.message || 'Failed to send OTP');
    } finally {
      setChangeSending(false);
    }
  }, [changeModal, changeNewValue]);

  const handleVerifyChangeOtp = useCallback(async () => {
    setChangeError('');
    setChangeSending(true);
    try {
      const endpoint = changeModal === 'phone' ? '/user/me/verify-change-phone' : '/user/me/verify-change-email';
      await authAxios.post(`${API}${endpoint}`, { otp: changeOtp });
      await refreshUser();
      setSuccess(`${changeModal === 'phone' ? 'Phone number' : 'Email address'} updated successfully.`);
      resetChangeModal();
    } catch (err) {
      setChangeError(err.response?.data?.message || 'Invalid OTP');
    } finally {
      setChangeSending(false);
    }
  }, [changeModal, changeOtp, refreshUser, resetChangeModal]);

  // ── Populate form from user context ──────────────────────────────────────
  useEffect(() => {
    if (!user?.profile) {
      setIsLoading(false);
      return;
    }

    if (isUpdating.current) return;
    isUpdating.current = true;

    const p = user.profile;
    const kp = user.kopartner_profile;
    const formData = {
      name: p?.name || '',
      city: p?.city || '',
      pincode: p?.pincode || '',
      birth_year: p?.birth_year || '',
      bio: p?.bio || '',
      hobbies: p?.hobbies || [],
      upi_id: kp?.upi_id || '',
    };
    
    setForm(prev => {
      if (JSON.stringify(prev) === JSON.stringify(formData)) return prev;
      return formData;
    });
    
    setOriginalForm(prev => {
      if (JSON.stringify(prev) === JSON.stringify(formData)) return prev;
      return formData;
    });
    
    setIsDirty(false);
    
    const saved = p?.availability;
    setAvailability(prev => {
      const newAvail = Array.isArray(saved) && saved.length === 7 ? saved : DEFAULT_AVAILABILITY;
      if (JSON.stringify(prev) === JSON.stringify(newAvail)) return prev;
      return newAvail;
    });
    
    if (user?.role === 'kopartner') {
      const kpServices = user?.kopartner_profile?.services || [];
      setSelectedServices(prev => {
        const newServices = kpServices.map(s => s.service_key);
        if (JSON.stringify(prev) === JSON.stringify(newServices)) return prev;
        return newServices;
      });
    }
    
    setIsLoading(false);
    isUpdating.current = false;
  }, [user?.id, user?.profile?.profile_photo]);

  // ── Fetch service catalog for KoPartners ─────────────────────────────────
  useEffect(() => {
    if (user?.role === 'kopartner' && serviceCatalog.length === 0) {
      authAxios.get(`${API}/services`)
        .then(res => {
          let servicesList = [];
          if (res.data?.data?.services) {
            servicesList = res.data.data.services;
          } else if (res.data?.services) {
            servicesList = res.data.services;
          } else if (Array.isArray(res.data?.data)) {
            servicesList = res.data.data;
          } else if (Array.isArray(res.data)) {
            servicesList = res.data;
          }
          setServiceCatalog(servicesList);
        })
        .catch(() => {});
    }
  }, [user?.role, serviceCatalog.length]);

  // ── Dirty state detection ────────────────────────────────────────────────
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    
    if (Object.keys(form).length === 0 || Object.keys(originalForm).length === 0) return;
    const isFormDirty = JSON.stringify(form) !== JSON.stringify(originalForm);
    setIsDirty(isFormDirty);
  }, [form, originalForm]);

  // ── Handlers with useCallback ────────────────────────────────────────────
  const handleChange = useCallback((e) => {
    setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
    setFieldErrors((fe) => ({ ...fe, [e.target.name]: '' }));
  }, []);

  const addHobby = useCallback(() => {
    const h = hobbyInput.trim();
    if (!h) return;
    if (form.hobbies.includes(h) || form.hobbies.length >= 20) {
      setHobbyInput('');
      return;
    }
    setForm((f) => ({ ...f, hobbies: [...f.hobbies, h] }));
    setHobbyInput('');
  }, [hobbyInput, form.hobbies]);

  const removeHobby = useCallback((h) => {
    setForm((f) => ({ ...f, hobbies: f.hobbies.filter((x) => x !== h) }));
  }, []);

  const toggleDay = useCallback((idx) => {
    setAvailability((a) =>
      a.map((slot, i) => (i === idx ? { ...slot, enabled: !slot.enabled } : slot))
    );
  }, []);

  const toggleService = useCallback((key) => {
    setSelectedServices((prev) => {
      const updated = prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key];
      return updated;
    });
  }, []);

  const updateTime = useCallback((idx, field, val) => {
    setAvailability((a) =>
      a.map((slot, i) => (i === idx ? { ...slot, [field]: val } : slot))
    );
  }, []);

  // ── Photo handlers ────────────────────────────────────────────────────────

  const handlePhotoSelect = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setErrorModal({
        open: true,
        title: 'Invalid File Type',
        message: 'Only JPEG, PNG, and WebP images are allowed',
        details: null
      });
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      setErrorModal({
        open: true,
        title: 'File Too Large',
        message: 'File size should be less than 5MB',
        details: null
      });
      return;
    }
    
    if (photoPreview) {
      URL.revokeObjectURL(photoPreview);
    }
    
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setError('');
  }, [photoPreview]);

  const handlePhotoUpload = useCallback(async () => {
    if (!photoFile) {
      setErrorModal({
        open: true,
        title: 'No File Selected',
        message: 'Please select a file to upload',
        details: null
      });
      return;
    }
    
    setUploadingPhoto(true);
    setError('');
    
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      
      const res = await authAxios.post(`${API}/user/me/photo`, fd, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      const photoUrl = resolveMediaUrl(res.data?.data?.profile_photo);
      if (photoUrl) {
        updateProfilePhoto(photoUrl);
      }
      
      await refreshUser({ force: true });
      
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
      setPhotoFile(null);
      setPhotoPreview(null);
      
      setSuccess('Photo updated successfully.');
    } catch (err) {
      console.error('Upload error:', err);
      setErrorModal({
        open: true,
        title: 'Upload Failed',
        message: err.response?.data?.message || 'Failed to upload photo.',
        details: err.response?.data?.detail || null
      });
    } finally {
      setUploadingPhoto(false);
    }
  }, [photoFile, photoPreview, refreshUser, updateProfilePhoto]);

  const handlePhotoDelete = useCallback(async () => {
    if (!window.confirm('Remove your profile photo?')) return;
    setDeletingPhoto(true);
    setError('');
    try {
      await authAxios.delete(`${API}/user/me/photo`);
      await refreshUser({ force: true });
      setSuccess('Photo removed.');
    } catch (err) {
      setErrorModal({
        open: true,
        title: 'Delete Failed',
        message: err.response?.data?.message || 'Failed to remove photo.',
        details: null
      });
    } finally {
      setDeletingPhoto(false);
    }
  }, [refreshUser]);

  // ── Aadhar Document Handlers ─────────────────────────────────────────────

  const handleAadharSelect = useCallback((e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      setErrorModal({
        open: true,
        title: 'Invalid File Type',
        message: 'Only JPEG, PNG, WebP, and PDF files are allowed',
        details: null
      });
      return;
    }
    
    if (file.size > 5 * 1024 * 1024) {
      setErrorModal({
        open: true,
        title: 'File Too Large',
        message: 'File size should be less than 5MB',
        details: null
      });
      return;
    }
    
    if (!aadharDocKey) {
      setErrorModal({
        open: true,
        title: 'Configuration Error',
        message: 'Document type not configured. Please refresh the page.',
        details: null
      });
      return;
    }
    
    const previewUrl = URL.createObjectURL(file);
    setAadharUrl(previewUrl);
    setAadharUploaded(false);
    setAadharFileInfo({
      name: file.name,
      size: file.size,
      type: file.type
    });
    
    handleAadharUpload(file);
  }, [aadharDocKey]);

  const handleAadharUpload = useCallback(async (file) => {
    if (!file) {
      setErrorModal({
        open: true,
        title: 'No File Selected',
        message: 'Please select a file to upload',
        details: null
      });
      return;
    }
    
    if (!aadharDocKey) {
      setErrorModal({
        open: true,
        title: 'Configuration Error',
        message: 'Document type not configured. Please refresh the page.',
        details: null
      });
      return;
    }
    
    setUploadingAadhar(true);
    setError('');
    
    try {
      const fd = new FormData();
      fd.append('document', file);
      fd.append('doc_type_key', aadharDocKey);
      
      console.log('📤 Uploading with doc_type_key:', aadharDocKey);
      
      await authAxios.post(`${API}/user/me/documents`, fd, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      await fetchAadharDocument();
      setSuccess('Aadhar document uploaded successfully!');
      setShowSuccessModal(true);
      
    } catch (err) {
      console.error('Upload error:', err);
      console.error('Error details:', err.response?.data);
      setErrorModal({
        open: true,
        title: 'Upload Failed',
        message: err.response?.data?.message || 'Failed to upload document.',
        details: err.response?.data?.detail || null
      });
      setAadharFileInfo(null);
      setAadharUrl(null);
    } finally {
      setUploadingAadhar(false);
    }
  }, [aadharDocKey, fetchAadharDocument]);

  const handleAadharDelete = useCallback(async () => {
    if (!window.confirm('Remove your Aadhar document?')) return;
    
    setUploadingAadhar(true);
    setError('');
    try {
      if (aadharDocId) {
        await authAxios.delete(`${API}/user/me/documents/${aadharDocId}`);
      }
      
      await fetchAadharDocument();
      
      setAadharUrl(null);
      setAadharFileInfo(null);
      setAadharUploaded(false);
      setAadharDocId(null);
      setSuccess('Aadhar document removed.');
    } catch (err) {
      setErrorModal({
        open: true,
        title: 'Delete Failed',
        message: err.response?.data?.message || 'Failed to remove document.',
        details: null
      });
    } finally {
      setUploadingAadhar(false);
    }
  }, [aadharDocId, fetchAadharDocument]);

  // ── View Aadhar Document ────────────────────────────────────────────────
  const handleViewAadhar = useCallback(async () => {
    // Opened before the request so the browser does not block it as a popup
    const tab = window.open('', '_blank');
    try {
      const url = aadharDocId ? await fetchDocumentUrl(aadharDocId) : null;
      if (!url) throw new Error('No document link');
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch (err) {
      if (tab) tab.close();
      setErrorModal({
        open: true,
        title: 'Document Not Found',
        message: 'Document URL not available.',
        details: null
      });
    }
  }, [aadharDocId]);

  // ── Save profile ──────────────────────────────────────────────────────────

  const handleSave = useCallback(async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setFieldErrors({});

    const errors = {};
    if (form.pincode && (!/^\d{6}$/.test(form.pincode))) {
      errors.pincode = 'Pincode must be exactly 6 digits';
    }
    if (form.birth_year) {
      const age = new Date().getFullYear() - parseInt(form.birth_year);
      if (age < 18) errors.birth_year = 'Must be at least 18 years old';
      if (age > 70) errors.birth_year = 'Invalid birth year';
    }

    if (user?.role === 'kopartner' && form.upi_id) {
      const upiRegex = /^[a-zA-Z0-9.\-_]{1,}@[a-zA-Z0-9]{1,}$/;
      if (!upiRegex.test(form.upi_id.trim())) {
        errors.upi_id = 'Invalid UPI ID format. Expected: username@bank';
      }
    }

    if (user?.role === 'kopartner' && !aadharUploaded) {
      errors.aadhar = 'Please upload your Aadhar document to complete profile';
    }

    if (Object.keys(errors).length > 0) {
      const errorMessages = Object.values(errors).join('\n');
      setErrorModal({
        open: true,
        title: 'Validation Error',
        message: errorMessages,
        details: errors
      });
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name,
        city: form.city,
        pincode: form.pincode,
        birth_year: form.birth_year ? parseInt(form.birth_year) : null,
        bio: form.bio,
        hobbies: form.hobbies,
      };
      
      if (user?.role === 'kopartner') {
        payload.upi_id = form.upi_id.trim() || null;
        payload.availability = availability;
        payload.services = selectedServices.map(key => ({ service_key: key }));
      }

      await authAxios.put(`${API}/user/me/profile`, payload);
      await refreshUser({ force: true });
      
      setOriginalForm({ ...form });
      setIsDirty(false);
      
      setSuccess('Profile saved successfully.');
      
      if (user?.role === 'kopartner' && aadharUploaded) {
        setShowSuccessModal(true);
      }
      
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to save profile.';
      const detail = err.response?.data?.detail;
      
      console.error('❌ Save profile error:', err.response?.data);
      
      setErrorModal({
        open: true,
        title: 'Profile Save Failed',
        message: msg,
        details: detail || null
      });
      
      if (Array.isArray(detail)) {
        const fe = {};
        detail.forEach((d) => {
          const field = d.loc?.[d.loc.length - 1];
          if (field) fe[field] = d.msg;
        });
        if (Object.keys(fe).length > 0) {
          setFieldErrors(fe);
        }
      }
    } finally {
      setSaving(false);
    }
  }, [form, availability, selectedServices, user, refreshUser, aadharUploaded]);

  // ── Memoized values ──────────────────────────────────────────────────────
  const currentPhoto = useMemo(() => {
    if (photoPreview) return photoPreview;
    return resolveMediaUrl(user?.profile?.profile_photo);
  }, [photoPreview, user?.profile?.profile_photo]);

  // ── Loading state ────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
        <div className="flex items-center justify-center py-12">
          <Loader2 size={32} className="animate-spin text-purple-600" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
      <h2 className="text-lg font-bold text-gray-900 mb-6">Profile</h2>

      {/* ✅ ERROR MODAL */}
      {errorModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6 animate-scale-in">
            <div className="flex items-start gap-3 mb-4">
              <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <AlertCircle size={20} className="text-red-600" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-gray-900">{errorModal.title}</h3>
                <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{errorModal.message}</p>
                {errorModal.details && typeof errorModal.details === 'object' && (
                  <div className="mt-2 bg-red-50 rounded-lg p-3 text-xs text-red-700">
                    <pre className="whitespace-pre-wrap font-sans">
                      {JSON.stringify(errorModal.details, null, 2)}
                    </pre>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorModal({ open: false, title: '', message: '', details: null })}
              className="w-full py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold rounded-lg hover:shadow-lg transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg mb-4 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg mb-4 text-sm">
          {success}
        </div>
      )}

      {/* ─── AADHAR DOCUMENT SECTION ─── */}
      {(user?.role === 'kopartner') && (
        <div className="mb-6 pb-6 border-b border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
              <FileText size={18} className="text-purple-600" />
              Aadhar Document
              <span className="text-xs text-red-500 font-normal">* Required</span>
            </h3>
            {fieldErrors.aadhar && (
              <p className="text-xs text-red-500">{fieldErrors.aadhar}</p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="flex-1 w-full">
              {aadharUrl && aadharUploaded ? (
                <div className="flex items-center gap-4 p-3 border border-green-200 bg-green-50 rounded-lg">
                  {aadharUrl && (aadharUrl.toLowerCase().endsWith('.pdf') || aadharUrl.includes('.pdf')) ? (
                    <div className="w-16 h-16 bg-red-100 rounded-lg flex items-center justify-center">
                      <FileText size={32} className="text-red-600" />
                    </div>
                  ) : (
                    <img
                      src={aadharUrl}
                      alt="Aadhar"
                      className="w-16 h-16 object-cover rounded-lg border border-gray-200"
                      onError={(e) => {
                        console.error('❌ Image failed to load:', aadharUrl);
                        e.target.style.display = 'none';
                        const parent = e.target.parentElement;
                        if (parent) {
                          const fallback = document.createElement('div');
                          fallback.className = 'w-16 h-16 bg-purple-100 rounded-lg flex items-center justify-center';
                          fallback.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="%23999" stroke-width="2"><rect x="2" y="2" width="20" height="20" rx="2"/><line x1="8" y1="2" x2="8" y2="22"/></svg>';
                          parent.appendChild(fallback);
                        }
                      }}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-green-700">✓ Aadhar Uploaded</p>
                    {aadharFileInfo && (
                      <>
                        <p className="text-xs text-gray-500 truncate">{aadharFileInfo.name || 'Document'}</p>
                        <p className="text-xs text-gray-400">
                          {aadharFileInfo.size ? `${(aadharFileInfo.size / 1024 / 1024).toFixed(2)} MB` : ''}
                          {aadharFileInfo.uploadedAt ? ` • ${new Date(aadharFileInfo.uploadedAt).toLocaleDateString()}` : ''}
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {aadharUrl && (
                      <button
                        type="button"
                        onClick={handleViewAadhar}
                        className="p-2 text-purple-600 hover:bg-purple-100 rounded-lg transition"
                        title="View Document"
                      >
                        <Eye size={16} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleAadharDelete}
                      disabled={uploadingAadhar}
                      className="p-2 text-red-600 hover:bg-red-100 rounded-lg transition disabled:opacity-50"
                      title="Remove Document"
                    >
                      {uploadingAadhar ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                    </button>
                  </div>
                </div>
              ) : aadharUrl && !aadharUploaded ? (
                <div className="p-3 border border-purple-200 bg-purple-50 rounded-lg">
                  <div className="flex items-center gap-4">
                    <img
                      src={aadharUrl}
                      alt="Aadhar Preview"
                      className="w-16 h-16 object-cover rounded-lg border border-gray-200"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-700 truncate">{aadharFileInfo?.name || 'Uploading...'}</p>
                      <p className="text-xs text-gray-500">Uploading...</p>
                    </div>
                    <Loader2 size={20} className="animate-spin text-purple-600" />
                  </div>
                </div>
              ) : (
                <div>
                  <input
                    ref={aadharInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={handleAadharSelect}
                  />
                  <button
                    type="button"
                    onClick={() => aadharInputRef.current?.click()}
                    disabled={uploadingAadhar || !docTypesLoaded}
                    className="flex items-center gap-2 px-4 py-2 border-2 border-dashed border-purple-300 text-purple-700 rounded-lg hover:bg-purple-50 transition w-full justify-center disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {uploadingAadhar ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Uploading...
                      </>
                    ) : !docTypesLoaded ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Loading...
                      </>
                    ) : (
                      <>
                        <Upload size={16} />
                        Upload Aadhar (JPEG, PNG, WebP, PDF)
                      </>
                    )}
                  </button>
                  <p className="text-xs text-gray-400 mt-1">Max 5MB</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── SUCCESS MODAL ─── */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-2xl shadow-xl p-8 max-w-sm w-full mx-4 text-center animate-fade-in">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <CheckCircle size={40} className="text-green-600" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">🎉 Profile is Live!</h3>
            <p className="text-gray-600 mb-6">
              Your profile has been updated successfully. Your Aadhar document is verified and your profile is now complete and live!
            </p>
            <button
              type="button"
              onClick={() => {
                setShowSuccessModal(false);
                refreshUser({ force: true });
                fetchAadharDocument();
              }}
              className="px-6 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white font-semibold rounded-lg hover:shadow-lg transition"
            >
              Got it!
            </button>
          </div>
        </div>
      )}

      {/* ─── PHOTO SECTION ─── */}
      <div className="flex items-center gap-5 mb-8 pb-6 border-b border-gray-100">
        <div className="relative">
          {currentPhoto ? (
            <img
              src={currentPhoto}
              alt="Profile"
              className="w-20 h-20 rounded-full object-cover border-2 border-purple-200"
            />
          ) : (
            <div className="w-20 h-20 rounded-full bg-purple-100 flex items-center justify-center border-2 border-purple-200">
              <Camera size={24} className="text-purple-400" />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handlePhotoSelect}
          />
          {photoFile ? (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handlePhotoUpload}
                disabled={uploadingPhoto}
                className="flex items-center gap-1.5 px-4 py-2 bg-purple-600 text-white text-sm rounded-lg hover:bg-purple-700 disabled:opacity-50"
              >
                {uploadingPhoto ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                Save Photo
              </button>
              <button
                type="button"
                onClick={() => {
                  if (photoPreview) {
                    URL.revokeObjectURL(photoPreview);
                  }
                  setPhotoFile(null);
                  setPhotoPreview(null);
                }}
                className="px-3 py-2 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-4 py-2 text-sm text-purple-700 border border-purple-300 rounded-lg hover:bg-purple-50"
            >
              <Camera size={14} />
              {currentPhoto ? 'Change Photo' : 'Upload Photo'}
            </button>
          )}
          {user?.profile?.profile_photo && !photoFile && (
            <button
              type="button"
              onClick={handlePhotoDelete}
              disabled={deletingPhoto}
              className="flex items-center gap-1.5 px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
            >
              {deletingPhoto ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Remove Photo
            </button>
          )}
          <p className="text-xs text-gray-400">JPEG, PNG or WebP · max 5MB</p>
        </div>
      </div>

      {/* ─── PHONE & EMAIL VERIFICATION ─── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 pb-6 border-b border-gray-100">
        <div className={`flex items-center justify-between px-4 py-3 rounded-xl border ${user?.is_phone_verified ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
          <div className="flex items-center gap-3 min-w-0">
            {user?.is_phone_verified
              ? <ShieldCheck size={18} className="text-green-600 shrink-0" />
              : <ShieldAlert size={18} className="text-amber-500 shrink-0" />}
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500">Phone</p>
              <p className="text-sm font-semibold text-gray-800 truncate">{user?.phone}</p>
              <p className={`text-xs font-medium ${user?.is_phone_verified ? 'text-green-600' : 'text-amber-600'}`}>
                {user?.is_phone_verified ? 'Verified' : 'Not verified'}
              </p>
            </div>
          </div>
          <div className="flex gap-1.5 ml-2 shrink-0">
            {!user?.is_phone_verified && (
              <button
                type="button"
                onClick={() => setVerifyModal('phone')}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition"
              >
                <Send size={11} /> Verify
              </button>
            )}
            <button
              type="button"
              onClick={() => setChangeModal('phone')}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
            >
              Change
            </button>
          </div>
        </div>

        <div className={`flex items-center justify-between px-4 py-3 rounded-xl border ${user?.is_email_verified ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
          <div className="flex items-center gap-3 min-w-0">
            {user?.is_email_verified
              ? <ShieldCheck size={18} className="text-green-600 shrink-0" />
              : <ShieldAlert size={18} className="text-amber-500 shrink-0" />}
            <div className="min-w-0">
              <p className="text-xs font-medium text-gray-500">Email</p>
              <p className="text-sm font-semibold text-gray-800 truncate">{user?.email || '—'}</p>
              <p className={`text-xs font-medium ${user?.is_email_verified ? 'text-green-600' : 'text-amber-600'}`}>
                {user?.is_email_verified ? 'Verified' : 'Not verified'}
              </p>
            </div>
          </div>
          <div className="flex gap-1.5 ml-2 shrink-0">
            {!user?.is_email_verified && user?.email && (
              <button
                type="button"
                onClick={() => setVerifyModal('email')}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition"
              >
                <Send size={11} /> Verify
              </button>
            )}
            <button
              type="button"
              onClick={() => setChangeModal('email')}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition"
            >
              Change
            </button>
          </div>
        </div>
      </div>

      {/* ─── CHANGE MODAL ─── */}
      {changeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              Change {changeModal === 'phone' ? 'Phone Number' : 'Email Address'}
            </h3>

            {!changeOtpSent ? (
              <>
                <p className="text-sm text-gray-500 mb-3">
                  Enter your new {changeModal === 'phone' ? 'phone number' : 'email address'}. We'll send an OTP to verify it.
                </p>
                <input
                  type={changeModal === 'phone' ? 'tel' : 'email'}
                  value={changeNewValue}
                  onChange={(e) => setChangeNewValue(e.target.value)}
                  placeholder={changeModal === 'phone' ? 'New phone number' : 'New email address'}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 mb-3"
                />
                {changeError && <p className="text-xs text-red-600 mb-3">{changeError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSendChangeOtp}
                    disabled={changeSending || !changeNewValue.trim()}
                    className="flex-1 px-4 py-2.5 bg-purple-600 text-white text-sm font-semibold rounded-lg hover:bg-purple-700 disabled:opacity-50 transition"
                  >
                    {changeSending ? 'Sending...' : 'Send OTP'}
                  </button>
                  <button
                    type="button"
                    onClick={resetChangeModal}
                    className="px-4 py-2.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-500 mb-3">
                  Enter the OTP sent to <strong>{changeNewValue}</strong>
                </p>
                <input
                  type="text"
                  value={changeOtp}
                  onChange={(e) => setChangeOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  maxLength={6}
                  className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm text-center text-lg tracking-widest font-mono focus:ring-2 focus:ring-purple-500 mb-3"
                />
                {changeError && <p className="text-xs text-red-600 mb-3">{changeError}</p>}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleVerifyChangeOtp}
                    disabled={changeSending || changeOtp.length !== 6}
                    className="flex-1 px-4 py-2.5 bg-purple-600 text-white text-sm font-semibold rounded-lg hover:bg-purple-700 disabled:opacity-50 transition"
                  >
                    {changeSending ? 'Verifying...' : 'Verify & Update'}
                  </button>
                  <button
                    type="button"
                    onClick={resetChangeModal}
                    className="px-4 py-2.5 text-sm text-gray-600 border border-gray-300 rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ─── VERIFY MODAL ─── */}
      <VerifyOtpModal
        isOpen={verifyModal !== null}
        onClose={() => setVerifyModal(null)}
        type={verifyModal || 'phone'}
        value={verifyModal === 'phone' ? user?.phone : user?.email}
        onVerified={async () => {
          await refreshUser();
          setSuccess(`${verifyModal === 'phone' ? 'Phone' : 'Email'} verified successfully.`);
        }}
      />

      {/* ─── PROFILE FORM ─── */}
      <form onSubmit={handleSave} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Full Name <span className="text-red-500">*</span></label>
            <input
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Your full name"
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 focus:border-purple-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Birth Year <span className="text-red-500">*</span></label>
            <select
              name="birth_year"
              value={form.birth_year}
              onChange={handleChange}
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 bg-white"
            >
              <option value="">Select year</option>
              {BIRTH_YEARS.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">City <span className="text-red-500">*</span></label>
            <input
              name="city"
              value={form.city}
              onChange={handleChange}
              placeholder="Your city"
              className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Pincode <span className="text-red-500">*</span></label>
            <input
              name="pincode"
              value={form.pincode}
              onChange={(e) => { 
                setForm((f) => ({ ...f, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })); 
                setFieldErrors((fe) => ({ ...fe, pincode: '' })); 
              }}
              placeholder="6-digit pincode"
              maxLength={6}
              className={`w-full px-3 py-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-purple-500 ${fieldErrors.pincode ? 'border-red-500' : 'border-gray-300'}`}
            />
            {fieldErrors.pincode && <p className="text-xs text-red-600 mt-1">{fieldErrors.pincode}</p>}
          </div>

          {user?.role === 'kopartner' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                UPI ID <span className="text-gray-400 font-normal">(Optional)</span>
              </label>
              <input
                name="upi_id"
                value={form.upi_id}
                onChange={handleChange}
                placeholder="username@bank"
                className={`w-full px-3 py-2.5 border rounded-lg text-sm focus:ring-2 focus:ring-purple-500 ${fieldErrors.upi_id ? 'border-red-500' : 'border-gray-300'}`}
              />
              {fieldErrors.upi_id ? (
                <p className="text-xs text-red-600 mt-1">{fieldErrors.upi_id}</p>
              ) : (
                <p className="text-xs text-gray-400 mt-1">Used for payouts (e.g., name@okaxis)</p>
              )}
            </div>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Bio <span className="text-red-500">*</span></label>
          <textarea
            name="bio"
            value={form.bio}
            onChange={handleChange}
            rows={3}
            placeholder="Tell others a bit about yourself..."
            className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 resize-none"
          />
        </div>

        {/* Hobbies */}
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Hobbies <span className="text-gray-400 font-normal">({form.hobbies.length}/20)</span>
          </label>
          <div className="flex gap-2 mb-2">
            <input
              value={hobbyInput}
              onChange={(e) => setHobbyInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addHobby())}
              placeholder="Add a hobby and press Enter"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
            />
            <button
              type="button"
              onClick={addHobby}
              className="px-3 py-2 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200"
            >
              <Plus size={16} />
            </button>
          </div>
          {form.hobbies.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {form.hobbies.map((h) => (
                <span
                  key={h}
                  className="flex items-center gap-1 px-3 py-1 bg-purple-50 text-purple-700 text-sm rounded-full border border-purple-200"
                >
                  {h}
                  <button type="button" onClick={() => removeHobby(h)} className="hover:text-red-500">
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Services */}
        {user?.role === 'kopartner' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Services You Offer <span className="text-red-500">*</span>
              <span className="text-gray-400 font-normal ml-1">({selectedServices.length} selected)</span>
            </label>
            {serviceCatalog.length === 0 ? (
              <div className="text-center py-4 text-gray-500">
                <Loader2 size={20} className="animate-spin mx-auto mb-2" />
                <p className="text-sm">Loading services...</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {serviceCatalog.map((svc) => {
                  const isSelected = selectedServices.includes(svc.key);
                  return (
                    <button
                      key={svc.key}
                      type="button"
                      onClick={() => toggleService(svc.key)}
                      className={`text-left p-3 rounded-lg border-2 text-sm transition ${
                        isSelected ? 'border-purple-600 bg-purple-50' : 'border-gray-200 hover:border-purple-300'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium">{svc.name}</p>
                          <p className="text-xs text-purple-600">{getServiceDisplayPrice(svc)}</p>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 bg-purple-600 rounded-full flex items-center justify-center">
                            <CheckCircle size={12} className="text-white" />
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {selectedServices.length === 0 && serviceCatalog.length > 0 && (
              <p className="text-xs text-red-500 mt-1">Select at least one service to appear in search</p>
            )}
          </div>
        )}

        {/* Availability */}
        {user?.role === 'kopartner' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Availability</label>
            <div className="space-y-2">
              {availability.map((slot, idx) => (
                <div key={slot.day} className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`w-24 text-xs font-medium py-1.5 rounded-lg border transition-colors ${slot.enabled
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-500 border-gray-300 hover:border-purple-400'}`}
                  >
                    {slot.day.slice(0, 3)}
                  </button>
                  {slot.enabled && (
                    <div className="flex items-center gap-2 text-sm text-gray-600">
                      <input
                        type="time"
                        value={slot.start}
                        onChange={(e) => updateTime(idx, 'start', e.target.value)}
                        className="border border-gray-300 rounded px-2 py-1 text-xs focus:ring-1 focus:ring-purple-500"
                      />
                      <span>to</span>
                      <input
                        type="time"
                        value={slot.end}
                        onChange={(e) => updateTime(idx, 'end', e.target.value)}
                        className="border border-gray-300 rounded px-2 py-1 text-xs focus:ring-1 focus:ring-purple-500"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-purple-600 to-pink-600 text-white text-sm font-semibold rounded-lg hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      <style>{`
        @keyframes scale-in {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(10px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        .animate-scale-in {
          animation: scale-in 0.2s ease-out;
        }
        .animate-fade-in {
          animation: scale-in 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};

export default ProfileTab;