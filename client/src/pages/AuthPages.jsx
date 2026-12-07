/**
 * Сторінки облікового запису: вхід, реєстрація, запит і встановлення нового пароля,
 * відписка від листів. Форми виконані центрованою карткою на нейтральному фоні.
 * @module pages/AuthPages
 */
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { validateDisplayName, validateEmail, validatePassword } from '@registry/shared';
import { api } from '../api/index.js';
import { PasswordStrength } from '../components/forms.jsx';
import { ButtonSpinner, Field, Spinner, inputClass } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function AuthCard({ title, subtitle, children }) {
  return (
    <div className="mx-auto mt-6 w-full max-w-md">
      <div className="card p-8">
        <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}

function FormError({ message }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      {message}
    </p>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', remember: false });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const validation = {
      email: validateEmail(form.email) ?? undefined,
      password: form.password ? undefined : 'Введіть пароль',
    };
    setErrors(validation);
    if (validation.email || validation.password) return;

    setBusy(true);
    setFormError('');
    try {
      const user = await login(form);
      const fallback = user.role === 'admin' ? '/admin/moderation' : '/catalog';
      navigate(location.state?.from ?? fallback, { replace: true });
    } catch (error) {
      setErrors({ email: ' ', password: ' ' });
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Вхід"
      subtitle={
        <>
          Немає облікового запису?{' '}
          <Link to="/register" className="link">
            Зареєструватися
          </Link>
        </>
      }
    >
      {location.state?.registered && (
        <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          Реєстрацію завершено. Увійдіть зі своїми даними.
        </p>
      )}
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field id="email" label="Електронна пошта" error={errors.email?.trim()}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className={inputClass(errors.email)}
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
          />
        </Field>
        <Field id="password" label="Пароль" error={errors.password?.trim()}>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className={inputClass(errors.password)}
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
          />
        </Field>
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300"
              checked={form.remember}
              onChange={(event) => setForm({ ...form, remember: event.target.checked })}
            />
            Запам’ятати мене
          </label>
          <Link to="/forgot-password" className="link">
            Забули пароль?
          </Link>
        </div>
        <FormError message={formError} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy && <ButtonSpinner />}
          Увійти
        </button>
      </form>
    </AuthCard>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({
    email: '',
    displayName: '',
    password: '',
    confirm: '',
    acceptTerms: false,
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const validate = (values) => ({
    email: validateEmail(values.email) ?? undefined,
    displayName: validateDisplayName(values.displayName) ?? undefined,
    password: validatePassword(values.password) ?? undefined,
    confirm: values.confirm && values.confirm !== values.password ? 'Паролі не збігаються' : undefined,
  });

  const change = (field) => (event) => {
    const value = field === 'acceptTerms' ? event.target.checked : event.target.value;
    const next = { ...form, [field]: value };
    setForm(next);
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: validate(next)[field] }));
  };

  const blur = (field) => () => {
    if (form[field]) setErrors((prev) => ({ ...prev, [field]: validate(form)[field] }));
  };

  const passwordsMatch = form.confirm.length > 0 && form.confirm === form.password;

  const submit = async (event) => {
    event.preventDefault();
    const validation = validate(form);
    if (!form.confirm) validation.confirm = 'Повторіть пароль';
    setErrors(validation);
    if (Object.values(validation).some(Boolean)) return;

    setBusy(true);
    setFormError('');
    try {
      const { email, displayName, password, acceptTerms } = form;
      await api.auth.register({ email, displayName, password, acceptTerms });
      toast.show('Обліковий запис створено');
      navigate('/login', { state: { registered: true } });
    } catch (error) {
      // Зайнятий e-mail показується біля поля, інші помилки сервера – над кнопкою
      if (error.status === 409) {
        setErrors({ email: error.message });
      } else {
        setErrors(error.fieldErrors);
        setFormError(Object.keys(error.fieldErrors).length ? '' : error.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Реєстрація"
      subtitle={
        <>
          Уже маєте акаунт?{' '}
          <Link to="/login" className="link">
            Увійти
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field id="email" label="Електронна пошта" error={errors.email}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className={inputClass(errors.email)}
            value={form.email}
            onChange={change('email')}
            onBlur={blur('email')}
          />
        </Field>
        <Field id="displayName" label="Відображуване ім’я" error={errors.displayName}>
          <input
            id="displayName"
            autoComplete="nickname"
            className={inputClass(errors.displayName)}
            value={form.displayName}
            onChange={change('displayName')}
            onBlur={blur('displayName')}
          />
        </Field>
        <Field id="password" label="Пароль" error={errors.password}>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            className={inputClass(errors.password)}
            value={form.password}
            onChange={change('password')}
            onBlur={blur('password')}
          />
          <PasswordStrength password={form.password} />
        </Field>
        <Field id="confirm" label="Підтвердження пароля" error={errors.confirm}>
          <input
            id="confirm"
            type="password"
            autoComplete="new-password"
            className={inputClass(errors.confirm)}
            value={form.confirm}
            onChange={change('confirm')}
            onBlur={blur('confirm')}
          />
          {passwordsMatch && (
            <span className="absolute right-3 top-2 text-emerald-600" aria-label="Паролі збігаються">
              ✓
            </span>
          )}
        </Field>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
            checked={form.acceptTerms}
            onChange={change('acceptTerms')}
          />
          Я погоджуюся з умовами використання сервісу та обробкою персональних даних
        </label>
        <FormError message={formError} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !form.acceptTerms}>
          {busy && <ButtonSpinner />}
          Зареєструватися
        </button>
      </form>
    </AuthCard>
  );
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const validation = validateEmail(email);
    setError(validation ?? '');
    if (validation) return;
    setBusy(true);
    try {
      const result = await api.auth.forgotPassword(email);
      setMessage(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Відновлення пароля"
      subtitle="Ми надішлемо посилання для встановлення нового пароля. Посилання дійсне 24 години."
    >
      {message ? (
        <div className="flex flex-col gap-4">
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
            {message}
          </p>
          <Link to="/login" className="btn btn-secondary">
            Повернутися до входу
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field id="email" label="Електронна пошта" error={error}>
            <input
              id="email"
              type="email"
              className={inputClass(error)}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy && <ButtonSpinner />}
            Надіслати посилання
          </button>
        </form>
      )}
    </AuthCard>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const validation = {
      password: validatePassword(password) ?? undefined,
      confirm: confirm !== password ? 'Паролі не збігаються' : undefined,
    };
    setErrors(validation);
    if (validation.password || validation.confirm) return;
    setBusy(true);
    try {
      await api.auth.resetPassword({ token, password });
      toast.show('Пароль змінено. Увійдіть з новим паролем');
      navigate('/login');
    } catch (error) {
      setErrors({ form: error.message, ...error.fieldErrors });
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthCard title="Посилання недійсне" subtitle="Запросіть нове посилання для відновлення пароля.">
        <Link to="/forgot-password" className="btn btn-primary w-full">
          Відновити пароль
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Новий пароль">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field id="password" label="Новий пароль" error={errors.password}>
          <input
            id="password"
            type="password"
            className={inputClass(errors.password)}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <PasswordStrength password={password} />
        </Field>
        <Field id="confirm" label="Підтвердження пароля" error={errors.confirm}>
          <input
            id="confirm"
            type="password"
            className={inputClass(errors.confirm)}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        <FormError message={errors.form} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy && <ButtonSpinner />}
          Зберегти пароль
        </button>
      </form>
    </AuthCard>
  );
}

export function UnsubscribePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ loading: true, message: '', ok: false });

  useEffect(() => {
    api.users
      .unsubscribe(params.get('token') ?? '')
      .then((result) => setState({ loading: false, message: result.message, ok: true }))
      .catch((error) => setState({ loading: false, message: error.message, ok: false }));
  }, [params]);

  if (state.loading) return <Spinner />;
  return (
    <AuthCard title={state.ok ? 'Підписку скасовано' : 'Не вдалося відписатися'} subtitle={state.message}>
      <Link to="/" className="btn btn-secondary w-full">
        На головну
      </Link>
    </AuthCard>
  );
}
