/**
 * Доступ до оцінок і відгуків.
 * @module reviews/ReviewRepository
 */
import { fn, col } from 'sequelize';

export class ReviewRepository {
  /** @param {Record<string, import('sequelize').ModelStatic<any>>} models */
  constructor({ Review, User, Library }) {
    this.Review = Review;
    this.User = User;
    this.Library = Library;
  }

  includes() {
    return [
      { model: this.User, as: 'author', attributes: ['id', 'displayName'] },
      { model: this.Library, as: 'library', attributes: ['id', 'name', 'status', 'ownerId'] },
    ];
  }

  findById(id, transaction) {
    return this.Review.findByPk(id, { include: this.includes(), transaction });
  }

  findByLibraryAndUser(libraryId, userId, transaction) {
    return this.Review.findOne({ where: { libraryId, userId }, transaction });
  }

  create(data, transaction) {
    return this.Review.create(data, { transaction });
  }

  /**
   * Відгуки бібліотеки, від найновіших.
   * @param {number} libraryId
   * @param {{offset: number, limit: number}} pagination
   */
  listForLibrary(libraryId, { offset, limit }) {
    return this.Review.findAndCountAll({
      where: { libraryId },
      include: [{ model: this.User, as: 'author', attributes: ['id', 'displayName'] }],
      order: [
        ['updatedAt', 'DESC'],
        ['id', 'DESC'],
      ],
      offset,
      limit,
    });
  }

  /** Усі відгуки користувача з назвами бібліотек. */
  listByUser(userId) {
    return this.Review.findAll({
      where: { userId },
      include: this.includes(),
      order: [['updatedAt', 'DESC']],
    });
  }

  countByUser(userId) {
    return this.Review.count({ where: { userId } });
  }

  /**
   * Агреговані показники оцінок бібліотеки.
   * @returns {Promise<{avg: number, count: number}>}
   */
  async aggregate(libraryId, transaction) {
    const row = await this.Review.findOne({
      attributes: [
        [fn('AVG', col('rating')), 'avg'],
        [fn('COUNT', col('id')), 'count'],
      ],
      where: { libraryId },
      raw: true,
      transaction,
    });
    return { avg: Number(row?.avg ?? 0), count: Number(row?.count ?? 0) };
  }
}
