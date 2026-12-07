/**
 * Подання бібліотеки в каталозі: картка (режим сітки) та рядок (режим списку).
 * @module components/LibraryCard
 */
import { Link } from 'react-router-dom';
import { useCompare } from '../context/CompareContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { countLabel, formatDate, formatRating } from '../utils/format.js';
import { Highlight } from '../utils/highlight.jsx';
import { StarRating } from './StarRating.jsx';
import { VerifiedBadge } from './ui.jsx';

const REVIEW_FORMS = ['відгук', 'відгуки', 'відгуків'];

/** Кнопка додавання до порівняння з обмеженням на три бібліотеки. */
export function CompareButton({ library, className = '' }) {
  const compare = useCompare();
  const toast = useToast();
  const selected = compare.has(library.id);

  const toggle = () => {
    if (selected) {
      compare.remove(library.id);
      return;
    }
    if (!compare.add(library)) toast.show('Можна порівнювати до 3 бібліотек одночасно', 'error');
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={selected}
      className={`btn btn-sm ${selected ? 'btn-primary' : 'btn-secondary'} ${className}`}
    >
      {selected ? '✓ У порівнянні' : 'Порівняти'}
    </button>
  );
}

/**
 * @param {{library: object, query?: string, actions?: React.ReactNode}} props
 */
export function LibraryCard({ library, query, actions }) {
  return (
    <article className="card flex h-full flex-col p-5 transition hover:border-brand-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
          <Link to={`/libraries/${library.id}`} className="hover:text-brand-700">
            <Highlight text={library.name} query={query} />
          </Link>
          <VerifiedBadge verified={library.isVerified} />
        </h3>
        <span className="font-mono text-xs text-slate-500">v{library.version}</span>
      </div>
      <p className="mt-1 text-xs text-slate-500">
        {library.ecosystem?.name} · {library.license}
      </p>
      <p className="mt-3 line-clamp-3 flex-1 text-sm text-slate-600">
        <Highlight text={library.description} query={query} />
      </p>
      <div className="mt-3 flex flex-wrap gap-1">
        {library.tags.map((tag) => (
          <span key={tag} className="chip">
            {tag}
          </span>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="flex items-center gap-1.5 text-sm text-slate-600">
          <StarRating value={library.ratingAvg} size="sm" />
          <span className="font-medium">{formatRating(library.ratingAvg)}</span>
          <span className="text-xs text-slate-400">({countLabel(library.reviewsCount, REVIEW_FORMS)})</span>
        </span>
        {actions ?? <CompareButton library={library} />}
      </div>
    </article>
  );
}

/** Рядок таблиці каталогу (режим «список»). */
export function LibraryRow({ library, query }) {
  return (
    <tr className="hover:bg-slate-50">
      <td className="table-cell">
        <Link
          to={`/libraries/${library.id}`}
          className="flex items-center gap-1.5 font-medium text-slate-900 hover:text-brand-700"
        >
          <Highlight text={library.name} query={query} />
          <VerifiedBadge verified={library.isVerified} />
        </Link>
        <p className="mt-0.5 line-clamp-1 max-w-md text-xs text-slate-500">
          <Highlight text={library.description} query={query} />
        </p>
      </td>
      <td className="table-cell whitespace-nowrap">{library.ecosystem?.name}</td>
      <td className="table-cell font-mono text-xs">{library.version}</td>
      <td className="table-cell whitespace-nowrap">{library.license}</td>
      <td className="table-cell whitespace-nowrap">
        <span className="flex items-center gap-1">
          <StarRating value={library.ratingAvg} size="sm" /> {formatRating(library.ratingAvg)}
        </span>
      </td>
      <td className="table-cell whitespace-nowrap text-slate-500">{formatDate(library.updatedAt)}</td>
      <td className="table-cell text-right">
        <CompareButton library={library} />
      </td>
    </tr>
  );
}
