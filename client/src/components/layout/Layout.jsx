/**
 * Каркас публічної частини: шапка з пошуком і меню, вміст сторінки, підвал,
 * плаваюча панель «кошика порівняння».
 * @module components/layout/Layout
 */
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useCompare } from '../../context/CompareContext.jsx';
import { initials } from '../../utils/format.js';
import { NotificationBell } from '../NotificationBell.jsx';

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 text-base font-semibold text-slate-900">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 font-mono text-sm text-white">
        {'{ }'}
      </span>
      <span className="hidden sm:inline">LibRegistry</span>
    </Link>
  );
}

function SearchBox() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = useLocation();
  const [value, setValue] = useState('');

  useEffect(() => {
    setValue(location.pathname === '/catalog' ? (params.get('q') ?? '') : '');
  }, [location.pathname, params]);

  const submit = (event) => {
    event.preventDefault();
    const query = value.trim();
    navigate(query ? `/catalog?q=${encodeURIComponent(query)}` : '/catalog');
  };

  return (
    <form onSubmit={submit} role="search" className="min-w-0 flex-1 md:max-w-md">
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Пошук бібліотек…"
        aria-label="Пошук бібліотек"
        className="input rounded-full bg-slate-50"
      />
    </form>
  );
}

function UserMenu() {
  const { user, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/');
  };

  const items = [
    { to: '/profile', label: 'Профіль' },
    { to: '/my/libraries', label: 'Мої бібліотеки' },
    { to: '/my/reviews', label: 'Мої відгуки' },
    { to: '/saved', label: 'Збережені' },
    ...(isAdmin ? [{ to: '/admin/moderation', label: 'Адмін-панель' }] : []),
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label="Меню користувача"
        className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700 hover:bg-brand-200"
      >
        {initials(user.displayName)}
      </button>
      {open && (
        <div className="card absolute right-0 z-30 mt-2 w-56 py-1">
          <div className="border-b border-slate-100 px-4 py-2">
            <p className="truncate text-sm font-medium text-slate-900">{user.displayName}</p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
          </div>
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="block px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              {item.label}
            </Link>
          ))}
          <button
            type="button"
            onClick={handleLogout}
            className="block w-full border-t border-slate-100 px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
          >
            Вийти
          </button>
        </div>
      )}
    </div>
  );
}

function Header() {
  const { isAuthenticated } = useAuth();
  const compare = useCompare();
  const navClass = ({ isActive }) =>
    `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'}`;

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3">
        <Logo />
        <SearchBox />
        <nav className="hidden items-center gap-1 md:flex" aria-label="Основна навігація">
          <NavLink to="/catalog" className={navClass}>
            Каталог
          </NavLink>
          <NavLink to="/compare" className={navClass}>
            Порівняння{compare.items.length > 0 && ` (${compare.items.length})`}
          </NavLink>
          {isAuthenticated && (
            <NavLink to="/libraries/new" className={navClass}>
              Додати
            </NavLink>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {isAuthenticated ? (
            <>
              <NotificationBell />
              <UserMenu />
            </>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost btn-sm">
                Увійти
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Реєстрація
              </Link>
            </>
          )}
        </div>
      </div>
      {/* На вузьких екранах основна навігація переноситься в окремий рядок */}
      <nav
        className="flex gap-1 overflow-x-auto border-t border-slate-100 px-4 py-1 md:hidden"
        aria-label="Мобільна навігація"
      >
        <NavLink to="/catalog" className={navClass}>
          Каталог
        </NavLink>
        <NavLink to="/compare" className={navClass}>
          Порівняння{compare.items.length > 0 && ` (${compare.items.length})`}
        </NavLink>
        {isAuthenticated && (
          <NavLink to="/libraries/new" className={navClass}>
            Додати
          </NavLink>
        )}
      </nav>
    </header>
  );
}

function CompareBar() {
  const compare = useCompare();
  const location = useLocation();
  if (!compare.items.length || location.pathname === '/compare') return null;
  return (
    <div className="fixed bottom-4 left-1/2 z-30 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm text-white shadow-xl">
      <span className="min-w-0 truncate">
        До порівняння: <strong>{compare.items.map((item) => item.name).join(', ')}</strong>
      </span>
      <span className="flex gap-2">
        <button
          type="button"
          className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-700"
          onClick={compare.clear}
        >
          Скинути
        </button>
        <Link to="/compare" className="btn btn-primary btn-sm" aria-disabled={compare.items.length < 2}>
          Порівняти ({compare.items.length})
        </Link>
      </span>
    </div>
  );
}

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500">
          <span>© 2026 Інтернет-реєстр програмних бібліотек · КПІ ім. Ігоря Сікорського</span>
          <span className="flex gap-4">
            <Link to="/catalog" className="hover:text-slate-800">
              Каталог
            </Link>
            <a href="/api/docs" className="hover:text-slate-800">
              API
            </a>
          </span>
        </div>
      </footer>
      <CompareBar />
    </div>
  );
}
