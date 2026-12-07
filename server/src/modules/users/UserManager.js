/**
 * Особистий кабінет: профіль, статистика активності, зміна пароля, налаштування сповіщень.
 * @module users/UserManager
 */
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors.js';
import { toUserDto } from '../../common/http.js';

export class UserManager {
  /**
   * @param {object} deps
   * @param {import('./UserRepository.js').UserRepository} deps.userRepository
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} deps.libraryRepository
   * @param {import('../reviews/ReviewRepository.js').ReviewRepository} deps.reviewRepository
   * @param {import('../bookmarks/BookmarkRepository.js').BookmarkRepository} deps.bookmarkRepository
   * @param {import('../auth/PasswordHasher.js').PasswordHasher} deps.passwordHasher
   * @param {import('../auth/TokenService.js').TokenService} deps.tokenService
   * @param {import('../admin/AuditLogger.js').AuditLogger} deps.auditLogger
   */
  constructor(deps) {
    this.users = deps.userRepository;
    this.libraries = deps.libraryRepository;
    this.reviews = deps.reviewRepository;
    this.bookmarks = deps.bookmarkRepository;
    this.hasher = deps.passwordHasher;
    this.tokens = deps.tokenService;
    this.audit = deps.auditLogger;
  }

  /** Профіль зі статистикою активності користувача. */
  async getProfile(actor) {
    const user = await this.users.findById(actor.id);
    if (!user) throw new NotFoundError('Користувача не знайдено');
    const [libraries, reviewsCount, bookmarksCount, averageRating] = await Promise.all([
      this.libraries.countByOwnerStatus(actor.id),
      this.reviews.countByUser(actor.id),
      this.bookmarks.countForUser(actor.id),
      this.libraries.averageOwnRating(actor.id),
    ]);
    return {
      user: toUserDto(user),
      stats: { libraries, reviewsCount, bookmarksCount, averageRating },
    };
  }

  /** Зміна відображуваного імені та/або e-mail. */
  async updateProfile(actor, { displayName, email }) {
    const user = await this.users.findById(actor.id);
    const patch = {};
    if (displayName !== undefined) patch.displayName = displayName.trim();
    if (email !== undefined && email !== user.email) {
      const normalized = email.trim().toLowerCase();
      if (await this.users.findByEmail(normalized)) {
        throw new ConflictError('Ця електронна пошта вже використовується іншим акаунтом');
      }
      patch.email = normalized;
    }
    await user.update(patch);
    await this.audit.log({
      userId: user.id,
      action: 'user.profile_update',
      entityType: 'user',
      entityId: user.id,
      details: { fields: Object.keys(patch) },
      ip: actor.ip,
    });
    return toUserDto(user);
  }

  /**
   * Зміна пароля з перевіркою поточного. Усі попередні сесії анулюються,
   * а поточному клієнту видається новий токен.
   */
  async changePassword(actor, { currentPassword, newPassword }) {
    const user = await this.users.findByIdWithPassword(actor.id);
    if (!(await this.hasher.compare(currentPassword, user.passwordHash))) {
      throw ValidationError.field('currentPassword', 'Поточний пароль введено неправильно');
    }
    if (currentPassword === newPassword) {
      throw ValidationError.field('newPassword', 'Новий пароль має відрізнятися від поточного');
    }
    await user.update({
      passwordHash: await this.hasher.hash(newPassword),
      tokenVersion: user.tokenVersion + 1,
    });
    await this.audit.log({
      userId: user.id,
      action: 'user.password_change',
      entityType: 'user',
      entityId: user.id,
      ip: actor.ip,
    });
    return this.tokens.issue(user);
  }

  /** Налаштування підписки на листи про нові відгуки. */
  async updatePreferences(actor, { notifyReviews }) {
    const user = await this.users.findById(actor.id);
    await user.update({ notifyReviews });
    return toUserDto(user);
  }

  /**
   * Відписка від листів про нові відгуки в один клік (за токеном із листа).
   * @param {string} token
   */
  async unsubscribe(token) {
    const userId = this.tokens.verifyPurposeToken(token, 'unsubscribe');
    if (!userId) throw new ValidationError('Посилання для відписки недійсне');
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundError('Користувача не знайдено');
    await user.update({ notifyReviews: false });
  }
}
