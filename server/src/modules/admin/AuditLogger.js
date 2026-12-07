/**
 * Журнал дій користувачів (аудит).
 * Запис події ніколи не перериває основну операцію: збій журналювання лише логується.
 * @module admin/AuditLogger
 */
import { Op } from 'sequelize';
import { buildPage, parsePagination } from '../../common/pagination.js';
import { containsInsensitive, dateRange } from '../../common/sql.js';

export class AuditLogger {
  /**
   * @param {{models: Record<string, import('sequelize').ModelStatic<any>>, logger: import('winston').Logger}} deps
   */
  constructor({ models, logger }) {
    this.AuditLog = models.AuditLog;
    this.User = models.User;
    this.logger = logger;
  }

  /**
   * Фіксує подію.
   * @param {{userId?: number|null, action: string, entityType?: string, entityId?: number,
   *          details?: object, ip?: string}} event
   */
  async log({ userId = null, action, entityType = null, entityId = null, details = null, ip = null }) {
    try {
      await this.AuditLog.create({ userId, action, entityType, entityId, details, ip });
    } catch (error) {
      this.logger.error('Не вдалося записати подію аудиту', { action, message: error.message });
    }
  }

  /**
   * Перегляд журналу з фільтрами за типом дії, користувачем і періодом.
   * @param {{action?: string, userId?: number, user?: string, from?: string, to?: string,
   *          page?: number, limit?: number}} query
   */
  async list(query) {
    const pagination = parsePagination(query);
    const where = {};
    if (query.action) where.action = query.action;
    if (query.userId) where.userId = query.userId;
    if (query.user) {
      const users = await this.User.findAll({
        attributes: ['id'],
        where: {
          [Op.or]: [
            containsInsensitive('email', query.user),
            containsInsensitive('display_name', query.user),
          ],
        },
        raw: true,
      });
      where.userId = { [Op.in]: users.map((user) => user.id) };
    }
    const created = dateRange(query.from, query.to);
    if (created) where.createdAt = created;

    const { rows, count } = await this.AuditLog.findAndCountAll({
      where,
      include: [{ model: this.User, as: 'user', attributes: ['id', 'displayName', 'email'] }],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      offset: pagination.offset,
      limit: pagination.limit,
    });
    const items = rows.map((row) => ({
      id: row.id,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      details: row.details,
      ip: row.ip,
      createdAt: row.createdAt,
      user: row.user ? { id: row.user.id, displayName: row.user.displayName, email: row.user.email } : null,
    }));
    return buildPage(items, count, pagination);
  }
}
