/**
 * Сповіщення користувачів: запис у БД (дзвіночок у шапці застосунку)
 * та, за потреби, дублювання листом.
 * @module notifications/NotificationManager
 */
import { NotFoundError } from '../../common/errors.js';

const LATEST_LIMIT = 20;

/** @param {import('sequelize').Model} notification */
export const toNotificationDto = (notification) => ({
  id: notification.id,
  type: notification.type,
  title: notification.title,
  message: notification.message,
  libraryId: notification.libraryId ?? null,
  isRead: notification.isRead,
  createdAt: notification.createdAt,
});

export class NotificationManager {
  /**
   * @param {object} deps
   * @param {Record<string, import('sequelize').ModelStatic<any>>} deps.models
   * @param {import('../users/UserRepository.js').UserRepository} deps.userRepository
   * @param {import('../../integrations/MailClient.js').MailClient} deps.mailClient
   */
  constructor({ models, userRepository, mailClient }) {
    this.Notification = models.Notification;
    this.users = userRepository;
    this.mail = mailClient;
  }

  /**
   * Створює сповіщення та (опційно) надсилає лист.
   * @param {number} userId
   * @param {{type: string, title: string, message: string, libraryId?: number}} payload
   * @param {{email?: boolean, emailFooter?: string}} [options]
   */
  async notify(userId, payload, { email = false, emailFooter = '' } = {}) {
    const notification = await this.Notification.create({ userId, ...payload });
    if (email) {
      const user = await this.users.findById(userId);
      if (user && !user.isBlocked) {
        await this.mail.send({
          to: user.email,
          subject: `${payload.title} – Реєстр програмних бібліотек`,
          text: `Вітаємо, ${user.displayName}!\n\n${payload.message}${emailFooter}`,
        });
      }
    }
    return notification;
  }

  /**
   * Масове створення сповіщень (системні повідомлення адміністратора).
   * @param {number[]} userIds
   * @param {{type: string, title: string, message: string}} payload
   */
  broadcast(userIds, payload) {
    return this.Notification.bulkCreate(userIds.map((userId) => ({ userId, ...payload })));
  }

  /** Останні сповіщення та кількість непрочитаних. */
  async list(userId) {
    const [rows, unread] = await Promise.all([
      this.Notification.findAll({
        where: { userId },
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        limit: LATEST_LIMIT,
      }),
      this.unreadCount(userId),
    ]);
    return { items: rows.map(toNotificationDto), unread };
  }

  unreadCount(userId) {
    return this.Notification.count({ where: { userId, isRead: false } });
  }

  async markRead(userId, id) {
    const notification = await this.Notification.findOne({ where: { id, userId } });
    if (!notification) throw new NotFoundError('Сповіщення не знайдено');
    await notification.update({ isRead: true });
    return toNotificationDto(notification);
  }

  async markAllRead(userId) {
    const [updated] = await this.Notification.update({ isRead: true }, { where: { userId, isRead: false } });
    return { updated };
  }
}
