/**
 * Черга модерації (FR-19, FR-20): картки заявок з ключовими полями, результатом
 * перевірки GitHub і статистикою автора; порівняння версій для змін із можливістю
 * часткового схвалення; відхилення з обов'язковою причиною.
 * @module pages/admin/ModerationPage
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LIMITS } from '@registry/shared';
import { api } from '../../api/index.js';
import { DiffView } from '../../components/DiffView.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { ButtonSpinner, EmptyState, ErrorMessage, Spinner, StatusBadge } from '../../components/ui.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { formatDateTime } from '../../utils/format.js';

function RequestCard({ request, onDone }) {
  const toast = useToast();
  const [details, setDetails] = useState(null);
  const [selected, setSelected] = useState([]);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [busy, setBusy] = useState(false);
  const { library, author } = request;
  const isPending = request.status === 'pending';

  const loadDetails = async () => {
    if (details) {
      setDetails(null);
      return;
    }
    const result = await api.moderation.get(request.id);
    setDetails(result);
    setSelected(result.changes.map((change) => change.field));
  };

  const toggleField = (field) =>
    setSelected((prev) => (prev.includes(field) ? prev.filter((item) => item !== field) : [...prev, field]));

  const approve = async () => {
    setBusy(true);
    try {
      const partial = details && selected.length < details.changes.length ? selected : undefined;
      await api.moderation.approve(request.id, partial);
      toast.show(partial ? 'Зміни схвалено частково' : 'Заявку схвалено');
      onDone();
    } catch (error) {
      toast.show(error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const reject = async () => {
    if (reason.trim().length < LIMITS.REJECT_REASON_MIN) {
      setReasonError(`Вкажіть причину (щонайменше ${LIMITS.REJECT_REASON_MIN} символів)`);
      return;
    }
    setBusy(true);
    try {
      await api.moderation.reject(request.id, reason.trim());
      toast.show('Заявку відхилено, автора повідомлено');
      onDone();
    } catch (error) {
      setReasonError(error.fieldErrors.reason ?? error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <article className="card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`badge ${request.type === 'create' ? 'bg-brand-50 text-brand-700' : 'bg-sky-50 text-sky-700'}`}
            >
              {request.type === 'create' ? 'Нова бібліотека' : 'Зміни'}
            </span>
            <h3 className="text-lg font-semibold text-slate-900">{library?.name}</h3>
            <span className="font-mono text-sm text-slate-500">v{library?.version}</span>
            {!isPending && <StatusBadge status={request.status} kind="moderation" />}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Заявка №{request.id} від {formatDateTime(request.createdAt)}
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <p className="font-medium text-slate-700">{author?.displayName}</p>
          <p>{author?.email}</p>
          {author?.stats && (
            <p>
              заявок: {author.stats.total} · схвалено: {author.stats.approved} · відхилено:{' '}
              {author.stats.rejected}
            </p>
          )}
        </div>
      </div>

      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Мова / ліцензія</dt>
          <dd className="text-slate-800">
            {library?.ecosystem?.name} · {library?.license}
          </dd>
        </div>
        <div>
          <dt className="text-slate-500">Репозиторій</dt>
          <dd className="flex flex-wrap items-center gap-2">
            <a
              href={library?.repositoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link truncate"
            >
              {library?.repositoryUrl}
            </a>
            <span
              className={`badge ${library?.isVerified ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}
            >
              {library?.isVerified ? 'GitHub OK' : 'Не перевірено'}
            </span>
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-slate-500">Опис</dt>
          <dd className="text-slate-700">{library?.description}</dd>
        </div>
        {request.reason && (
          <div className="sm:col-span-2">
            <dt className="text-slate-500">Причина відхилення</dt>
            <dd className="text-red-700">{request.reason}</dd>
          </div>
        )}
      </dl>

      {request.type === 'update' && (
        <div className="mt-4">
          <button
            type="button"
            className="text-sm font-medium text-brand-600 hover:underline"
            onClick={loadDetails}
          >
            {details ? 'Сховати порівняння' : `Показати зміни (${request.changedFields.length})`}
          </button>
          {details && (
            <div className="mt-3">
              <DiffView
                changes={details.changes}
                selected={selected}
                onToggle={isPending ? toggleField : undefined}
              />
              {isPending && (
                <p className="mt-2 text-xs text-slate-500">
                  Зніміть позначки з полів, зміни яких не слід застосовувати (часткове схвалення).
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {isPending && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          {rejecting ? (
            <div className="flex flex-col gap-2">
              <label htmlFor={`reason-${request.id}`} className="label">
                Причина відхилення *
              </label>
              <textarea
                id={`reason-${request.id}`}
                rows={3}
                value={reason}
                maxLength={LIMITS.REJECT_REASON_MAX}
                onChange={(event) => {
                  setReason(event.target.value);
                  setReasonError('');
                }}
                className={`input ${reasonError ? 'input-error' : ''}`}
                placeholder="Поясніть автору, що потрібно виправити"
              />
              {reasonError && <p className="text-xs text-red-600">{reasonError}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={reject}
                  disabled={busy || !reason.trim()}
                >
                  {busy && <ButtonSpinner />}
                  Надіслати рішення
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setRejecting(false)}>
                  Скасувати
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={approve}
                disabled={busy || (details && !selected.length)}
              >
                {busy && <ButtonSpinner />}
                Схвалити
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setRejecting(true)}>
                Відхилити
              </button>
              {library && (
                <Link to={`/libraries/${library.id}`} className="btn btn-ghost">
                  Відкрити запис
                </Link>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function ModerationPage() {
  const [filters, setFilters] = useState({
    status: 'pending',
    type: '',
    author: '',
    from: '',
    to: '',
    page: 1,
  });
  const { data, loading, error, reload } = useAsync(
    () => api.moderation.list(filters),
    [JSON.stringify(filters)],
  );
  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.value, page: 1 });

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Модерація заявок</h1>
          {data && <p className="text-sm text-slate-500">Знайдено заявок: {data.total}</p>}
        </div>
      </div>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="status" className="label">
            Статус
          </label>
          <select id="status" className="input" value={filters.status} onChange={set('status')}>
            <option value="pending">Нові</option>
            <option value="processed">Оброблені</option>
          </select>
        </div>
        <div>
          <label htmlFor="type" className="label">
            Тип
          </label>
          <select id="type" className="input" value={filters.type} onChange={set('type')}>
            <option value="">Усі</option>
            <option value="create">Нові бібліотеки</option>
            <option value="update">Зміни</option>
          </select>
        </div>
        <div>
          <label htmlFor="author" className="label">
            Автор
          </label>
          <input
            id="author"
            type="search"
            className="input"
            placeholder="Ім’я або e-mail"
            value={filters.author}
            onChange={set('author')}
          />
        </div>
        <div>
          <label htmlFor="from" className="label">
            Дата від
          </label>
          <input id="from" type="date" className="input" value={filters.from} onChange={set('from')} />
        </div>
        <div>
          <label htmlFor="to" className="label">
            Дата до
          </label>
          <input id="to" type="date" className="input" value={filters.to} onChange={set('to')} />
        </div>
      </div>

      <ErrorMessage error={error} onRetry={reload} />
      {loading && !data && <Spinner />}
      {data && !data.items.length && <EmptyState title="Заявок немає" description="Усі заявки розглянуто." />}
      <div className="flex flex-col gap-4">
        {data?.items.map((request) => (
          <RequestCard key={request.id} request={request} onDone={reload} />
        ))}
      </div>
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
