/**
 * Сторінка привітання (FR-1): опис можливостей системи, пошук і посилання
 * на реєстрацію/вхід, добірка бібліотек з найвищим рейтингом.
 * @module pages/HomePage
 */
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/index.js';
import { LibraryCard } from '../components/LibraryCard.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useAsync } from '../hooks/useAsync.js';

const FEATURES = [
  {
    title: 'Пошук і фільтри',
    text: 'Повнотекстовий пошук за назвою та описом, фільтрація за мовою, ліцензією, рейтингом і тегами.',
  },
  {
    title: 'Порівняння',
    text: 'Паралельне порівняння до трьох бібліотек з різних екосистем у зведеній таблиці.',
  },
  {
    title: 'Оцінки й відгуки',
    text: 'Рейтинг за п’ятибальною шкалою та відгуки розробників, які вже використовували бібліотеку.',
  },
  {
    title: 'Модерація',
    text: 'Кожен запис і кожна зміна перевіряються адміністратором, а репозиторії – через GitHub API.',
  },
];

export default function HomePage() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const { data: top } = useAsync(() => api.libraries.search({ sort: 'rating', limit: 6 }), []);
  const { data: facets } = useAsync(() => api.libraries.facets(), []);

  const submit = (event) => {
    event.preventDefault();
    navigate(query.trim() ? `/catalog?q=${encodeURIComponent(query.trim())}` : '/catalog');
  };

  const ecosystemsCount = facets ? Object.keys(facets.ecosystems).length : 0;

  return (
    <div className="flex flex-col gap-12">
      <section className="rounded-2xl bg-gradient-to-br from-brand-700 to-brand-900 px-6 py-12 text-white sm:px-12">
        <p className="text-sm font-medium uppercase tracking-widest text-brand-200">Інтернет-реєстр</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">
          Програмні бібліотеки всіх екосистем в одному каталозі
        </h1>
        <p className="mt-4 max-w-2xl text-brand-100">
          Знаходьте, порівнюйте та оцінюйте бібліотеки для JavaScript, Python, PHP, Java, Rust, Go та інших
          мов. Додавайте власні записи – після модерації вони стануть доступними всім розробникам.
        </p>
        <form onSubmit={submit} className="mt-6 flex max-w-xl flex-col gap-2 sm:flex-row" role="search">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Наприклад: http клієнт"
            aria-label="Пошук бібліотек"
            className="input flex-1 border-0 py-3 text-slate-900"
          />
          <button type="submit" className="btn bg-white px-6 text-brand-700 hover:bg-brand-50">
            Шукати
          </button>
        </form>
        <div className="mt-6 flex flex-wrap items-center gap-3 text-sm">
          {isAuthenticated ? (
            <Link to="/libraries/new" className="btn border border-white/40 text-white hover:bg-white/10">
              Додати бібліотеку
            </Link>
          ) : (
            <>
              <Link to="/register" className="btn border border-white/40 text-white hover:bg-white/10">
                Зареєструватися
              </Link>
              <Link to="/login" className="font-medium text-brand-100 hover:text-white hover:underline">
                Уже маєте акаунт? Увійти
              </Link>
            </>
          )}
          {facets && (
            <span className="text-brand-200 sm:ml-auto">
              {facets.total} бібліотек · {ecosystemsCount} екосистем
            </span>
          )}
        </div>
      </section>

      <section aria-labelledby="features-title">
        <h2 id="features-title" className="sr-only">
          Можливості
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card p-5">
              <h3 className="font-semibold text-slate-900">{feature.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>

      {top?.items?.length > 0 && (
        <section aria-labelledby="top-title">
          <div className="mb-4 flex items-end justify-between">
            <h2 id="top-title" className="text-xl font-semibold text-slate-900">
              Найвищий рейтинг
            </h2>
            <Link to="/catalog?sort=rating" className="link text-sm">
              Увесь каталог →
            </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {top.items.map((library) => (
              <LibraryCard key={library.id} library={library} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
