/**
 * Форма додавання та редагування бібліотеки (FR-12, FR-13).
 * Клієнтська валідація використовує ті самі правила, що й сервер (пакет @registry/shared);
 * помилки сервера підсвічуються біля відповідних полів.
 * @module pages/LibraryFormPage
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LIMITS, validateLibrary } from '@registry/shared';
import { api } from '../api/index.js';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { TagInput } from '../components/forms.jsx';
import { ButtonSpinner, ErrorMessage, Field, Spinner, inputClass } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';

const EMPTY = {
  name: '',
  packageName: '',
  version: '',
  ecosystemId: '',
  license: '',
  repositoryUrl: '',
  description: '',
  tags: [],
};

export default function LibraryFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const toast = useToast();
  const meta = useAsync(() => api.meta(), []);
  const existing = useAsync(() => (isEdit ? api.libraries.get(id) : Promise.resolve(null)), [id]);

  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [acceptRules, setAcceptRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (existing.data) {
      const library = existing.data;
      setForm({
        name: library.name,
        packageName: library.packageName,
        version: library.version,
        ecosystemId: String(library.ecosystem?.id ?? ''),
        license: library.license,
        repositoryUrl: library.repositoryUrl,
        description: library.description,
        tags: library.tags,
      });
    }
  }, [existing.data]);

  const payload = () => ({ ...form, ecosystemId: Number(form.ecosystemId) || '' });

  const set = (field) => (event) => {
    const value = event?.target ? event.target.value : event;
    const next = { ...form, [field]: value };
    setForm(next);
    // Після першої взаємодії з полем помилка оновлюється одразу під час введення
    if (touched[field]) {
      const validation = validateLibrary({ ...next, ecosystemId: Number(next.ecosystemId) || '' });
      setErrors((prev) => ({ ...prev, [field]: validation[field] }));
    }
  };

  const blur = (field) => () => {
    setTouched((prev) => ({ ...prev, [field]: true }));
    setErrors((prev) => ({ ...prev, [field]: validateLibrary(payload())[field] }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const validation = validateLibrary(payload());
    setErrors(validation);
    setTouched(Object.fromEntries(Object.keys(EMPTY).map((key) => [key, true])));
    if (Object.keys(validation).length) return;

    setBusy(true);
    setFormError(null);
    try {
      if (isEdit) {
        const result = await api.libraries.update(id, payload());
        toast.show(result.message);
        navigate(`/libraries/${id}`);
      } else {
        const result = await api.libraries.create(payload());
        toast.show(result.message);
        navigate('/my/libraries');
      }
    } catch (error) {
      setErrors(error.fieldErrors);
      if (!Object.keys(error.fieldErrors).length) setFormError(error);
    } finally {
      setBusy(false);
    }
  };

  if (meta.loading || existing.loading) return <Spinner />;
  if (meta.error || existing.error) return <ErrorMessage error={meta.error ?? existing.error} />;

  const { ecosystems } = meta.data;
  const canSubmit = !busy && (isEdit || acceptRules);

  return (
    <div className="mx-auto max-w-4xl">
      <Breadcrumbs
        items={[
          { label: 'Головна', to: '/' },
          { label: 'Мої бібліотеки', to: '/my/libraries' },
          { label: isEdit ? 'Редагування' : 'Нова бібліотека' },
        ]}
      />
      <h1 className="page-title">
        {isEdit ? `Редагування «${existing.data.name}»` : 'Додавання бібліотеки'}
      </h1>
      <p className="mt-1 text-sm text-slate-500">
        Після надсилання запис перевірить адміністратор. Посилання на GitHub перевіряється автоматично.
      </p>

      <form onSubmit={submit} noValidate className="card mt-6 grid gap-5 p-6 md:grid-cols-2">
        <Field id="name" label="Назва *" error={errors.name}>
          <input
            id="name"
            className={inputClass(errors.name)}
            value={form.name}
            onChange={set('name')}
            onBlur={blur('name')}
            maxLength={LIMITS.LIBRARY_NAME_MAX}
          />
        </Field>
        <Field id="ecosystemId" label="Мова програмування *" error={errors.ecosystemId}>
          <select
            id="ecosystemId"
            className={inputClass(errors.ecosystemId)}
            value={form.ecosystemId}
            onChange={set('ecosystemId')}
            onBlur={blur('ecosystemId')}
          >
            <option value="">Оберіть мову</option>
            {ecosystems.map((ecosystem) => (
              <option key={ecosystem.id} value={ecosystem.id}>
                {ecosystem.name} ({ecosystem.packageManager})
              </option>
            ))}
          </select>
        </Field>
        <Field id="version" label="Версія *" error={errors.version} hint="Формат SemVer, наприклад 1.2.3">
          <input
            id="version"
            className={inputClass(errors.version)}
            value={form.version}
            onChange={set('version')}
            onBlur={blur('version')}
            placeholder="1.0.0"
          />
        </Field>
        <Field id="license" label="Ліцензія *" error={errors.license}>
          <select
            id="license"
            className={inputClass(errors.license)}
            value={form.license}
            onChange={set('license')}
            onBlur={blur('license')}
          >
            <option value="">Оберіть ліцензію</option>
            {meta.data.licenses.map((license) => (
              <option key={license} value={license}>
                {license}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="packageName"
          label="Назва пакета"
          error={errors.packageName}
          hint="Якщо не вказано, буде утворена з назви"
        >
          <input
            id="packageName"
            className={inputClass(errors.packageName)}
            value={form.packageName}
            onChange={set('packageName')}
            onBlur={blur('packageName')}
            placeholder="наприклад, express"
          />
        </Field>
        <Field id="repositoryUrl" label="URL репозиторію *" error={errors.repositoryUrl}>
          <input
            id="repositoryUrl"
            type="url"
            className={inputClass(errors.repositoryUrl)}
            value={form.repositoryUrl}
            onChange={set('repositoryUrl')}
            onBlur={blur('repositoryUrl')}
            placeholder="https://github.com/owner/repository"
          />
        </Field>
        <Field id="description" label="Опис *" error={errors.description} className="md:col-span-2">
          <textarea
            id="description"
            rows={5}
            className={inputClass(errors.description)}
            value={form.description}
            onChange={set('description')}
            onBlur={blur('description')}
            maxLength={LIMITS.DESCRIPTION_MAX}
          />
          <p className="mt-1 text-right text-xs text-slate-400">
            {form.description.length} / {LIMITS.DESCRIPTION_MAX}
          </p>
        </Field>
        <Field
          id="tags"
          label="Теги"
          error={errors.tags}
          className="md:col-span-2"
          hint="Натисніть Enter, щоб додати тег з переліку"
        >
          <TagInput
            id="tags"
            value={form.tags}
            onChange={set('tags')}
            suggestions={meta.data.tags}
            invalid={Boolean(errors.tags)}
          />
        </Field>

        {isEdit ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 md:col-span-2">
            Зміни опублікованої бібліотеки передаються на повторну модерацію. До їх схвалення в каталозі
            відображатиметься поточна версія запису.
          </p>
        ) : (
          <label className="flex items-start gap-2 text-sm text-slate-700 md:col-span-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300"
              checked={acceptRules}
              onChange={(event) => setAcceptRules(event.target.checked)}
            />
            Я підтверджую, що ознайомився(-лася) з правилами додавання записів і що інформація є достовірною
          </label>
        )}

        {formError && (
          <div className="md:col-span-2">
            <ErrorMessage error={formError} />
          </div>
        )}

        <div className="flex flex-wrap gap-3 md:col-span-2">
          <button type="submit" className="btn btn-primary" disabled={!canSubmit}>
            {busy && <ButtonSpinner />}
            {isEdit ? 'Надіслати зміни' : 'Надіслати на модерацію'}
          </button>
          <Link to={isEdit ? `/libraries/${id}` : '/my/libraries'} className="btn btn-secondary">
            Скасувати
          </Link>
        </div>
      </form>
    </div>
  );
}
