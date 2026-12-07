/**
 * HTTP-обробники сповіщень.
 * @module notifications/NotificationController
 */
import { idParams } from '../../common/joi.js';

const TAG = 'Сповіщення';

export class NotificationController {
  /** @param {import('./NotificationManager.js').NotificationManager} notificationManager */
  constructor(notificationManager) {
    this.manager = notificationManager;
  }

  list = async (req, res) => {
    res.json(await this.manager.list(req.user.id));
  };

  unreadCount = async (req, res) => {
    res.json({ unread: await this.manager.unreadCount(req.user.id) });
  };

  markRead = async (req, res) => {
    res.json(await this.manager.markRead(req.user.id, req.params.id));
  };

  markAllRead = async (req, res) => {
    res.json(await this.manager.markAllRead(req.user.id));
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/notifications',
        tag: TAG,
        summary: 'Останні сповіщення та кількість непрочитаних',
        auth: true,
        responses: { 200: 'Сповіщення' },
        handler: this.list,
      },
      {
        method: 'get',
        path: '/notifications/unread-count',
        tag: TAG,
        summary: 'Лічильник непрочитаних сповіщень',
        auth: true,
        responses: { 200: 'Кількість непрочитаних' },
        handler: this.unreadCount,
      },
      {
        method: 'post',
        path: '/notifications/read-all',
        tag: TAG,
        summary: 'Позначити всі сповіщення як прочитані',
        auth: true,
        responses: { 200: 'Кількість оновлених' },
        handler: this.markAllRead,
      },
      {
        method: 'patch',
        path: '/notifications/:id/read',
        tag: TAG,
        summary: 'Позначити сповіщення як прочитане',
        auth: true,
        validate: { params: idParams },
        responses: { 200: 'Сповіщення', 404: 'Не знайдено' },
        handler: this.markRead,
      },
    ];
  }
}
