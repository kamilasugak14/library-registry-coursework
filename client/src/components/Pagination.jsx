/**
 * Навігація між сторінками: «попередня» / «наступна», номери сторінок
 * з пропусками («…») та підпис «Сторінка X з Y».
 * @module components/Pagination
 */

/**
 * Обчислює перелік номерів сторінок для показу: перша, остання та сусіди поточної.
 * @param {number} page поточна сторінка
 * @param {number} total кількість сторінок
 * @returns {(number|'…')[]}
 */
export function pageRange(page, total) {
  const pages = new Set([1, total, page - 1, page, page + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);
  return sorted.flatMap((p, index) => (index > 0 && p - sorted[index - 1] > 1 ? ['…', p] : [p]));
}

export function Pagination({ page, totalPages, onChange }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="mt-6 flex flex-wrap items-center justify-between gap-3" aria-label="Сторінки">
      <span className="text-sm text-slate-500">
        Сторінка {page} з {totalPages}
      </span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
        >
          ← Попередня
        </button>
        {pageRange(page, totalPages).map((item, index) =>
          item === '…' ? (
            // eslint-disable-next-line react/no-array-index-key
            <span key={`gap-${index}`} className="px-2 text-slate-400">
              …
            </span>
          ) : (
            <button
              key={item}
              type="button"
              aria-current={item === page ? 'page' : undefined}
              className={`btn btn-sm ${item === page ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onChange(item)}
            >
              {item}
            </button>
          ),
        )}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
        >
          Наступна →
        </button>
      </div>
    </nav>
  );
}
