/**
 * Порівняльна таблиця 2–3 бібліотек (FR-27 – FR-30).
 * @module pages/ComparePage
 */
import { Link } from 'react-router-dom';
import { LIMITS } from '@registry/shared';
import { api } from '../api/index.js';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { StarRating } from '../components/StarRating.jsx';
import { EmptyState, ErrorMessage, Spinner, VerifiedBadge } from '../components/ui.jsx';
import { useCompare } from '../context/CompareContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatDate, formatRating } from '../utils/format.js';

const ROWS = [
  ['Мова програмування', (lib) => lib.ecosystem?.name],
  ['Версія', (lib) => <span className="font-mono">{lib.version}</span>],
  ['Ліцензія', (lib) => lib.license],
  [
    'Середній рейтинг',
    (lib) => (
      <span className="flex items-center gap-2">
        <StarRating value={lib.ratingAvg} size="sm" /> {formatRating(lib.ratingAvg)}
      </span>
    ),
  ],
  ['Кількість відгуків', (lib) => lib.reviewsCount],
  ['Останнє оновлення', (lib) => formatDate(lib.updatedAt)],
  ['Теги', (lib) => lib.tags.join(', ') || '–'],
  ['Встановлення', (lib) => <code className="text-xs">{lib.installCommand}</code>],
];

export default function ComparePage() {
  const compare = useCompare();
  const ids = compare.items.map((item) => item.id);
  const enough = ids.length >= LIMITS.COMPARE_MIN;
  const { data, loading, error } = useAsync(
    () => (enough ? api.libraries.compare(ids) : Promise.resolve({ items: [] })),
    [ids.join(',')],
  );

  return (
    <div>
      <Breadcrumbs
        items={[{ label: 'Головна', to: '/' }, { label: 'Каталог', to: '/catalog' }, { label: 'Порівняння' }]}
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Порівняння бібліотек</h1>
        {ids.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={compare.clear}>
            Скинути порівняння
          </button>
        )}
      </div>

      {!enough && (
        <EmptyState
          title={ids.length ? 'Додайте ще одну бібліотеку' : 'Немає бібліотек для порівняння'}
          description="Оберіть від двох до трьох бібліотек кнопкою «Порівняти» в каталозі."
          action={
            <Link to="/catalog" className="btn btn-primary">
              До каталогу
            </Link>
          }
        />
      )}
      {enough && loading && <Spinner />}
      <ErrorMessage error={error} />
      {enough && data?.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="min-w-full table-fixed text-sm">
            <thead>
              <tr>
                <th className="table-head w-48">Параметр</th>
                {data.items.map((library) => (
                  <th key={library.id} className="table-head normal-case">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/libraries/${library.id}`}
                        className="flex items-center gap-1 text-base font-semibold tracking-normal text-slate-900 hover:text-brand-700"
                      >
                        {library.name} <VerifiedBadge verified={library.isVerified} />
                      </Link>
                      <button
                        type="button"
                        className="text-lg leading-none text-slate-400 hover:text-red-600"
                        onClick={() => compare.remove(library.id)}
                        aria-label={`Прибрати ${library.name} з порівняння`}
                      >
                        ×
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map(([label, render]) => (
                <tr key={label}>
                  <th scope="row" className="table-cell text-left font-medium text-slate-500">
                    {label}
                  </th>
                  {data.items.map((library) => (
                    <td key={library.id} className="table-cell text-slate-800">
                      {render(library)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function NotFoundPage() {
  return (
    <EmptyState
      title="Сторінку не знайдено"
      description="Можливо, адресу введено з помилкою або сторінку було переміщено."
      action={
        <Link to="/" className="btn btn-primary">
          На головну
        </Link>
      }
    />
  );
}
