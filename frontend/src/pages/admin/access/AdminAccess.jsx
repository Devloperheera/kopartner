import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';
import { adminAxios, API, ADMIN_ACCESS_DENIED_EVENT } from '../../../utils/adminAxios';

const AdminAccessContext = createContext({ me: null, can: () => false, reload: () => {} });

/** `can('users.edit')`, or several keys to ask for any one of them */
export const useAdminAccess = () => useContext(AdminAccessContext);

/** Shows its children only when the admin has the permission. The server checks it again. */
export const Can = ({ perm, children }) => {
  const { can } = useAdminAccess();
  return can(...[].concat(perm)) ? children : null;
};

export const AdminAccessProvider = ({ children }) => {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [denied, setDenied] = useState('');

  const reload = useCallback(async () => {
    try {
      const res = await adminAxios.get(`${API}/admin/me`, { timeout: 30000 });
      setMe(res.data.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Admin panel load nahi ho paya. Internet check karke dubara try karein.');
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // The role was probably changed while this page was open, so read it again
  useEffect(() => {
    let timer;
    const onDenied = (e) => {
      setDenied(e.detail || 'Aapke paas iski permission nahi hai.');
      clearTimeout(timer);
      timer = setTimeout(() => setDenied(''), 4000);
      reload();
    };
    window.addEventListener(ADMIN_ACCESS_DENIED_EVENT, onDenied);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(ADMIN_ACCESS_DENIED_EVENT, onDenied);
    };
  }, [reload]);

  const value = useMemo(() => {
    const held = new Set(me?.permissions || []);
    return { me, reload, can: (...keys) => keys.some((k) => held.has(k)) };
  }, [me, reload]);

  if (!me) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-center p-6">
        {error ? (
          <>
            <AlertCircle className="h-12 w-12 text-rose-500" />
            <p className="text-gray-600">{error}</p>
            <button type="button" onClick={reload} className="px-4 py-2 bg-purple-600 text-white rounded-xl text-sm hover:bg-purple-700">
              Dubara try karein
            </button>
          </>
        ) : (
          <Loader2 className="h-12 w-12 animate-spin text-purple-600" />
        )}
      </div>
    );
  }

  return (
    <AdminAccessContext.Provider value={value}>
      {children}
      {denied && (
        <div role="alert" className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-xl">
          <AlertCircle className="h-4 w-4 shrink-0" /> {denied}
        </div>
      )}
    </AdminAccessContext.Provider>
  );
};
