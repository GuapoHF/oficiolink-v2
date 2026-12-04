import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Bell, CheckCheck, Info, ShieldAlert } from 'lucide-react';
import { AppNotification } from '../types/oficiolink';

const SEVERE = new Set(['review_deletion_notice', 'account_suspended', 'admin_review_case']);

export const NotificationsBell: React.FC<{ notifications: AppNotification[]; onMarkRead: () => void }> = ({ notifications, onMarkRead }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const unread = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        aria-label={unread ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'}
        aria-expanded={open}
        className="relative p-2.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-700"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#FF2E3A] text-white text-[11px] font-bold flex items-center justify-center">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] bg-white rounded-xl border border-slate-200 shadow-lg z-50">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <p className="font-semibold text-slate-900">Notificaciones</p>
            {unread > 0 && (
              <button onClick={onMarkRead} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E0212D] hover:underline">
                <CheckCheck className="w-3.5 h-3.5" /> Marcar como leídas
              </button>
            )}
          </div>
          <ul className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-slate-500">No tienes notificaciones.</li>}
            {notifications.map((n) => {
              const severe = SEVERE.has(n.kind);
              const warn = n.kind === 'review_warning';
              return (
                <li key={n.id} className={`px-4 py-3 flex gap-3 ${n.read ? '' : 'bg-red-50/40'}`}>
                  <span className={`mt-0.5 shrink-0 ${severe ? 'text-[#E0212D]' : warn ? 'text-amber-600' : 'text-sky-700'}`}>
                    {severe ? <ShieldAlert className="w-5 h-5" /> : warn ? <AlertTriangle className="w-5 h-5" /> : <Info className="w-5 h-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                    <p className="text-sm text-slate-600 mt-0.5">{n.body}</p>
                    <p className="text-xs text-slate-400 mt-1">{new Date(n.createdAt).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};
