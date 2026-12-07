/**
 * Доступ до даних бібліотек (таблиці libraries, library_tags).
 * @module libraries/LibraryRepository
 */
import { Op, fn, col, where as sqlWhere } from 'sequelize';
import { LIBRARY_STATUS } from '@registry/shared';

export class LibraryRepository {
  /** @param {Record<string, import('sequelize').ModelStatic<any>>} models */
  constructor({ Library, Ecosystem, Tag, User, Review }) {
    this.Library = Library;
    this.Ecosystem = Ecosystem;
    this.Tag = Tag;
    this.User = User;
    this.Review = Review;
  }

  /** Стандартний набір пов'язаних даних для відображення картки бібліотеки. */
  includes() {
    return [
      { model: this.Ecosystem, as: 'ecosystem' },
      { model: this.Tag, as: 'tags', through: { attributes: [] } },
      { model: this.User, as: 'owner', attributes: ['id', 'displayName'] },
    ];
  }

  /**
   * @param {number} id
   * @param {{paranoid?: boolean, transaction?: import('sequelize').Transaction}} [options]
   *   paranoid: false – включно з логічно видаленими записами
   */
  findById(id, { paranoid = true, transaction } = {}) {
    return this.Library.findByPk(id, { include: this.includes(), paranoid, transaction });
  }

  /**
   * Завантажує бібліотеки за списком ідентифікаторів, зберігаючи порядок списку
   * (потрібно після пошуку, де порядок визначено релевантністю).
   * @param {number[]} ids
   */
  async findByIdsOrdered(ids) {
    if (!ids.length) return [];
    const rows = await this.Library.findAll({ where: { id: ids }, include: this.includes() });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }

  /**
   * Шукає активний запис із тією ж назвою пакета в екосистемі (без урахування регістру).
   * Відхилені записи дублікатом не вважаються.
   */
  findDuplicate({ ecosystemId, packageName, excludeId }) {
    const conditions = {
      ecosystemId,
      status: { [Op.ne]: LIBRARY_STATUS.REJECTED },
      [Op.and]: [sqlWhere(fn('lower', col('package_name')), packageName.toLowerCase())],
    };
    if (excludeId) conditions.id = { [Op.ne]: excludeId };
    return this.Library.findOne({ where: conditions });
  }

  create(data, transaction) {
    return this.Library.create(data, { transaction });
  }

  /**
   * Бібліотеки автора (усі статуси, крім видалених).
   * @param {number} ownerId
   * @param {string} [status]
   */
  findByOwner(ownerId, status) {
    const conditions = { ownerId };
    if (status) conditions.status = status;
    return this.Library.findAll({
      where: conditions,
      include: this.includes(),
      order: [['updatedAt', 'DESC']],
    });
  }

  /**
   * Кількість бібліотек автора в розрізі статусів.
   * @param {number} ownerId
   * @returns {Promise<Record<string, number>>}
   */
  async countByOwnerStatus(ownerId) {
    const rows = await this.Library.count({ where: { ownerId }, group: ['status'] });
    const counts = Object.fromEntries(Object.values(LIBRARY_STATUS).map((s) => [s, 0]));
    rows.forEach((row) => {
      counts[row.status] = Number(row.count);
    });
    counts.all = Object.values(LIBRARY_STATUS).reduce((sum, s) => sum + counts[s], 0);
    return counts;
  }

  /** Середній рейтинг опублікованих бібліотек автора, що мають хоча б одну оцінку. */
  async averageOwnRating(ownerId) {
    const row = await this.Library.findOne({
      attributes: [[fn('AVG', col('rating_avg')), 'avg']],
      where: { ownerId, status: LIBRARY_STATUS.PUBLISHED, reviewsCount: { [Op.gt]: 0 } },
      raw: true,
    });
    return row?.avg ? Math.round(Number(row.avg) * 100) / 100 : 0;
  }

  /**
   * Опубліковані бібліотеки без активності: не оновлювались і не отримували
   * відгуків з указаної дати.
   * @param {Date} since
   */
  async findStale(since) {
    const active = await this.Review.findAll({
      attributes: ['libraryId'],
      where: { createdAt: { [Op.gte]: since } },
      group: ['libraryId'],
      raw: true,
    });
    const activeIds = active.map((row) => row.libraryId);
    const conditions = { status: LIBRARY_STATUS.PUBLISHED, updatedAt: { [Op.lt]: since } };
    if (activeIds.length) conditions.id = { [Op.notIn]: activeIds };
    return this.Library.findAll({ where: conditions, attributes: ['id', 'name'], order: [['name', 'ASC']] });
  }

  /** Масова зміна статусу. */
  updateStatus(ids, status) {
    return this.Library.update({ status }, { where: { id: ids } });
  }
}
