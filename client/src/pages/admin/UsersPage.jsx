/**
 * Керування обліковими записами (FR-21, FR-40): пошук, блокування з причиною,
 * розблокування, зміна ролі, системні повідомлення.
 * @module pages/admin/UsersPage
 */
import { useState } from 'react';
import { api } from '../../api/index.js';
import { Modal } from '../../components/Modal.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { ButtonSpinner, ErrorMessage, Spinner } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { formatDate } from '../../utils/format.js';

function MessageModal({ target, onClose }) {
  const toast = useToast();
  const [form, setForm] = useState({ title: '', message: '', sendEmail: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async () => {
    setBusy(true);
    try {
      const result = await api.admin.message({ ...form, userId: target === 'all' ? undefined : target.id });
      toast.show(`Повідомлення надіслано (${result.recipients})`);
      onClose();
    } catch (err) {
      setError(Object.values(err.fieldErrors)[0] ?? err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={target === 'all' ? 'Повідомлення всім користувачам' : `Повідомлення: ${target.displayName}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" className="btn btn-primary" onClick={send} disabled={busy}>
            {busy && <ButtonSpinner />}
            Надіслати
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <input
          className="input"
          placeholder="Заголовок"
          aria-label="Заголовок"
          value={form.title}
          onChange={(event) => setForm({ ...form, title: event.target.value })}
        />
        <textarea
          className="input"
          rows={4}
          placeholder="Текст повідомлення"
          aria-label="Текст повідомлення"
          value={form.message}
          onChange={(event) => setForm({ ...form, message: event.target.value })}
        />
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.sendEmail}
            onChange={(event) => setForm({ ...form, sendEmail: event.target.checked })}
          />
          Дублювати листом
        </label>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </Modal>
  );
}

function BlockModal({ user, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const block = async () => {
    setBusy(true);
    try {
      await api.admin.block(user.id, reason);
      onDone();
    } catch (err) {
      setError(err.fieldErrors.reason ?? err.message);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={`Заблокувати ${user.displayName}?`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" className="btn btn-danger" onClick={block} disabled={busy || !reason.trim()}>
            {busy && <ButtonSpinner />}
            Заблокувати
          </button>
        </>
      }
    >
      <p className="mb-3">Користувач не зможе увійти, а його активні сесії буде завершено.</p>
      <textarea
        className="input"
        rows={3}
        placeholder="Причина блокування"
        aria-label="Причина блокування"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </Modal>
  );
}

export default function UsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ search: '', role: '', blocked: '', page: 1 });
  const [blocking, setBlocking] = useState(null);
  const [messaging, setMessaging] = useState(null);
  const { data, loading, error, reload } = useAsync(
    () => api.admin.users(filters),
    [JSON.stringify(filters)],
  );

  const run = async (action, message) => {
    try {
      await action();
      toast.show(message);
      reload();
    } catch (err) {
      toast.show(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Користувачі</h1>
        <button type="button" className="btn btn-secondary" onClick={() => setMessaging('all')}>
          Повідомлення всім
        </button>
      </div>
      <div className="card mb-4 grid gap-3 p-4 sm:grid-cols-3">
        <input
          className="input"
          type="search"
          placeholder="Пошук за ім’ям або e-mail"
          aria-label="Пошук користувачів"
          value={filters.search}
          onChange={(event) => setFilters({ ...filters, search: event.target.value, page: 1 })}
        />
        <select
          className="input"
          aria-label="Роль"
          value={filters.role}
          onChange={(event) => setFilters({ ...filters, role: event.target.value, page: 1 })}
        >
          <option value="">Усі ролі</option>
          <option value="user">Користувачі</option>
          <option value="admin">Адміністратори</option>
        </select>
        <select
          className="input"
          aria-label="Статус"
          value={filters.blocked}
          onChange={(event) => setFilters({ ...filters, blocked: event.target.value, page: 1 })}
        >
          <option value="">Будь-який статус</option>
          <option value="false">Активні</option>
          <option value="true">Заблоковані</option>
        </select>
      </div>

      <ErrorMessage error={error} onRetry={reload} />
      {loading && !data && <Spinner />}
      {data && (
        <div className="card overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="table-head">Користувач</th>
                <th className="table-head">Роль</th>
                <th className="table-head">Бібліотек</th>
                <th className="table-head">Реєстрація</th>
                <th className="table-head">Статус</th>
                <th className="table-head text-right">Дії</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((user) => {
                const isSelf = user.id === me.id;
                return (
                  <tr key={user.id}>
                    <td className="table-cell">
                      <p className="font-medium text-slate-900">{user.displayName}</p>
                      <p className="text-xs text-slate-500">{user.email}</p>
                    </td>
                    <td className="table-cell">
                      <select
                        className="input w-auto py-1"
                        aria-label={`Роль ${user.displayName}`}
                        value={user.role}
                        disabled={isSelf}
                        onChange={(event) =>
                          run(() => api.admin.changeRole(user.id, event.target.value), 'Роль змінено')
                        }
                      >
                        <option value="user">user</option>
                        <option value="admin">admin</option>
                      </select>
                    </td>
                    <td className="table-cell">{user.librariesCount}</td>
                    <td className="table-cell whitespace-nowrap">{formatDate(user.createdAt)}</td>
                    <td className="table-cell">
                      {user.isBlocked ? (
                        <span className="badge bg-red-50 text-red-700" title={user.blockedReason ?? ''}>
                          Заблоковано
                        </span>
                      ) : (
                        <span className="badge bg-emerald-50 text-emerald-700">Активний</span>
                      )}
                    </td>
                    <td className="table-cell">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => setMessaging(user)}
                        >
                          Написати
                        </button>
                        {!isSelf &&
                          (user.isBlocked ? (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() =>
                                run(() => api.admin.unblock(user.id), 'Користувача розблоковано')
                              }
                            >
                              Розблокувати
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => setBlocking(user)}
                              disabled={user.role === 'admin'}
                            >
                              Заблокувати
                            </button>
                          ))}
                      </div>
                    </td>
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

      {blocking && (
        <BlockModal
          user={blocking}
          onClose={() => setBlocking(null)}
          onDone={() => {
            setBlocking(null);
            toast.show('Користувача заблоковано');
            reload();
          }}
        />
      )}
      {messaging && <MessageModal target={messaging} onClose={() => setMessaging(null)} />}
    </div>
  );
}
