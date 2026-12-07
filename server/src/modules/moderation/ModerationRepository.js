/**
 * Доступ до заявок на модерацію.
 * @module moderation/ModerationRepository
 */
import { Op } from 'sequelize';
import { MODERATION_STATUS } from '@registry/shared';
import { containsInsensitive, dateRange } from '../../common/sql.js';

export class ModerationRepository {
  /**
   * @param {Record<string, import('sequelize').ModelStatic<any>>} models
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} libraryRepository
   */
  constructor({ ModerationRequest, Library, User }, libraryRepository) {
    this.ModerationRequest = ModerationRequest;
    this.Library = Library;
    this.User = User;
    this.libraryRepository = libraryRepository;
  }

  includes() {
    return [
      {
        model: this.Library,
        as: 'library',
        paranoid: false,
        include: this.libraryRepository.includes(),
      },
      { model: this.User, as: 'author', attributes: ['id', 'displayName', 'email'] },
      { model: this.User, as: 'reviewer', attributes: ['id', 'displayName'] },
    ];
  }

  create(data, transaction) {
    return this.ModerationRequest.create(data, { transaction });
  }

  findById(id) {
    return this.ModerationRequest.findByPk(id, { include: this.includes() });
  }

  /**
   * Відкрита заявка заданого типу для бібліотеки.
   * @param {number} libraryId
   * @param {'create'|'update'} type
   * @param {import('sequelize').Transaction} [transaction]
   */
  findPending(libraryId, type, transaction) {
    return this.ModerationRequest.findOne({
      where: { libraryId, type, status: MODERATION_STATUS.PENDING },
      transaction,
    });
  }

  /** Відкриті заявки для набору бібліотек. */
  findPendingForLibraries(libraryIds) {
    if (!libraryIds.length) return Promise.resolve([]);
    return this.ModerationRequest.findAll({
      where: { libraryId: libraryIds, status: MODERATION_STATUS.PENDING },
    });
  }

  /** Відкликає всі відкриті заявки бібліотеки (під час її видалення). */
  withdrawPendingForLibrary(libraryId, transaction) {
    return this.ModerationRequest.update(
      { status: MODERATION_STATUS.WITHDRAWN },
      { where: { libraryId, status: MODERATION_STATUS.PENDING }, transaction },
    );
  }

  /**
   * Черга модерації з фільтрами.
   * @param {{status?: 'pending'|'processed', type?: string, authorId?: number, author?: string,
   *          from?: string, to?: string, offset: number, limit: number}} filters
   */
  async list({ status = 'pending', type, authorId, author, from, to, offset, limit }) {
    const where = {
      status:
        status === 'pending'
          ? MODERATION_STATUS.PENDING
          : { [Op.notIn]: [MODERATION_STATUS.PENDING, MODERATION_STATUS.WITHDRAWN] },
    };
    if (type) where.type = type;
    if (authorId) where.authorId = authorId;
    // Пошук автора за фрагментом імені або e-mail
    if (author) {
      const authors = await this.User.findAll({
        attributes: ['id'],
        where: {
          [Op.or]: [containsInsensitive('email', author), containsInsensitive('display_name', author)],
        },
        raw: true,
      });
      where.authorId = { [Op.in]: authors.map((user) => user.id) };
    }
    const created = dateRange(from, to);
    if (created) where.createdAt = created;

    return this.ModerationRequest.findAndCountAll({
      where,
      include: this.includes(),
      // Нові заявки розглядаються в порядку надходження, оброблені показуються від найновіших
      order: [
        ['createdAt', status === 'pending' ? 'ASC' : 'DESC'],
        ['id', 'ASC'],
      ],
      offset,
      limit,
      distinct: true,
    });
  }

  /**
   * Статистика авторів заявок: скільки заявок подано й скільки схвалено.
   * @param {number[]} authorIds
   * @returns {Promise<Map<number, {total: number, approved: number, rejected: number}>>}
   */
  async authorStats(authorIds) {
    if (!authorIds.length) return new Map();
    const rows = await this.ModerationRequest.count({
      where: { authorId: authorIds },
      group: ['authorId', 'status'],
    });
    const stats = new Map(authorIds.map((id) => [id, { total: 0, approved: 0, rejected: 0 }]));
    rows.forEach(({ authorId, status, count }) => {
      const entry = stats.get(authorId);
      entry.total += Number(count);
      if (status === MODERATION_STATUS.APPROVED || status === MODERATION_STATUS.PARTIALLY_APPROVED) {
        entry.approved += Number(count);
      }
      if (status === MODERATION_STATUS.REJECTED) entry.rejected += Number(count);
    });
    return stats;
  }
}
