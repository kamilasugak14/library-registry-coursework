/**
 * Бічна панель фільтрів каталогу з лічильниками записів (фасетами)
 * та панель активних фільтрів у вигляді тегів з індивідуальним скиданням.
 * @module components/FilterPanel
 */

const RATING_OPTIONS = [4, 3, 2, 1];

function FilterGroup({ title, children }) {
  return (
    <fieldset className="border-b border-slate-100 pb-4 last:border-0">
      <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</legend>
      <div className="flex max-h-56 flex-col gap-1.5 overflow-y-auto pr-1">{children}</div>
    </fieldset>
  );
}

function CheckOption({ label, count, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-sm text-slate-700">
      <span className="flex items-center gap-2">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 text-brand-600"
          checked={checked}
          onChange={onChange}
          aria-label={label}
        />
        {label}
      </span>
      <span className="text-xs text-slate-400">{count ?? 0}</span>
    </label>
  );
}

/**
 * @param {{meta: object, facets?: object, filters: object, onToggle: (key: string, value: string) => void,
 *          onRating: (value: number|undefined) => void}} props
 */
export function FilterPanel({ meta, facets, filters, onToggle, onRating }) {
  const tagEntries = Object.entries(facets?.tags ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <aside className="card flex flex-col gap-4 p-4" aria-label="Фільтри">
      <FilterGroup title="Мова програмування">
        {meta.ecosystems.map((ecosystem) => (
          <CheckOption
            key={ecosystem.id}
            label={ecosystem.name}
            count={facets?.ecosystems?.[ecosystem.id]}
            checked={filters.ecosystem.includes(String(ecosystem.id))}
            onChange={() => onToggle('ecosystem', String(ecosystem.id))}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Ліцензія">
        {meta.licenses
          .filter((license) => facets?.licenses?.[license] || filters.license.includes(license))
          .map((license) => (
            <CheckOption
              key={license}
              label={license}
              count={facets?.licenses?.[license]}
              checked={filters.license.includes(license)}
              onChange={() => onToggle('license', license)}
            />
          ))}
      </FilterGroup>

      <FilterGroup title="Мінімальний рейтинг">
        {RATING_OPTIONS.map((value) => (
          <label
            key={value}
            className="flex cursor-pointer items-center justify-between gap-2 text-sm text-slate-700"
          >
            <span className="flex items-center gap-2">
              <input
                type="radio"
                name="minRating"
                className="h-4 w-4 border-slate-300 text-brand-600"
                checked={Number(filters.minRating) === value}
                onChange={() => onRating(value)}
              />
              від {value} ★
            </span>
            <span className="text-xs text-slate-400">{facets?.ratings?.[value] ?? 0}</span>
          </label>
        ))}
        {filters.minRating && (
          <button
            type="button"
            className="self-start text-xs text-brand-600 hover:underline"
            onClick={() => onRating(undefined)}
          >
            Будь-який рейтинг
          </button>
        )}
      </FilterGroup>

      <FilterGroup title="Теги">
        {tagEntries.map(([tag, count]) => (
          <CheckOption
            key={tag}
            label={tag}
            count={count}
            checked={filters.tags.includes(tag)}
            onChange={() => onToggle('tags', tag)}
          />
        ))}
        {!tagEntries.length && (
          <span className="text-xs text-slate-400">Немає тегів для поточного запиту</span>
        )}
      </FilterGroup>
    </aside>
  );
}

/**
 * Активні фільтри у вигляді «чипів».
 * @param {{chips: {key: string, value: string, label: string}[], onRemove: Function, onReset: Function}} props
 */
export function ActiveFilters({ chips, onRemove, onReset }) {
  if (!chips.length) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <span key={`${chip.key}-${chip.value}`} className="chip">
          {chip.label}
          <button
            type="button"
            className="ml-1 text-brand-500 hover:text-brand-900"
            onClick={() => onRemove(chip.key, chip.value)}
            aria-label={`Прибрати фільтр ${chip.label}`}
          >
            ×
          </button>
        </span>
      ))}
      <button
        type="button"
        className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
        onClick={onReset}
      >
        Скинути всі
      </button>
    </div>
  );
}
