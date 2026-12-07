/**
 * Дзвіночок сповіщень у шапці: лічильник непрочитаних (оновлюється кожні 30 с)
 * та випадаючий список останніх подій.
 * @module components/NotificationBell
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/index.js';
import { formatDateTime } from '../utils/format.js';

const POLL_INTERVAL_MS = 30_000;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const containerRef = useRef(null);

  const refreshCount = useCallback(() => {
    api.notifications
      .unreadCount()
      .then((result) => setUnread(result.unread))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshCount();
    const timer = setInterval(refreshCount, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [refreshCount]);

  // Закриття списку кліком поза ним
  useEffect(() => {
    if (!open) return undefined;
    const handleClick = (event) => {
      if (!containerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      const result = await api.notifications.list();
      setItems(result.items);
      setUnread(result.unread);
    }
  };

  const markAll = async () => {
    await api.notifications.markAllRead();
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnread(0);
  };

  const markOne = async (item) => {
    if (item.isRead) return;
    await api.notifications.markRead(item.id);
    setItems((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n)));
    setUnread((count) => Math.max(0, count - 1));
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
        aria-label={`Сповіщення${unread ? `: ${unread} непрочитаних` : ''}`}
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="card absolute right-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2">
            <span className="text-sm font-semibold text-slate-800">Сповіщення</span>
            <button
              type="button"
              className="text-xs text-brand-600 hover:underline disabled:opacity-40"
              onClick={markAll}
              disabled={!unread}
            >
              Позначити всі як прочитані
            </button>
          </div>
          <ul className="max-h-96 overflow-y-auto">
            {items.map((item) => (
              <li
                key={item.id}
                className={`border-b border-slate-100 px-4 py-3 text-sm ${item.isRead ? 'bg-slate-50 text-slate-500' : 'bg-white'}`}
              >
                <button type="button" className="w-full text-left" onClick={() => markOne(item)}>
                  <p className="font-medium text-slate-800">{item.title}</p>
                  <p className="mt-0.5">{item.message}</p>
                  <p className="mt-1 text-xs text-slate-400">{formatDateTime(item.createdAt)}</p>
                </button>
                {item.libraryId && (
                  <Link
                    to={`/libraries/${item.libraryId}`}
                    className="link text-xs"
                    onClick={() => setOpen(false)}
                  >
                    Перейти до бібліотеки
                  </Link>
                )}
              </li>
            ))}
            {!items.length && (
              <li className="px-4 py-6 text-center text-sm text-slate-500">Сповіщень немає</li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
