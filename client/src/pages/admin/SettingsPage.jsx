/**
 * Налаштування довідників (дозволені теги, мови/екосистеми) та масове архівування
 * застарілих записів каталогу.
 * @module pages/admin/SettingsPage
 */
import { useState } from 'react';
import { api } from '../../api/index.js';
import { ConfirmModal } from '../../components/Modal.jsx';
import { ButtonSpinner, ErrorMessage, Spinner } from '../../components/ui.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';

function TagsSection() {
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => api.admin.tags(), []);
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState(null);

  const add = async (event) => {
    event.preventDefault();
    try {
      await api.admin.createTag(name);
      setName('');
      toast.show('Тег додано');
      reload();
    } catch (err) {
      toast.show(err.fieldErrors.name ?? err.message, 'error');
    }
  };

  const remove = async () => {
    await api.admin.deleteTag(deleting.id);
    setDeleting(null);
    toast.show('Тег видалено');
    reload();
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-slate-900">Дозволені теги</h2>
      <p className="text-sm text-slate-500">
        Користувачі можуть позначати бібліотеки лише тегами з цього переліку.
      </p>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          className="input"
          placeholder="Новий тег"
          aria-label="Новий тег"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!name.trim()}>
          Додати
        </button>
      </form>
      <ErrorMessage error={error} />
      {loading && !data ? (
        <Spinner />
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {data?.items.map((tag) => (
            <span key={tag.id} className="chip">
              {tag.name}
              <span className="text-brand-400">({tag.usage})</span>
              <button
                type="button"
                className="ml-1 hover:text-red-600"
                onClick={() => setDeleting(tag)}
                aria-label={`Видалити тег ${tag.name}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <ConfirmModal
        open={Boolean(deleting)}
        title={`Видалити тег «${deleting?.name}»?`}
        message={`Тег буде прибрано з ${deleting?.usage ?? 0} бібліотек.`}
        confirmLabel="Видалити"
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </section>
  );
}

const EMPTY_ECOSYSTEM = { name: '', packageManager: '', installTemplate: '' };

function EcosystemsSection() {
  const toast = useToast();
  const { data, loading, reload } = useAsync(() => api.admin.ecosystems(), []);
  const [form, setForm] = useState(EMPTY_ECOSYSTEM);
  const [editingId, setEditingId] = useState(null);
  const [errors, setErrors] = useState({});

  const save = async (event) => {
    event.preventDefault();
    try {
      if (editingId) await api.admin.updateEcosystem(editingId, form);
      else await api.admin.createEcosystem(form);
      toast.show(editingId ? 'Екосистему оновлено' : 'Екосистему додано');
      setForm(EMPTY_ECOSYSTEM);
      setEditingId(null);
      setErrors({});
      reload();
    } catch (err) {
      setErrors(err.fieldErrors);
      if (!Object.keys(err.fieldErrors).length) toast.show(err.message, 'error');
    }
  };

  const remove = async (ecosystem) => {
    try {
      await api.admin.deleteEcosystem(ecosystem.id);
      toast.show('Екосистему видалено');
      reload();
    } catch (err) {
      toast.show(err.message, 'error');
    }
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-slate-900">Мови програмування та екосистеми</h2>
      {loading && !data ? (
        <Spinner />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr>
                <th className="table-head">Назва</th>
                <th className="table-head">Менеджер пакетів</th>
                <th className="table-head">Команда встановлення</th>
                <th className="table-head">Бібліотек</th>
                <th className="table-head">
                  <span className="sr-only">Дії</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data?.items.map((ecosystem) => (
                <tr key={ecosystem.id}>
                  <td className="table-cell font-medium">{ecosystem.name}</td>
                  <td className="table-cell">{ecosystem.packageManager}</td>
                  <td className="table-cell font-mono text-xs">{ecosystem.installTemplate}</td>
                  <td className="table-cell">{ecosystem.usage}</td>
                  <td className="table-cell whitespace-nowrap text-right">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setEditingId(ecosystem.id);
                        setForm({
                          name: ecosystem.name,
                          packageManager: ecosystem.packageManager,
                          installTemplate: ecosystem.installTemplate,
                        });
                      }}
                    >
                      Змінити
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm text-red-600"
                      onClick={() => remove(ecosystem)}
                      disabled={ecosystem.usage > 0}
                      title={ecosystem.usage > 0 ? 'Використовується в бібліотеках' : ''}
                    >
                      Видалити
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={save} className="mt-4 grid gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]" noValidate>
        <input
          className="input"
          placeholder="Назва (Kotlin)"
          aria-label="Назва екосистеми"
          value={form.name}
          onChange={(event) => setForm({ ...form, name: event.target.value })}
        />
        <input
          className="input"
          placeholder="Менеджер (Gradle)"
          aria-label="Менеджер пакетів"
          value={form.packageManager}
          onChange={(event) => setForm({ ...form, packageManager: event.target.value })}
        />
        <input
          className="input font-mono"
          placeholder="implementation '{package}'"
          aria-label="Шаблон команди"
          value={form.installTemplate}
          onChange={(event) => setForm({ ...form, installTemplate: event.target.value })}
        />
        <button type="submit" className="btn btn-primary">
          {editingId ? 'Зберегти' : 'Додати'}
        </button>
        {Object.values(errors).length > 0 && (
          <p className="text-xs text-red-600 sm:col-span-4">{Object.values(errors).join('; ')}</p>
        )}
      </form>
    </section>
  );
}

function ArchiveSection() {
  const toast = useToast();
  const [date, setDate] = useState('');
  const [preview, setPreview] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    setBusy(true);
    try {
      setPreview(await api.admin.archive({ inactiveSince: date, dryRun: true }));
    } catch (err) {
      toast.show(Object.values(err.fieldErrors)[0] ?? err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const archive = async () => {
    setBusy(true);
    const result = await api.admin.archive({ inactiveSince: date });
    toast.show(`Архівовано записів: ${result.archived}`);
    setConfirming(false);
    setPreview(null);
    setBusy(false);
  };

  return (
    <section className="card p-5">
      <h2 className="font-semibold text-slate-900">Архівування застарілих записів</h2>
      <p className="text-sm text-slate-500">
        Опубліковані бібліотеки, які не оновлювалися й не отримували відгуків з указаної дати, буде переведено
        до архіву.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="date"
          className="input w-auto"
          aria-label="Без активності з"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <button type="button" className="btn btn-secondary" onClick={check} disabled={!date || busy}>
          {busy && <ButtonSpinner />}
          Знайти записи
        </button>
      </div>
      {preview && (
        <div className="mt-3 rounded-lg bg-slate-50 p-4 text-sm">
          <p>
            Знайдено записів: <strong>{preview.count}</strong>
          </p>
          {preview.preview.length > 0 && (
            <p className="mt-1 text-slate-600">{preview.preview.map((item) => item.name).join(', ')}</p>
          )}
          {preview.count > 0 && (
            <button type="button" className="btn btn-danger btn-sm mt-3" onClick={() => setConfirming(true)}>
              Архівувати {preview.count}
            </button>
          )}
        </div>
      )}
      <ConfirmModal
        open={confirming}
        title="Архівувати записи?"
        message="Архівні бібліотеки зникнуть з каталогу. Автори зможуть переглядати їх у кабінеті."
        confirmLabel="Архівувати"
        busy={busy}
        onConfirm={archive}
        onCancel={() => setConfirming(false)}
      />
    </section>
  );
}

export default function SettingsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="page-title">Налаштування</h1>
      <TagsSection />
      <EcosystemsSection />
      <ArchiveSection />
    </div>
  );
}
