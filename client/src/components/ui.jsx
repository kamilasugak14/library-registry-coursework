/**
 * Дрібні багаторазові елементи інтерфейсу: індикатор завантаження, порожній стан,
 * бейджі статусу та верифікації, повідомлення про помилку, поле форми.
 * @module components/ui
 */
import { LIBRARY_STATUS_LABELS, MODERATION_STATUS_LABELS } from '@registry/shared';

export function Spinner({ label = 'Завантаження…', className = '' }) {
  return (
    <div
      role="status"
      className={`flex items-center justify-center gap-3 py-10 text-sm text-slate-500 ${className}`}
    >
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      {label}
    </div>
  );
}

/** Невеликий індикатор усередині кнопки під час надсилання форми. */
export function ButtonSpinner() {
  return (
    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-xl text-slate-400">
        ∅
      </div>
      <h3 className="text-base font-semibold text-slate-800">{title}</h3>
      {description && <p className="max-w-md text-sm text-slate-500">{description}</p>}
      {action}
    </div>
  );
}

export function ErrorMessage({ error, onRetry }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="flex items-center justify-between gap-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <span>{error.message}</span>
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Повторити
        </button>
      )}
    </div>
  );
}

const STATUS_STYLES = {
  published: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  partially_approved: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
  pending: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
  rejected: 'bg-red-50 text-red-700 ring-1 ring-red-200',
  archived: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
  withdrawn: 'bg-slate-100 text-slate-600 ring-1 ring-slate-200',
};

/** Бейдж статусу бібліотеки або заявки. */
export function StatusBadge({ status, kind = 'library' }) {
  const labels = kind === 'library' ? LIBRARY_STATUS_LABELS : MODERATION_STATUS_LABELS;
  return (
    <span className={`badge ${STATUS_STYLES[status] ?? STATUS_STYLES.archived}`}>
      {labels[status] ?? status}
    </span>
  );
}

/** Позначка ✔ для бібліотек, репозиторій яких підтверджено через GitHub API. */
export function VerifiedBadge({ verified }) {
  if (!verified) return null;
  return (
    <span
      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-sky-500 text-xs text-white"
      title="Репозиторій підтверджено через GitHub API"
      aria-label="Верифіковано"
    >
      ✔
    </span>
  );
}

/**
 * Поле форми з підписом і повідомленням про помилку під ним.
 * @param {{id: string, label: string, error?: string, hint?: string, children: React.ReactNode}} props
 */
export function Field({ id, label, error, hint, children, className = '' }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        {children}
        {error && (
          <span className="pointer-events-none absolute right-3 top-2 font-bold text-red-500" aria-hidden>
            !
          </span>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>
      )}
    </div>
  );
}

/** Класи поля введення з урахуванням помилки. */
export const inputClass = (error) => `input ${error ? 'input-error' : ''}`;
