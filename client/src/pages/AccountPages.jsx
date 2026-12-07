/**
 * Особистий кабінет: профіль, власні бібліотеки, власні відгуки, збережені бібліотеки.
 * @module pages/AccountPages
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LIBRARY_STATUS_LABELS,
  LIMITS,
  validateDisplayName,
  validateEmail,
  validatePassword,
} from '@registry/shared';
import { api } from '../api/index.js';
import { PasswordStrength } from '../components/forms.jsx';
import { LibraryCard } from '../components/LibraryCard.jsx';
import { ConfirmModal } from '../components/Modal.jsx';
import { StarRating } from '../components/StarRating.jsx';
import {
  ButtonSpinner,
  EmptyState,
  ErrorMessage,
  Field,
  Spinner,
  StatusBadge,
  inputClass,
} from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { formatDate, formatRating, initials } from '../utils/format.js';

// ------------------------------------------------------------------ профіль

function ProfileForm({ user, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ displayName: user.displayName, email: user.email });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const changed = form.displayName !== user.displayName || form.email !== user.email;

  const submit = async (event) => {
    event.preventDefault();
    const validation = {
      displayName: validateDisplayName(form.displayName) ?? undefined,
      email: validateEmail(form.email) ?? undefined,
    };
    setErrors(validation);
    if (validation.displayName || validation.email) return;
    setBusy(true);
    try {
      const body = {};
      if (form.displayName !== user.displayName) body.displayName = form.displayName;
      if (form.email !== user.email) body.email = form.email;
      const result = await api.users.update(body);
      onSaved(result.user);
      toast.show('Зміни профілю збережено');
    } catch (error) {
      setErrors(error.status === 409 ? { email: error.message } : error.fieldErrors);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card flex flex-col gap-4 p-6">
      <h2 className="text-lg font-semibold text-slate-900">Особисті дані</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="displayName" label="Відображуване ім’я" error={errors.displayName}>
          <input
            id="displayName"
            className={inputClass(errors.displayName)}
            value={form.displayName}
            onChange={(event) => setForm({ ...form, displayName: event.target.value })}
          />
        </Field>
        <Field id="email" label="Електронна пошта" error={errors.email}>
          <input
            id="email"
            type="email"
            className={inputClass(errors.email)}
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </Field>
      </div>
      <button type="submit" className="btn btn-primary self-start" disabled={!changed || busy}>
        {busy && <ButtonSpinner />}
        Зберегти зміни
      </button>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const { replaceToken } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const validation = {
      currentPassword: form.currentPassword ? undefined : 'Введіть поточний пароль',
      newPassword: validatePassword(form.newPassword) ?? undefined,
    };
    setErrors(validation);
    if (validation.currentPassword || validation.newPassword) return;
    setBusy(true);
    try {
      const result = await api.users.changePassword(form);
      replaceToken(result.token);
      setForm({ currentPassword: '', newPassword: '' });
      toast.show(result.message);
    } catch (error) {
      setErrors(error.fieldErrors);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="card flex flex-col gap-4 p-6">
      <h2 className="text-lg font-semibold text-slate-900">Зміна пароля</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="currentPassword" label="Поточний пароль" error={errors.currentPassword}>
          <input
            id="currentPassword"
            type="password"
            autoComplete="current-password"
            className={inputClass(errors.currentPassword)}
            value={form.currentPassword}
            onChange={(event) => setForm({ ...form, currentPassword: event.target.value })}
          />
        </Field>
        <Field id="newPassword" label="Новий пароль" error={errors.newPassword}>
          <input
            id="newPassword"
            type="password"
            autoComplete="new-password"
            className={inputClass(errors.newPassword)}
            value={form.newPassword}
            onChange={(event) => setForm({ ...form, newPassword: event.target.value })}
          />
          <PasswordStrength password={form.newPassword} />
        </Field>
      </div>
      <button type="submit" className="btn btn-secondary self-start" disabled={busy}>
        {busy && <ButtonSpinner />}
        Змінити пароль
      </button>
    </form>
  );
}

export function ProfilePage() {
  const { updateUser } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => api.users.me(), []);

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  const { user, stats } = data;

  const saveUser = (next) => {
    setData((prev) => ({ ...prev, user: next }));
    updateUser(next);
  };

  const toggleNotify = async () => {
    const result = await api.users.preferences({ notifyReviews: !user.notifyReviews });
    saveUser(result.user);
    toast.show(
      result.user.notifyReviews ? 'Листи про нові відгуки увімкнено' : 'Листи про нові відгуки вимкнено',
    );
  };

  const statItems = [
    ['Бібліотек', stats.libraries.all],
    ['Опубліковано', stats.libraries.published],
    ['Відгуків', stats.reviewsCount],
    ['Збережено', stats.bookmarksCount],
    ['Середній рейтинг', formatRating(stats.averageRating)],
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
      <aside className="card flex flex-col items-center gap-3 p-6 text-center">
        <span className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-100 text-2xl font-semibold text-brand-700">
          {initials(user.displayName)}
        </span>
        <div>
          <p className="font-semibold text-slate-900">{user.displayName}</p>
          <p className="text-sm text-slate-500">{user.email}</p>
          <p className="mt-1 text-xs text-slate-400">
            {user.role === 'admin' ? 'Адміністратор' : 'Користувач'} · з {formatDate(user.createdAt)}
          </p>
        </div>
        <dl className="mt-2 grid w-full grid-cols-2 gap-2 text-left">
          {statItems.map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 px-3 py-2">
              <dt className="text-xs text-slate-500">{label}</dt>
              <dd className="text-lg font-semibold text-slate-900">{value}</dd>
            </div>
          ))}
        </dl>
        <nav className="mt-2 flex w-full flex-col gap-1 text-sm">
          <Link to="/my/libraries" className="link">
            Мої бібліотеки →
          </Link>
          <Link to="/my/reviews" className="link">
            Мої відгуки →
          </Link>
          <Link to="/saved" className="link">
            Збережені →
          </Link>
        </nav>
      </aside>
      <div className="flex flex-col gap-6">
        <h1 className="page-title">Профіль</h1>
        <ProfileForm key={user.email + user.displayName} user={user} onSaved={saveUser} />
        <PasswordForm />
        <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Email-сповіщення</h2>
            <p className="text-sm text-slate-500">
              Листи про нові відгуки до ваших бібліотек. Результати модерації надсилаються завжди.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={user.notifyReviews}
            onClick={toggleNotify}
            className={`relative h-6 w-11 rounded-full transition ${user.notifyReviews ? 'bg-brand-600' : 'bg-slate-300'}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition ${user.notifyReviews ? 'left-5' : 'left-0.5'}`}
            />
            <span className="sr-only">Листи про нові відгуки</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ мої бібліотеки

/** Текст підтвердження для видалення запису або відкликання заявки. */
function confirmMessage(confirm) {
  if (!confirm) return '';
  if (confirm.kind === 'delete') return `Запис «${confirm.library.name}» буде вилучено з каталогу.`;
  if (confirm.library.pendingRequest?.type === 'create') {
    return 'Заявку на додавання буде відкликано, а чернетку запису – видалено.';
  }
  return 'Запропоновані зміни буде скасовано, опублікована версія залишиться без змін.';
}

const TABS = [
  ['all', 'Усі'],
  ['published', LIBRARY_STATUS_LABELS.published],
  ['pending', LIBRARY_STATUS_LABELS.pending],
  ['rejected', LIBRARY_STATUS_LABELS.rejected],
  ['archived', LIBRARY_STATUS_LABELS.archived],
];

export function MyLibrariesPage() {
  const toast = useToast();
  const [tab, setTab] = useState('all');
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(() => api.libraries.mine(), []);

  const runConfirmed = async () => {
    setBusy(true);
    try {
      if (confirm.kind === 'delete') {
        await api.libraries.remove(confirm.library.id);
        toast.show('Бібліотеку видалено');
      } else {
        await api.moderation.withdraw(confirm.library.pendingRequest.id);
        toast.show('Заявку відкликано');
      }
      setConfirm(null);
      reload();
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;

  const items = tab === 'all' ? data.items : data.items.filter((item) => item.status === tab);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Мої бібліотеки</h1>
        <Link to="/libraries/new" className="btn btn-primary">
          + Додати бібліотеку
        </Link>
      </div>
      <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
        {TABS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium ${tab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
          >
            {label}{' '}
            <span className="ml-1 rounded-full bg-slate-100 px-2 text-xs text-slate-600">
              {data.counts[key] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {!items.length ? (
        <EmptyState
          title="Записів немає"
          description="Додайте бібліотеку – після модерації вона з’явиться в каталозі."
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((library) => (
            <li key={library.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/libraries/${library.id}`}
                      className="text-lg font-semibold text-slate-900 hover:text-brand-700"
                    >
                      {library.name}
                    </Link>
                    <StatusBadge status={library.status} />
                    {library.pendingRequest?.type === 'update' && (
                      <span className="badge bg-sky-50 text-sky-700 ring-1 ring-sky-200">
                        Зміни на модерації
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-slate-500">
                    {library.ecosystem?.name} · v{library.version} · {library.license} · ★{' '}
                    {formatRating(library.ratingAvg)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/libraries/${library.id}`} className="btn btn-ghost btn-sm">
                    Переглянути
                  </Link>
                  {library.status !== 'archived' && (
                    <Link to={`/libraries/${library.id}/edit`} className="btn btn-secondary btn-sm">
                      Редагувати
                    </Link>
                  )}
                  {library.pendingRequest && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setConfirm({ kind: 'withdraw', library })}
                    >
                      Відкликати заявку
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => setConfirm({ kind: 'delete', library })}
                  >
                    Видалити
                  </button>
                </div>
              </div>
              {library.status === 'rejected' && library.rejectionReason && (
                <details className="mt-3 rounded-lg bg-red-50 px-4 py-2 text-sm text-red-800">
                  <summary className="cursor-pointer font-medium">Причина відхилення</summary>
                  <p className="mt-1">{library.rejectionReason}</p>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmModal
        open={Boolean(confirm)}
        title={confirm?.kind === 'delete' ? 'Видалити бібліотеку?' : 'Відкликати заявку?'}
        message={confirmMessage(confirm)}
        confirmLabel={confirm?.kind === 'delete' ? 'Видалити' : 'Відкликати'}
        busy={busy}
        onConfirm={runConfirmed}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ мої відгуки

function ReviewEditor({ review, onSaved, onCancel }) {
  const [rating, setRating] = useState(review.rating);
  const [text, setText] = useState(review.text);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const save = async () => {
    setBusy(true);
    try {
      const result = await api.reviews.update(review.id, { rating, text });
      onSaved(result.review);
      toast.show('Відгук оновлено');
    } catch (error) {
      toast.show(error.fieldErrors.text ?? error.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 flex flex-col gap-2">
      <StarRating value={rating} onChange={setRating} />
      <textarea
        className="input"
        rows={3}
        value={text}
        maxLength={LIMITS.REVIEW_MAX}
        onChange={(event) => setText(event.target.value)}
        aria-label="Текст відгуку"
      />
      <div className="flex gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={busy}>
          Зберегти
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Скасувати
        </button>
      </div>
    </div>
  );
}

export function MyReviewsPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => api.reviews.mine(), []);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    setBusy(true);
    try {
      await api.reviews.remove(deleting.id);
      setData((prev) => ({ items: prev.items.filter((item) => item.id !== deleting.id) }));
      toast.show('Відгук видалено');
      setDeleting(null);
    } catch (err) {
      toast.show(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;

  return (
    <div>
      <h1 className="page-title mb-4">Мої відгуки</h1>
      {!data.items.length ? (
        <EmptyState
          title="Ви ще не залишили жодного відгуку"
          action={
            <Link to="/catalog" className="btn btn-secondary">
              До каталогу
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {data.items.map((review) => (
            <li key={review.id} className="card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  to={`/libraries/${review.library?.id}`}
                  className="font-semibold text-slate-900 hover:text-brand-700"
                >
                  {review.library?.name}
                </Link>
                <span className="text-xs text-slate-400">{formatDate(review.updatedAt)}</span>
              </div>
              {editing === review.id ? (
                <ReviewEditor
                  review={review}
                  onCancel={() => setEditing(null)}
                  onSaved={(updated) => {
                    setData((prev) => ({
                      items: prev.items.map((item) =>
                        item.id === updated.id ? { ...item, ...updated } : item,
                      ),
                    }));
                    setEditing(null);
                  }}
                />
              ) : (
                <>
                  <div className="mt-2">
                    <StarRating value={review.rating} size="sm" />
                  </div>
                  {review.text && <p className="mt-2 text-sm text-slate-600">{review.text}</p>}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setEditing(review.id)}
                    >
                      Редагувати
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-red-600"
                      onClick={() => setDeleting(review)}
                    >
                      Видалити
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmModal
        open={Boolean(deleting)}
        title="Видалити відгук?"
        message="Відгук буде видалено остаточно, а рейтинг бібліотеки – перераховано."
        confirmLabel="Видалити"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

// ------------------------------------------------------------------ збережені

export function SavedPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => api.bookmarks.list(), []);

  useEffect(() => {
    document.title = 'Збережені – Реєстр програмних бібліотек';
  }, []);

  const remove = async (id) => {
    await api.bookmarks.remove(id);
    setData((prev) => ({ items: prev.items.filter((item) => item.id !== id) }));
    toast.show('Видалено зі збережених');
  };

  if (loading && !data) return <Spinner />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;

  return (
    <div>
      <h1 className="page-title mb-4">Збережені бібліотеки</h1>
      {!data.items.length ? (
        <EmptyState
          title="Список порожній"
          description="Додавайте бібліотеки кнопкою «Зберегти в обрані» на сторінці бібліотеки."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.items.map((library) => (
            <LibraryCard
              key={library.id}
              library={library}
              actions={
                <button
                  type="button"
                  className="btn btn-ghost btn-sm text-red-600"
                  onClick={() => remove(library.id)}
                >
                  Видалити
                </button>
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
