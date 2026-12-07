import { Op } from 'sequelize';
import { containsInsensitive } from '../../common/sql.js';

/**
 * Доступ до даних користувачів.
 * @module users/UserRepository
 */
export class UserRepository {
  /** @param {Record<string, import('sequelize').ModelStatic<any>>} models */
  constructor({ User, Library }) {
    this.User = User;
    this.Library = Library;
  }

  findById(id, options = {}) {
    return this.User.findByPk(id, options);
  }

  /**
   * @param {string} email адреса в нижньому регістрі
   * @param {{withPassword?: boolean}} [options] чи включати хеш пароля
   */
  findByEmail(email, { withPassword = false } = {}) {
    const model = withPassword ? this.User.scope('withPassword') : this.User;
    return model.findOne({ where: { email } });
  }

  findByIdWithPassword(id) {
    return this.User.scope('withPassword').findByPk(id);
  }

  create(data, options = {}) {
    return this.User.create(data, options);
  }

  /**
   * Пошук користувачів для адміністративної панелі.
   * @param {{search?: string, role?: string, blocked?: boolean, offset: number, limit: number}} filters
   */
  async list({ search, role, blocked, offset, limit }) {
    const where = {};
    if (search) {
      where[Op.or] = [containsInsensitive('email', search), containsInsensitive('display_name', search)];
    }
    if (role) where.role = role;
    if (blocked !== undefined) where.isBlocked = blocked;

    const { rows, count } = await this.User.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      offset,
      limit,
    });
    const counts = await this.countLibrariesByOwners(rows.map((user) => user.id));
    return { rows, count, counts };
  }

  /**
   * Кількість (не видалених) бібліотек для кожного з переданих авторів.
   * @param {number[]} ownerIds
   * @returns {Promise<Map<number, number>>}
   */
  async countLibrariesByOwners(ownerIds) {
    if (!ownerIds.length) return new Map();
    const rows = await this.Library.count({
      where: { ownerId: ownerIds },
      group: ['ownerId'],
    });
    return new Map(rows.map((row) => [row.ownerId, Number(row.count)]));
  }

  /**
   * Активні (не заблоковані) користувачі – адресати системних повідомлень.
   * @param {number} [userId] якщо вказано, повертається лише цей користувач
   */
  findRecipients(userId) {
    const where = { isBlocked: false };
    if (userId) where.id = userId;
    return this.User.findAll({ where, attributes: ['id', 'email', 'displayName'] });
  }
}
