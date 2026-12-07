/**
 * Детальна сторінка бібліотеки (FR-10, FR-15 – FR-17, FR-24): опис, команда встановлення,
 * рейтинг, відгуки, закладки, порівняння; для автора – редагування та видалення.
 * @module pages/LibraryPage
 */
import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LIMITS, validateReview } from '@registry/shared';
import { api } from '../api/index.js';
import { Breadcrumbs } from '../components/Breadcrumbs.jsx';
import { InstallCommand } from '../components/InstallCommand.jsx';
import { CompareButton } from '../components/LibraryCard.jsx';
import { ConfirmModal } from '../components/Modal.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { StarRating } from '../components/StarRating.jsx';
import {
  ButtonSpinner,
  EmptyState,
  ErrorMessage,
  Spinner,
  StatusBadge,
  VerifiedBadge,
} from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useAsync } from '../hooks/useAsync.js';
import { countLabel, formatDate, formatRating } from '../utils/format.js';

function ReviewForm({ library, myReview, onSaved }) {
  const toast = useToast();
  const [rating, setRating] = useState(myReview?.rating ?? 0);
  const [text, setText] = useState(myReview?.text ?? '');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const validation = validateReview({ rating, text });
    setErrors(validation);
    if (Object.keys(validation).length) return;
    setBusy(true);
    try {
      const result = await api.libraries.rate(library.id, { rating, text });
      toast.show(result.created ? 'Дякуємо! Відгук опубліковано' : 'Вашу оцінку оновлено');
      onSaved(result);
    } catch (error) {
      setErrors({
        ...error.fieldErrors,
        form: Object.keys(error.fieldErrors).length ? undefined : error.message,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 p-5" id="review-form" noValidate>
      <h3 className="font-semibold text-slate-900">{myReview ? 'Ваш відгук' : 'Залишити відгук'}</h3>
      <div>
        <StarRating value={rating} onChange={setRating} size="lg" label="Ваша оцінка" />
        {errors.rating && <p className="mt-1 text-xs text-red-600">{errors.rating}</p>}
      </div>
      <div>
        <label htmlFor="review-text" className="sr-only">
          Текст відгуку
        </label>
        <textarea
          id="review-text"
          rows={4}
          value={text}
          maxLength={LIMITS.REVIEW_MAX}
          onChange={(event) => setText(event.target.value)}
          placeholder="Поділіться досвідом використання (необов’язково)"
          className={`input ${errors.text ? 'input-error' : ''}`}
        />
        <div className="mt-1 flex justify-between text-xs">
          <span className="text-red-600">{errors.text}</span>
          <span className="text-slate-400">
            {text.length} / {LIMITS.REVIEW_MAX}
          </span>
        </div>
      </div>
      {errors.form && <p className="text-sm text-red-600">{errors.form}</p>}
      <button type="submit" className="btn btn-primary self-start" disabled={busy}>
        {busy && <ButtonSpinner />}
        {myReview ? 'Оновити відгук' : 'Надіслати відгук'}
      </button>
    </form>
  );
}

function Reviews({ libraryId, version }) {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    () => api.libraries.reviews(libraryId, page),
    [libraryId, page, version],
  );
  if (loading && !data) return <Spinner label="Завантаження відгуків…" />;
  if (error) return <ErrorMessage error={error} onRetry={reload} />;
  if (!data.items.length) {
    return <EmptyState title="Відгуків ще немає" description="Станьте першим, хто оцінить цю бібліотеку." />;
  }
  return (
    <div>
      <ul className="flex flex-col gap-3">
        {data.items.map((review) => (
          <li key={review.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-slate-800">{review.author?.displayName}</span>
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <StarRating value={review.rating} size="sm" />
                {formatDate(review.updatedAt)}
                {review.isEdited && ' (змінено)'}
              </span>
            </div>
            {review.text && <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{review.text}</p>}
          </li>
        ))}
      </ul>
      <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
    </div>
  );
}

export default function LibraryPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const toast = useToast();
  const formRef = useRef(null);
  const [reviewsVersion, setReviewsVersion] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const {
    data: library,
    loading,
    error,
    reload,
    setData,
  } = useAsync(() => api.libraries.get(id), [id, user?.id]);

  if (loading && !library) return <Spinner />;
  if (error) {
    return error.status === 404 ? (
      <EmptyState
        title="Бібліотеку не знайдено"
        description="Можливо, запис видалено або він ще проходить модерацію."
        action={
          <Link to="/catalog" className="btn btn-secondary">
            До каталогу
          </Link>
        }
      />
    ) : (
      <ErrorMessage error={error} onRetry={reload} />
    );
  }

  const viewer = library.viewer ?? {};
  const isOwner = Boolean(viewer.isOwner);

  const toggleBookmark = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: `/libraries/${id}` } });
      return;
    }
    const saved = viewer.isBookmarked;
    try {
      if (saved) await api.bookmarks.remove(library.id);
      else await api.bookmarks.add(library.id);
      setData((prev) => ({ ...prev, viewer: { ...prev.viewer, isBookmarked: !saved } }));
      toast.show(saved ? 'Видалено зі збережених' : 'Додано до збережених');
    } catch (err) {
      toast.show(err.message, 'error');
    }
  };

  const handleReviewSaved = (result) => {
    setData((prev) => ({
      ...prev,
      ratingAvg: result.rating.avg,
      reviewsCount: result.rating.count,
      viewer: { ...prev.viewer, myReview: result.review },
    }));
    setReviewsVersion((v) => v + 1);
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.libraries.remove(library.id);
      toast.show('Бібліотеку видалено');
      navigate('/my/libraries');
    } catch (err) {
      toast.show(err.message, 'error');
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  const canReview = isAuthenticated && !isOwner && library.status === 'published';

  return (
    <div>
      <Breadcrumbs
        items={[{ label: 'Головна', to: '/' }, { label: 'Каталог', to: '/catalog' }, { label: library.name }]}
      />

      {library.status !== 'published' && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <StatusBadge status={library.status} />
          {library.status === 'rejected'
            ? `Причина відхилення: ${library.rejectionReason}`
            : 'Запис бачите лише ви та адміністратор, доки його не буде опубліковано.'}
        </div>
      )}
      {viewer.pendingUpdateId && (
        <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Запропоновані вами зміни очікують модерації. Поки їх не схвалено, відображається поточна версія.
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="card p-6">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-bold text-slate-900">{library.name}</h1>
              <VerifiedBadge verified={library.isVerified} />
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-sm text-slate-600">
                v{library.version}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {library.ecosystem?.name} · {library.license} · автор запису {library.owner?.displayName}
            </p>
            <p className="mt-4 whitespace-pre-line leading-relaxed text-slate-700">{library.description}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {library.tags.map((tag) => (
                <Link key={tag} to={`/catalog?tags=${tag}`} className="chip hover:bg-brand-100">
                  #{tag}
                </Link>
              ))}
            </div>
            <a
              href={library.repositoryUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link mt-4 inline-flex items-center gap-1 text-sm"
            >
              Репозиторій ↗ <span className="font-normal text-slate-400">{library.repositoryUrl}</span>
            </a>
            <div className="mt-5">
              <InstallCommand
                command={library.installCommand}
                packageManager={library.ecosystem?.packageManager}
              />
            </div>
          </section>

          <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
            <h2 id="reviews-title" className="text-xl font-semibold text-slate-900">
              Відгуки ({library.reviewsCount})
            </h2>
            {canReview && (
              <div ref={formRef}>
                <ReviewForm
                  key={viewer.myReview?.id ?? 'new'}
                  library={library}
                  myReview={viewer.myReview}
                  onSaved={handleReviewSaved}
                />
              </div>
            )}
            {!isAuthenticated && (
              <p className="text-sm text-slate-500">
                <Link to="/login" state={{ from: `/libraries/${id}` }} className="link">
                  Увійдіть
                </Link>
                , щоб оцінити бібліотеку та залишити відгук.
              </p>
            )}
            {library.status === 'published' && <Reviews libraryId={library.id} version={reviewsVersion} />}
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <div className="card p-5 text-center">
            <p className="text-5xl font-bold text-slate-900">{formatRating(library.ratingAvg)}</p>
            <div className="mt-2">
              <StarRating value={library.ratingAvg} size="lg" />
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {countLabel(library.reviewsCount, ['відгук', 'відгуки', 'відгуків'])}
            </p>
            <div className="mt-4 flex flex-col gap-2">
              {canReview && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => formRef.current?.scrollIntoView({ behavior: 'smooth' })}
                >
                  {viewer.myReview ? 'Змінити відгук' : 'Додати відгук'}
                </button>
              )}
              {library.status === 'published' && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={toggleBookmark}
                    aria-pressed={Boolean(viewer.isBookmarked)}
                  >
                    {viewer.isBookmarked ? '★ У збережених' : '☆ Зберегти в обрані'}
                  </button>
                  <CompareButton library={library} className="py-2 text-sm" />
                </>
              )}
            </div>
          </div>

          <dl className="card divide-y divide-slate-100 text-sm">
            {[
              ['Мова', library.ecosystem?.name],
              ['Менеджер пакетів', library.ecosystem?.packageManager],
              ['Пакет', library.packageName],
              ['Ліцензія', library.license],
              ['Опубліковано', formatDate(library.publishedAt)],
              ['Оновлено', formatDate(library.updatedAt)],
            ].map(([term, value]) => (
              <div key={term} className="flex justify-between gap-3 px-5 py-2.5">
                <dt className="text-slate-500">{term}</dt>
                <dd className="truncate text-right font-medium text-slate-800" title={value}>
                  {value ?? '–'}
                </dd>
              </div>
            ))}
          </dl>

          {isOwner && (
            <div className="card flex flex-col gap-2 p-5">
              <p className="text-sm font-semibold text-slate-700">Керування записом</p>
              <Link to={`/libraries/${library.id}/edit`} className="btn btn-secondary">
                Редагувати
              </Link>
              <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
                Видалити
              </button>
            </div>
          )}
        </aside>
      </div>

      <ConfirmModal
        open={confirmDelete}
        title="Видалити бібліотеку?"
        message={`Запис «${library.name}» буде вилучено з каталогу разом з відкритими заявками на модерацію.`}
        confirmLabel="Видалити"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
