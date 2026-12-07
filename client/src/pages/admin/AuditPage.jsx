/**
 * Журнал дій користувачів для розслідування інцидентів: фільтри за типом дії
 * та періодом, пагінація по 20 записів.
 * @module pages/admin/AuditPage
 */
import { useState } from 'react';
import { api } from '../../api/index.js';
import { Pagination } from '../../components/Pagination.jsx';
import { EmptyState, ErrorMessage, Spinner } from '../../components/ui.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { formatDateTime } from '../../utils/format.js';

export const ACTION_LABELS = {
  'auth.register': ['Реєстрація', 'bg-emerald-50 text-emerald-700'],
  'auth.login': ['Вхід', 'bg-slate-100 text-slate-700'],
  'auth.login_failed': ['Невдалий вхід', 'bg-amber-50 text-amber-700'],
  'auth.logout': ['Вихід', 'bg-slate-100 text-slate-700'],
  'auth.password_reset_requested': ['Запит відновлення', 'bg-slate-100 text-slate-700'],
  'auth.password_reset': ['Відновлення пароля', 'bg-slate-100 text-slate-700'],
  'library.create': ['Створення бібліотеки', 'bg-brand-50 text-brand-700'],
  'library.update': ['Редагування', 'bg-brand-50 text-brand-700'],
  'library.update_requested': ['Запит змін', 'bg-brand-50 text-brand-700'],
  'library.delete': ['Видалення', 'bg-red-50 text-red-700'],
  'library.restore': ['Відновлення запису', 'bg-emerald-50 text-emerald-700'],
  'moderation.approve': ['Схвалення', 'bg-emerald-50 text-emerald-700'],
  'moderation.reject': ['Відхилення', 'bg-red-50 text-red-700'],
  'moderation.withdraw': ['Відкликання заявки', 'bg-slate-100 text-slate-700'],
  'review.create': ['Новий відгук', 'bg-sky-50 text-sky-700'],
  'review.update': ['Зміна відгуку', 'bg-sky-50 text-sky-700'],
  'review.delete': ['Видалення відгуку', 'bg-red-50 text-red-700'],
  'user.block': ['Блокування', 'bg-red-100 text-red-800'],
  'user.unblock': ['Розблокування', 'bg-emerald-50 text-emerald-700'],
  'user.role_change': ['Зміна ролі', 'bg-amber-50 text-amber-700'],
  'admin.broadcast': ['Розсилка', 'bg-slate-100 text-slate-700'],
  'admin.archive': ['Архівування', 'bg-slate-100 text-slate-700'],
};

/** Короткий опис об'єкта дії для таблиці. */
function describe(entry) {
  const details = entry.details ?? {};
  if (details.name) return details.name;
  if (details.reason) return details.reason;
  if (details.email) return details.email;
  if (details.title) return details.title;
  return entry.entityType ? `${entry.entityType} #${entry.entityId ?? '–'}` : '–';
}

export default function AuditPage() {
  const [filters, setFilters] = useState({ action: '', user: '', from: '', to: '', page: 1 });
  const { data, loading, error, reload } = useAsync(
    () => api.admin.audit(filters),
    [JSON.stringify(filters)],
  );
  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value, page: 1 });

  return (
    <div>
      <h1 className="page-title mb-4">Журнал дій</h1>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <label htmlFor="action" className="label">
            Тип дії
          </label>
          <select id="action" className="input" value={filters.action} onChange={set('action')}>
            <option value="">Усі дії</option>
            {Object.entries(ACTION_LABELS).map(([value, [label]]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="audit-user" className="label">
            Користувач
          </label>
          <input
            id="audit-user"
            type="search"
            className="input"
            placeholder="Ім’я або e-mail"
            value={filters.user}
            onChange={set('user')}
          />
        </div>
        <div>
          <label htmlFor="audit-from" className="label">
            Дата від
          </label>
          <input id="audit-from" type="date" className="input" value={filters.from} onChange={set('from')} />
        </div>
        <div>
          <label htmlFor="audit-to" className="label">
            Дата до
          </label>
          <input id="audit-to" type="date" className="input" value={filters.to} onChange={set('to')} />
        </div>
      </div>

      <ErrorMessage error={error} onRetry={reload} />
      {loading && !data && <Spinner />}
      {data && !data.items.length && <EmptyState title="Подій не знайдено" />}
      {data && data.items.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="table-head">Час</th>
                <th className="table-head">Користувач</th>
                <th className="table-head">Дія</th>
                <th className="table-head">Об’єкт</th>
                <th className="table-head">IP-адреса</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((entry) => {
                const [label, style] = ACTION_LABELS[entry.action] ?? [
                  entry.action,
                  'bg-slate-100 text-slate-700',
                ];
                return (
                  <tr key={entry.id}>
                    <td className="table-cell whitespace-nowrap text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="table-cell">{entry.user?.displayName ?? 'Гість'}</td>
                    <td className="table-cell">
                      <span className={`badge ${style}`}>{label}</span>
                    </td>
                    <td className="table-cell max-w-xs truncate text-slate-600" title={describe(entry)}>
                      {describe(entry)}
                    </td>
                    <td className="table-cell font-mono text-xs text-slate-500">{entry.ip ?? '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <Pagination
          page={data.page}
          totalPages={data.totalPages}
          onChange={(page) => setFilters({ ...filters, page })}
        />
      )}
    </div>
  );
}
