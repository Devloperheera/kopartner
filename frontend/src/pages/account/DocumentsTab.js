import React, { useState, useEffect, useRef } from 'react';
import { authAxios } from '../../context/AuthContext';
import {
  FileText, Upload, Trash2, CheckCircle, Clock, XCircle,
  Loader2, RefreshCw, ChevronDown, ChevronUp, Download, Eye,
} from 'lucide-react';

const API = '/api/v1';

const STATUS_CONFIG = {
  pending:  { label: 'Pending Review', color: 'text-yellow-700 bg-yellow-50 border-yellow-200', icon: Clock },
  verified: { label: 'Verified',       color: 'text-green-700 bg-green-50 border-green-200',   icon: CheckCircle },
  rejected: { label: 'Rejected',       color: 'text-red-700 bg-red-50 border-red-200',         icon: XCircle },
};

const DocumentsTab = () => {
  const [documents, setDocuments] = useState([]);
  const [docTypes, setDocTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [uploadProgress, setUploadProgress] = useState({});

  // Upload state per doc type
  const [uploading, setUploading] = useState({});
  const [deleting, setDeleting] = useState({});
  const [expanded, setExpanded] = useState({});
  const fileRefs = useRef({});

  const fetchDocuments = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authAxios.get(`${API}/user/me/documents`);
      setDocuments(res.data.data?.documents || []);
      setDocTypes(res.data.data?.document_types || []);
    } catch (err) {
      setError('Failed to load documents.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchDocuments(); }, []);

  const getDocForType = (key) => documents.find((d) => d.doc_type_key === key);

  const handleUpload = async (docTypeKey, file, existingDocId = null) => {
    setUploading((u) => ({ ...u, [docTypeKey]: true }));
    setUploadProgress((p) => ({ ...p, [docTypeKey]: 0 }));
    setError('');
    setSuccess('');
    
    try {
      const fd = new FormData();
      fd.append('doc_type_key', docTypeKey);
      fd.append('document', file);

      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          const percentCompleted = Math.round(
            (progressEvent.loaded * 100) / progressEvent.total
          );
          setUploadProgress((p) => ({ ...p, [docTypeKey]: percentCompleted }));
        }
      };

      if (existingDocId) {
        await authAxios.put(`${API}/user/me/documents/${existingDocId}`, fd, config);
        setSuccess('Document updated. Pending review.');
      } else {
        await authAxios.post(`${API}/user/me/documents`, fd, config);
        setSuccess('Document uploaded. Pending review.');
      }
      await fetchDocuments();
    } catch (err) {
      setError(err.response?.data?.message || 'Upload failed.');
    } finally {
      setUploading((u) => ({ ...u, [docTypeKey]: false }));
      setUploadProgress((p) => ({ ...p, [docTypeKey]: 0 }));
    }
  };

  const handleDelete = async (doc) => {
    if (!window.confirm(`Delete this ${doc.doc_type_key} document?`)) return;
    setDeleting((d) => ({ ...d, [doc.id]: true }));
    setError('');
    try {
      await authAxios.delete(`${API}/user/me/documents/${doc.id}`);
      setSuccess('Document deleted.');
      await fetchDocuments();
    } catch (err) {
      setError(err.response?.data?.message || 'Delete failed.');
    } finally {
      setDeleting((d) => ({ ...d, [doc.id]: false }));
    }
  };

  // View document with better handling for S3
  const handleViewDocument = async (docId) => {
    try {
      const res = await authAxios.get(`${API}/user/me/documents/${docId}`);
      const url = res.data.data?.file_url;
      
      if (url) {
        // Check if it's a signed URL or public URL
        if (url.includes('AWSAccessKeyId') || url.includes('X-Amz-Signature')) {
          // It's a signed URL - open in new tab
          window.open(url, '_blank');
        } else {
          // For public URLs or if signed URL is already in the response
          window.open(url, '_blank');
        }
      } else {
        setError('Document URL not available.');
      }
    } catch (err) {
      setError('Failed to load document.');
    }
  };

  // Download document
  const handleDownloadDocument = async (docId) => {
    try {
      const res = await authAxios.get(`${API}/user/me/documents/${docId}`);
      const url = res.data.data?.file_url;
      
      if (url) {
        // Open in new tab for download
        window.open(url, '_blank');
      } else {
        setError('Download URL not available.');
      }
    } catch (err) {
      setError('Failed to download document.');
    }
  };

  // Format file size
  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-8 flex items-center justify-center">
        <Loader2 size={24} className="animate-spin text-purple-600" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-purple-100 p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold text-gray-900">Documents</h2>
        <button
          onClick={fetchDocuments}
          className="text-gray-400 hover:text-purple-600 transition"
          title="Refresh"
        >
          <RefreshCw size={16} />
        </button>
      </div>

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

      <div className="space-y-4">
        {docTypes.map((dt) => {
          const doc = getDocForType(dt.key);
          const statusCfg = doc ? STATUS_CONFIG[doc.status] : null;
          const StatusIcon = statusCfg?.icon;
          const isExpanded = expanded[dt.key];
          const isUploading = uploading[dt.key];
          const progress = uploadProgress[dt.key] || 0;
          const isDeleting = doc ? deleting[doc.id] : false;
          const canReplace = doc && (doc.status === 'pending' || doc.status === 'rejected');
          const canDelete = doc;

          return (
            <div key={dt.key} className="border border-gray-200 rounded-xl overflow-hidden">
              {/* Header row */}
              <button
                type="button"
                onClick={() => setExpanded((e) => ({ ...e, [dt.key]: !e[dt.key] }))}
                className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-gray-50 transition"
              >
                <div className="flex items-center gap-3">
                  <FileText size={18} className="text-purple-500 shrink-0" />
                  <div className="text-left">
                    <p className="text-sm font-medium text-gray-900">
                      {dt.label}
                      {dt.is_required && <span className="text-red-500 ml-1">*</span>}
                    </p>
                    {doc && statusCfg && (
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border mt-0.5 ${statusCfg.color}`}>
                        <StatusIcon size={10} />
                        {statusCfg.label}
                      </span>
                    )}
                    {!doc && (
                      <span className="text-xs text-gray-400">Not uploaded</span>
                    )}
                  </div>
                </div>
                {isExpanded ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
              </button>

              {/* Expanded content */}
              {isExpanded && (
                <div className="px-4 pb-4 pt-1 border-t border-gray-100 bg-gray-50">
                  {/* Rejection reason */}
                  {doc?.status === 'rejected' && doc.rejection_reason && (
                    <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2 rounded-lg mb-3">
                      <strong>Rejection reason:</strong> {doc.rejection_reason}
                    </div>
                  )}

                  {/* File info if uploaded */}
                  {doc && (
                    <div className="mb-3 text-xs text-gray-600 space-y-1">
                      <div><strong>File:</strong> {doc.file_name}</div>
                      <div><strong>Size:</strong> {formatFileSize(doc.file_size)}</div>
                      <div><strong>Uploaded:</strong> {new Date(doc.created_at).toLocaleString()}</div>
                    </div>
                  )}

                  <p className="text-xs text-gray-500 mb-3">
                    Accepted: {(Array.isArray(dt.allowed_file_types) ? dt.allowed_file_types : JSON.parse(dt.allowed_file_types || '[]')).map((t) => t.split('/')[1].toUpperCase()).join(', ')} · Max {dt.max_size_mb}MB
                  </p>

                  <div className="flex flex-wrap gap-2">
                    {/* Upload / Re-upload */}
                    {(!doc || canReplace) && (
                      <>
                        <input
                          ref={(el) => (fileRefs.current[dt.key] = el)}
                          type="file"
                          accept={(Array.isArray(dt.allowed_file_types) ? dt.allowed_file_types : JSON.parse(dt.allowed_file_types || '[]')).join(',')}
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              // Validate file size
                              if (file.size > dt.max_size_mb * 1024 * 1024) {
                                setError(`File size exceeds ${dt.max_size_mb}MB limit.`);
                                e.target.value = '';
                                return;
                              }
                              handleUpload(dt.key, file, doc?.id || null);
                            }
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => fileRefs.current[dt.key]?.click()}
                          disabled={isUploading}
                          className="flex items-center gap-1.5 px-4 py-2 text-sm bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 transition relative"
                        >
                          {isUploading ? (
                            <>
                              <Loader2 size={14} className="animate-spin" />
                              <span>{progress}%</span>
                            </>
                          ) : (
                            <>
                              <Upload size={14} />
                              {doc ? 'Re-upload' : 'Upload'}
                            </>
                          )}
                        </button>
                        {isUploading && progress > 0 && progress < 100 && (
                          <div className="w-full mt-2 bg-gray-200 rounded-full h-1.5">
                            <div 
                              className="bg-purple-600 h-1.5 rounded-full transition-all duration-300"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        )}
                      </>
                    )}

                    {/* Delete */}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(doc)}
                        disabled={isDeleting}
                        className="flex items-center gap-1.5 px-4 py-2 text-sm text-red-600 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50 transition"
                      >
                        {isDeleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                        Delete
                      </button>
                    )}

                    {/* View and Download buttons for all documents */}
                    {doc && (
                      <>
                        <button
                          onClick={() => handleViewDocument(doc.id)}
                          className="flex items-center gap-1.5 px-4 py-2 text-sm text-purple-600 border border-purple-200 rounded-lg hover:bg-purple-50 transition"
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          onClick={() => handleDownloadDocument(doc.id)}
                          className="flex items-center gap-1.5 px-4 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition"
                        >
                          <Download size={14} /> Download
                        </button>
                      </>
                    )}

                    {/* Verified badge */}
                    {doc?.status === 'verified' && (
                      <div className="flex items-center gap-3 ml-2">
                        <p className="text-xs text-green-600 flex items-center gap-1">
                          <CheckCircle size={13} />
                          Verified on {new Date(doc.verified_at).toLocaleDateString()}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {docTypes.length === 0 && (
        <p className="text-sm text-gray-500 text-center py-8">No document types configured.</p>
      )}
    </div>
  );
};

export default DocumentsTab;