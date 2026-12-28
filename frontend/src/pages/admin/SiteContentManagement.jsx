import React, { useCallback, useEffect, useState } from 'react';
import {
  FileText, Save, Loader2, RefreshCw, CheckCircle, AlertCircle, Eye, Code,
} from 'lucide-react';
import { adminAxios, API } from '../../utils/adminAxios';
import { Can } from './access/AdminAccess';
import { clearSiteContentCache } from '../../hooks/useSiteContent';

const PAGE_LABELS = {
  about: 'About Us',
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  refund: 'Refund Policy',
  'code-of-conduct': 'Code of Conduct',
  faq: 'FAQ',
  contact: 'Contact Us',
  help: 'Help Center',
};

const SiteContentManagement = () => {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedSlug, setSelectedSlug] = useState('about');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [jsonMode, setJsonMode] = useState(false);

  const fetchPages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminAxios.get(`${API}/admin/site-content`);
      const list = res.data?.data?.pages || [];
      setPages(list);
      if (!list.find((p) => p.slug === selectedSlug) && list.length) {
        setSelectedSlug(list[0].slug);
      }
    } catch (err) {
      setMessage(`❌ Load fail: ${err.response?.data?.message || err.message}`);
    } finally {
      setLoading(false);
    }
  }, [selectedSlug]);

  const loadPage = useCallback(async (slug) => {
    try {
      const res = await adminAxios.get(`${API}/admin/site-content/${slug}`);
      const page = res.data?.data;
      setForm({
        title: page.title || '',
        subtitle: page.subtitle || '',
        meta_line: page.meta_line || '',
        is_published: page.is_published !== false,
        content_html: page.content_html || '',
        content_json: page.content_json ? JSON.stringify(page.content_json, null, 2) : '',
        page_type: page.page_type,
      });
      setJsonMode(page.page_type !== 'html');
    } catch (err) {
      setMessage(`❌ Page load fail: ${err.response?.data?.message || err.message}`);
    }
  }, []);

  useEffect(() => {
    fetchPages();
  }, [fetchPages]);

  useEffect(() => {
    if (selectedSlug) loadPage(selectedSlug);
  }, [selectedSlug, loadPage]);

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    setMessage('');
    try {
      const payload = {
        title: form.title,
        subtitle: form.subtitle,
        meta_line: form.meta_line,
        is_published: form.is_published,
      };

      if (form.page_type === 'html') {
        payload.content_html = form.content_html;
      } else {
        payload.content_json = JSON.parse(form.content_json || '{}');
      }

      await adminAxios.put(`${API}/admin/site-content/${selectedSlug}`, payload);
      clearSiteContentCache(selectedSlug);
      setMessage('✅ Content save ho gaya — website par update dikhega');
      await fetchPages();
      setTimeout(() => setMessage(''), 4000);
    } catch (err) {
      const msg = err.response?.data?.message || err.message;
      setMessage(`❌ Save fail: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  const selectedPage = pages.find((p) => p.slug === selectedSlug);

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-indigo-700 via-purple-700 to-pink-600 text-white p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="h-6 w-6" />
              Site Content Management
            </h1>
            <p className="text-white/80 text-sm mt-1">
              About, Policies, FAQ, Contact, Help — sab yahan se edit karein
            </p>
          </div>
          <button
            type="button"
            onClick={fetchPages}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-xl border border-purple-200 bg-purple-50 text-purple-900 px-4 py-3 text-sm">
          {message}
        </div>
      )}

      <div className="grid lg:grid-cols-[260px_1fr] gap-6">
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 font-semibold text-gray-800">Pages</div>
          {loading ? (
            <div className="p-6 flex justify-center"><Loader2 className="animate-spin text-purple-600" /></div>
          ) : (
            <div className="divide-y divide-gray-100">
              {pages.map((page) => (
                <button
                  key={page.slug}
                  type="button"
                  onClick={() => setSelectedSlug(page.slug)}
                  className={`w-full text-left px-4 py-3 text-sm transition ${
                    selectedSlug === page.slug ? 'bg-purple-50 text-purple-800 font-semibold' : 'hover:bg-gray-50 text-gray-700'
                  }`}
                >
                  {PAGE_LABELS[page.slug] || page.title}
                  <span className="block text-[11px] text-gray-400 mt-0.5 uppercase">{page.page_type}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {form && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 md:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-gray-900">
                Edit: {PAGE_LABELS[selectedSlug] || selectedPage?.title}
              </h2>
              <a
                href={`/${selectedSlug === 'code-of-conduct' ? 'code-of-conduct' : selectedSlug === 'help' ? 'help' : selectedSlug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-sm text-purple-600 hover:text-purple-800"
              >
                <Eye className="h-4 w-4" />
                Live page dekho
              </a>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Title</label>
                <input
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Meta line (optional)</label>
                <input
                  value={form.meta_line}
                  onChange={(e) => setForm({ ...form, meta_line: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Last Updated: March 2026"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Subtitle</label>
              <input
                value={form.subtitle}
                onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.is_published}
                onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
              />
              Published (website par dikhe)
            </label>

            {form.page_type === 'html' ? (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium">HTML Content</label>
                  <span className="text-xs text-gray-500">Tailwind classes use kar sakte hain</span>
                </div>
                <textarea
                  value={form.content_html}
                  onChange={(e) => setForm({ ...form, content_html: e.target.value })}
                  rows={22}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-xs leading-5"
                />
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Code className="h-4 w-4 text-purple-600" />
                  <label className="text-sm font-medium">JSON Content ({form.page_type})</label>
                </div>
                <textarea
                  value={form.content_json}
                  onChange={(e) => setForm({ ...form, content_json: e.target.value })}
                  rows={22}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg font-mono text-xs leading-5"
                />
                <p className="text-xs text-gray-500 mt-2">
                  FAQ: sections array | Contact: cards + form | Help: categories + popular_topics
                </p>
              </div>
            )}

            <Can perm="site_content.edit">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save Content
              </button>
            </Can>
          </div>
        )}
      </div>
    </div>
  );
};

export default SiteContentManagement;
