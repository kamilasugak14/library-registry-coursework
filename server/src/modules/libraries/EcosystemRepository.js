/**
 * Доступ до переліку мов програмування / екосистем.
 * @module libraries/EcosystemRepository
 */
export class EcosystemRepository {
  /** @param {Record<string, import('sequelize').ModelStatic<any>>} models */
  constructor({ Ecosystem, Library }) {
    this.Ecosystem = Ecosystem;
    this.Library = Library;
  }

  list() {
    return this.Ecosystem.findAll({ order: [['name', 'ASC']] });
  }

  findById(id) {
    return this.Ecosystem.findByPk(id);
  }

  findByName(name) {
    return this.Ecosystem.findOne({ where: { name } });
  }

  create(data) {
    return this.Ecosystem.create(data);
  }

  /** Кількість бібліотек (включно з видаленими) для кожної екосистеми. */
  async usageCounts() {
    const rows = await this.Library.count({ group: ['ecosystemId'], paranoid: false });
    return new Map(rows.map((row) => [row.ecosystemId, Number(row.count)]));
  }
}
