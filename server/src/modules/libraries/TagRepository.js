import { fn, col } from 'sequelize';

/**
 * Доступ до переліку дозволених тегів.
 * @module libraries/TagRepository
 */
export class TagRepository {
  /** @param {Record<string, import('sequelize').ModelStatic<any>>} models */
  constructor({ Tag, LibraryTag }) {
    this.Tag = Tag;
    this.LibraryTag = LibraryTag;
  }

  list() {
    return this.Tag.findAll({ order: [['name', 'ASC']] });
  }

  findById(id) {
    return this.Tag.findByPk(id);
  }

  /**
   * @param {string[]} names нормалізовані назви тегів
   * @param {import('sequelize').Transaction} [transaction]
   */
  findByNames(names, transaction) {
    if (!names.length) return Promise.resolve([]);
    return this.Tag.findAll({ where: { name: names }, transaction });
  }

  findByName(name) {
    return this.Tag.findOne({ where: { name } });
  }

  create(name) {
    return this.Tag.create({ name });
  }

  /** Кількість бібліотек для кожного тегу. */
  async usageCounts() {
    const rows = await this.LibraryTag.findAll({
      attributes: ['tagId', [fn('COUNT', col('library_id')), 'count']],
      group: ['tagId'],
      raw: true,
    });
    return new Map(rows.map((row) => [row.tagId, Number(row.count)]));
  }

  /**
   * Підрахунок бібліотек за тегами серед переданих ідентифікаторів (для фасетів пошуку).
   * @param {number[]} libraryIds
   * @returns {Promise<Map<number, number>>}
   */
  async countForLibraries(libraryIds) {
    if (!libraryIds.length) return new Map();
    const rows = await this.LibraryTag.findAll({
      attributes: ['tagId', [fn('COUNT', col('library_id')), 'count']],
      where: { libraryId: libraryIds },
      group: ['tagId'],
      raw: true,
    });
    return new Map(rows.map((row) => [row.tagId, Number(row.count)]));
  }

  /** Видаляє тег разом із його зв'язками з бібліотеками. */
  async remove(tag) {
    await this.LibraryTag.destroy({ where: { tagId: tag.id } });
    await tag.destroy();
  }
}
