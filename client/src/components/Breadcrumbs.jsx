/**
 * «Хлібні крихти» для орієнтації користувача у структурі сайту.
 * @module components/Breadcrumbs
 */
import { Link } from 'react-router-dom';

/** @param {{items: {label: string, to?: string}[]}} props */
export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Навігаційний ланцюжок" className="mb-4 text-sm text-slate-500">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center gap-1">
            {index > 0 && <span aria-hidden>/</span>}
            {item.to ? (
              <Link to={item.to} className="hover:text-brand-700 hover:underline">
                {item.label}
              </Link>
            ) : (
              <span className="font-medium text-slate-700" aria-current="page">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
