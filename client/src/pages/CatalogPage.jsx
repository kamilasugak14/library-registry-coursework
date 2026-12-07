/**
 * Каталог бібліотек (FR-6 – FR-9): пошук, фільтри з лічильниками, активні фільтри,
 * сортування, перемикання сітка/список (зберігається в localStorage), пагінація.
 * Стан пошуку зберігається в адресному рядку, тож посиланням на результати можна поділитися.
 * @module pages/CatalogPage
 */
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SORT_OPTIONS } from '@registry/shared';
import { api } from '../api/index.js';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { ActiveFilters, FilterPanel } from '../components/FilterPanel.jsx';
import { LibraryCard, LibraryRow } from '../components/LibraryCard.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { EmptyState, ErrorMessage, Spinner } from '../components/ui.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { countLabel } from '../utils/format.js';

const SORT_LABELS = {
  [SORT_OPTIONS.RELEVANCE]: 'За релевантністю',
  [SORT_OPTIONS.UPDATED]: 'За датою оновлення',
  [SORT_OPTIONS.RATING]: 'За рейтингом',
  [SORT_OPTIONS.NAME]: 'За назвою',
};
const LIST_KEYS = ['ecosystem', 'license', 'tags'];

/** Зчитує стан фільтрів з адресного рядка. */
function readFilters(params) {
  const list = (key) => (params.get(key) ? params.get(key).split(',').filter(Boolean) : []);
  return {
    q: params.get('q') ?? '',
    ecosystem: list('ecosystem'),
    license: list('license'),
    tags: list('tags'),
    minRating: params.get('minRating') ?? undefined,
    sort: params.get('sort') ?? undefined,
    page: Number(params.get('page')) || 1,
  };
}

export default function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const [view, setView] = useLocalStorage('registry.viewMode', 'grid');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filters = useMemo(() => readFilters(params), [params]);

  const meta = useAsync(() => api.meta(), []);
  const facets = useAsync(() => api.libraries.facets(filters.q), [filters.q]);
  const results = useAsync(() => api.libraries.search({ ...filters, limit: 20 }), [params.toString()]);

  /** Оновлює параметри; будь-яка зміна фільтрів повертає на першу сторінку. */
  const update = (changes, { resetPage = true } = {}) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => {
      const serialized = Array.isArray(value) ? value.join(',') : value;
      if (serialized === undefined || serialized === '' || serialized === null) next.delete(key);
      else next.set(key, serialized);
    });
    if (resetPage) next.delete('page');
    setParams(next);
  };

  const toggle = (key, value) => {
    const current = filters[key];
    update({
      [key]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    });
  };

  const chips = useMemo(() => {
    if (!meta.data) return [];
    const ecosystemName = (id) => meta.data.ecosystems.find((e) => String(e.id) === id)?.name ?? id;
    return [
      ...(filters.q ? [{ key: 'q', value: filters.q, label: `«${filters.q}»` }] : []),
      ...filters.ecosystem.map((value) => ({ key: 'ecosystem', value, label: ecosystemName(value) })),
      ...filters.license.map((value) => ({ key: 'license', value, label: value })),
      ...filters.tags.map((value) => ({ key: 'tags', value, label: `#${value}` })),
      ...(filters.minRating
        ? [{ key: 'minRating', value: filters.minRating, label: `від ${filters.minRating} ★` }]
        : []),
    ];
  }, [filters, meta.data]);
  const hasFilters = Boolean(
    filters.q ||
      filters.minRating ||
      filters.ecosystem.length ||
      filters.license.length ||
      filters.tags.length,
  );

  const removeChip = (key, value) => {
    if (LIST_KEYS.includes(key)) toggle(key, value);
    else update({ [key]: undefined });
  };
  const resetAll = () => setParams(new URLSearchParams());

  const { data } = results;
  const sortValue = data?.sort ?? filters.sort ?? (filters.q ? SORT_OPTIONS.RELEVANCE : SORT_OPTIONS.UPDATED);

  return (
    <div>
      <Breadcrumbs items={[{ label: 'Головна', to: '/' }, { label: 'Каталог' }]} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">{filters.q ? 'Результати пошуку' : 'Каталог бібліотек'}</h1>
          {data && (
            <p className="mt-1 text-sm text-slate-500">
              Знайдено: {countLabel(data.total, ['бібліотеку', 'бібліотеки', 'бібліотек'])}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm lg:hidden"
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            Фільтри{chips.length ? ` (${chips.length})` : ''}
          </button>
          <label htmlFor="sort" className="sr-only">
            Сортування
          </label>
          <select
            id="sort"
            className="input w-auto py-1.5"
            value={sortValue}
            onChange={(event) => update({ sort: event.target.value })}
          >
            {Object.entries(SORT_LABELS)
              .filter(([value]) => value !== SORT_OPTIONS.RELEVANCE || filters.q)
              .map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
          </select>
          <div
            className="flex rounded-lg border border-slate-300 bg-white p-0.5"
            role="group"
            aria-label="Режим відображення"
          >
            {[
              ['grid', 'Сітка'],
              ['list', 'Список'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => setView(mode)}
                className={`rounded-md px-3 py-1 text-xs font-medium ${view === mode ? 'bg-brand-600 text-white' : 'text-slate-600'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
        <div className={`${filtersOpen ? 'block' : 'hidden'} lg:block`}>
          {meta.data ? (
            <FilterPanel
              meta={meta.data}
              facets={facets.data}
              filters={filters}
              onToggle={toggle}
              onRating={(value) => update({ minRating: value })}
            />
          ) : (
            <Spinner label="Завантаження фільтрів…" />
          )}
        </div>

        <section aria-live="polite">
          <ActiveFilters chips={chips} onRemove={removeChip} onReset={resetAll} />
          <ErrorMessage error={results.error} onRetry={results.reload} />
          {results.loading && !data && <Spinner />}
          {data && !data.items.length && (
            <EmptyState
              title={hasFilters ? 'Нічого не знайдено' : 'Каталог порожній'}
              description={
                hasFilters
                  ? 'Спробуйте змінити пошуковий запит або скинути частину фільтрів.'
                  : 'У реєстрі ще немає опублікованих бібліотек.'
              }
              action={
                chips.length > 0 && (
                  <button type="button" className="btn btn-secondary" onClick={resetAll}>
                    Скинути фільтри
                  </button>
                )
              }
            />
          )}
          {data && data.items.length > 0 && (
            <div className={results.loading ? 'opacity-60 transition' : 'transition'}>
              {view === 'grid' ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {data.items.map((library) => (
                    <LibraryCard key={library.id} library={library} query={filters.q} />
                  ))}
                </div>
              ) : (
                <div className="card overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr>
                        <th className="table-head">Назва</th>
                        <th className="table-head">Мова</th>
                        <th className="table-head">Версія</th>
                        <th className="table-head">Ліцензія</th>
                        <th className="table-head">Рейтинг</th>
                        <th className="table-head">Оновлено</th>
                        <th className="table-head">
                          <span className="sr-only">Дії</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.items.map((library) => (
                        <LibraryRow key={library.id} library={library} query={filters.q} />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                onChange={(page) => {
                  update({ page }, { resetPage: false });
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
