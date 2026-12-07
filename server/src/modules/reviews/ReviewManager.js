/**
 * Бізнес-логіка оцінювання та відгуків (Rating Service).
 *
 * Середній рейтинг бібліотеки зберігається денормалізовано (libraries.rating_avg)
 * і перераховується агрегатним запитом AVG/COUNT в тій самій транзакції, що й зміна
 * відгуку. Перерахунок «з нуля» замість інкрементного оновлення виключає накопичення
 * похибок і розбіжностей при паралельних змінах.
 * @module reviews/ReviewManager
 */
import { LIBRARY_STATUS, NOTIFICATION_TYPE, ROLES } from '@registry/shared';
import { findForbiddenWords } from '../../common/contentFilter.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../../common/errors.js';
import { buildPage, parsePagination } from '../../common/pagination.js';
import { round2 } from '../libraries/library.mapper.js';

/** @param {import('sequelize').Model} review */
export const toReviewDto = (review) => ({
  id: review.id,
  rating: review.rating,
  text: review.text ?? '',
  createdAt: review.createdAt,
  updatedAt: review.updatedAt,
  isEdited: new Date(review.updatedAt) - new Date(review.createdAt) > 1000,
  author: review.author ? { id: review.author.id, displayName: review.author.displayName } : null,
  library: review.library ? { id: review.library.id, name: review.library.name } : undefined,
});

export class ReviewManager {
  /**
   * @param {object} deps
   * @param {import('./ReviewRepository.js').ReviewRepository} deps.reviewRepository
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} deps.libraryRepository
   * @param {import('../users/UserRepository.js').UserRepository} deps.userRepository
   * @param {import('../notifications/NotificationManager.js').NotificationManager} deps.notificationManager
   * @param {import('../auth/TokenService.js').TokenService} deps.tokenService
   * @param {import('../admin/AuditLogger.js').AuditLogger} deps.auditLogger
   * @param {import('../../common/TtlCache.js').TtlCache} deps.cache
   * @param {import('sequelize').Sequelize} deps.sequelize
   * @param {object} deps.config
   */
  constructor(deps) {
    this.reviews = deps.reviewRepository;
    this.libraries = deps.libraryRepository;
    this.users = deps.userRepository;
    this.notifications = deps.notificationManager;
    this.tokens = deps.tokenService;
    this.audit = deps.auditLogger;
    this.cache = deps.cache;
    this.sequelize = deps.sequelize;
    this.config = deps.config;
  }

  /** Відхиляє текст із забороненою лексикою. */
  assertClean(text) {
    const found = findForbiddenWords(text, this.config.forbiddenWords ?? undefined);
    if (found.length) {
      throw ValidationError.field('text', 'Відгук містить заборонену лексику або рекламу');
    }
  }

  /**
   * Перераховує середній рейтинг і кількість відгуків бібліотеки.
   * Позначка часу оновлення бібліотеки не змінюється (silent), бо змінилися не її дані.
   */
  async recalculate(library, transaction) {
    const { avg, count } = await this.reviews.aggregate(library.id, transaction);
    await library.update({ ratingAvg: round2(avg), reviewsCount: count }, { transaction, silent: true });
    return { avg: round2(avg), count };
  }

  /**
   * Створює або замінює оцінку/відгук користувача.
   * @param {{id: number, displayName: string, ip: string}} actor
   * @param {number} libraryId
   * @param {{rating: number, text?: string}} data
   */
  async upsert(actor, libraryId, { rating, text }) {
    const library = await this.libraries.findById(libraryId);
    if (!library || library.status !== LIBRARY_STATUS.PUBLISHED) {
      throw new NotFoundError('Бібліотеку не знайдено');
    }
    if (library.ownerId === actor.id) {
      throw new ForbiddenError('Автор не може оцінювати власну бібліотеку');
    }
    this.assertClean(text);

    const result = await this.sequelize.transaction(async (transaction) => {
      const existing = await this.reviews.findByLibraryAndUser(libraryId, actor.id, transaction);
      const review = existing
        ? await existing.update({ rating, text: text || null }, { transaction })
        : await this.reviews.create({ libraryId, userId: actor.id, rating, text: text || null }, transaction);
      const summary = await this.recalculate(library, transaction);
      return { review, created: !existing, summary };
    });

    this.cache.clear();
    if (result.created) await this.notifyOwner(library, actor, rating);
    await this.audit.log({
      userId: actor.id,
      action: result.created ? 'review.create' : 'review.update',
      entityType: 'review',
      entityId: result.review.id,
      details: { libraryId, rating },
      ip: actor.ip,
    });
    return {
      created: result.created,
      review: toReviewDto(await this.reviews.findById(result.review.id)),
      rating: result.summary,
    };
  }

  /** Сповіщає автора бібліотеки про новий відгук (та листом, якщо він підписаний). */
  async notifyOwner(library, actor, rating) {
    const owner = await this.users.findById(library.ownerId);
    if (!owner) return;
    const unsubscribeLink = `${this.config.clientUrl}/unsubscribe?token=${this.tokens.issuePurposeToken(owner.id, 'unsubscribe')}`;
    await this.notifications.notify(
      owner.id,
      {
        type: NOTIFICATION_TYPE.NEW_REVIEW,
        title: 'Новий відгук',
        message: `Новий відгук від ${actor.displayName} до бібліотеки «${library.name}»: оцінка ${rating}/5.`,
        libraryId: library.id,
      },
      {
        email: owner.notifyReviews,
        emailFooter: `\n\nВідписатися від листів про нові відгуки: ${unsubscribeLink}`,
      },
    );
  }

  /** Редагування власного відгуку. */
  async update(actor, reviewId, { rating, text }) {
    const review = await this.reviews.findById(reviewId);
    if (!review) throw new NotFoundError('Відгук не знайдено');
    if (review.userId !== actor.id) throw new ForbiddenError('Редагувати можна лише власні відгуки');
    this.assertClean(text);

    const library = await this.libraries.findById(review.libraryId);
    if (!library) throw new NotFoundError('Бібліотеку не знайдено');
    const summary = await this.sequelize.transaction(async (transaction) => {
      await review.update({ rating, text: text || null }, { transaction });
      return this.recalculate(library, transaction);
    });
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'review.update',
      entityType: 'review',
      entityId: review.id,
      details: { libraryId: library.id, rating },
      ip: actor.ip,
    });
    return { review: toReviewDto(await this.reviews.findById(review.id)), rating: summary };
  }

  /** Видалення відгуку: автор відгуку або адміністратор. */
  async remove(actor, reviewId) {
    const review = await this.reviews.findById(reviewId);
    if (!review) throw new NotFoundError('Відгук не знайдено');
    if (review.userId !== actor.id && actor.role !== ROLES.ADMIN) {
      throw new ForbiddenError('Видаляти можна лише власні відгуки');
    }
    const library = await this.libraries.findById(review.libraryId, { paranoid: false });
    const summary = await this.sequelize.transaction(async (transaction) => {
      await review.destroy({ transaction });
      return library ? this.recalculate(library, transaction) : null;
    });
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'review.delete',
      entityType: 'review',
      entityId: review.id,
      details: { libraryId: review.libraryId },
      ip: actor.ip,
    });
    return { rating: summary };
  }

  /** Стрічка відгуків бібліотеки (сторінки кешуються до наступної зміни відгуків або каталогу). */
  async listForLibrary(libraryId, query) {
    const pagination = parsePagination(query);
    return this.cache.wrap(`reviews:${libraryId}:${pagination.page}:${pagination.limit}`, async () => {
      const library = await this.libraries.findById(libraryId);
      if (!library || library.status !== LIBRARY_STATUS.PUBLISHED) {
        throw new NotFoundError('Бібліотеку не знайдено');
      }
      const { rows, count } = await this.reviews.listForLibrary(libraryId, pagination);
      return buildPage(rows.map(toReviewDto), count, pagination);
    });
  }

  /** Відгуки поточного користувача. */
  async listMine(actor) {
    const rows = await this.reviews.listByUser(actor.id);
    return { items: rows.map(toReviewDto) };
  }
}
