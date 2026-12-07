/**
 * Каркас адміністративної панелі: темна шапка «Admin» сигналізує про службовий розділ,
 * ліворуч – меню розділів.
 * @module components/layout/AdminLayout
 */
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { NotificationBell } from '../NotificationBell.jsx';

const SECTIONS = [
  { title: 'Модерація', links: [{ to: '/admin/moderation', label: 'Заявки' }] },
  { title: 'Користувачі', links: [{ to: '/admin/users', label: 'Облікові записи' }] },
  {
    title: 'Аналітика',
    links: [
      { to: '/admin/stats', label: 'Статистика' },
      { to: '/admin/audit', label: 'Журнал дій' },
    ],
  },
  { title: 'Налаштування', links: [{ to: '/admin/settings', label: 'Довідники й архів' }] },
];

export function AdminLayout() {
  const { user } = useAuth();
  const linkClass = ({ isActive }) =>
    `block rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-slate-900 font-medium text-white' : 'text-slate-600 hover:bg-slate-100'}`;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white font-mono text-sm text-slate-900">
              {'{ }'}
            </span>
            LibRegistry
          </Link>
          <span className="rounded bg-amber-400 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-slate-900">
            Admin
          </span>
          <div className="ml-auto flex items-center gap-3 text-sm">
            <span className="hidden text-slate-300 sm:inline">{user?.displayName}</span>
            <div className="rounded-full bg-white">
              <NotificationBell />
            </div>
            <Link
              to="/catalog"
              className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              До сайту →
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 md:flex-row">
        <nav className="shrink-0 md:w-56" aria-label="Розділи адмін-панелі">
          {SECTIONS.map((section) => (
            <div key={section.title} className="mb-4">
              <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
                {section.title}
              </p>
              {section.links.map((link) => (
                <NavLink key={link.to} to={link.to} className={linkClass}>
                  {link.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
