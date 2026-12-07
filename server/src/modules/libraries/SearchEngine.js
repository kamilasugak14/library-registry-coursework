/**
 * Пошуковий рушій каталогу: повнотекстовий пошук, фільтрація, сортування,
 * пагінація та підрахунок фасетів (кількості записів для кожного значення фільтра).
 *
 * Алгоритм обробки запиту:
 *  1) рядок пошуку розбивається на токени (послідовності літер і цифр, не більше 8);
 *  2) формується умова відбору: для PostgreSQL – tsvector @@ tsquery з префіксним
 *     збігом токенів (GIN-індекс libraries_search_idx), для SQLite – LIKE за кожним токеном;
 *  3) додаються фільтри (мова, ліцензія, мінімальний рейтинг, теги): усередині одного
 *     фільтра значення об'єднуються через АБО, між різними фільтрами – через І;
 *  4) спершу вибираються лише ідентифікатори поточної сторінки з потрібним порядком,
 *     потім за ними завантажуються повні записи зі зв'язками. Такий двокроковий підхід
 *     уникає некоректної пагінації при JOIN із тегами (зв'язок багато-до-багатьох).
 *  5) результат кешується в пам'яті (TtlCache) на короткий час.
 * @module libraries/SearchEngine
 */
import { Op, fn, col, literal } from 'sequelize';
import { LIBRARY_STATUS, SORT_OPTIONS } from '@registry/shared';
import { buildPage, parsePagination } from '../../common/pagination.js';
import { toLibraryDto } from './library.mapper.js';

const MAX_TOKENS = 8;
const RATING_STEPS = [4, 3, 2, 1];

export class SearchEngine {
  /**
   * @param {object} deps
   * @param {import('sequelize').Sequelize} deps.sequelize
   * @param {string} deps.dialect 'postgres' | 'sqlite'
   * @param {Record<string, import('sequelize').ModelStatic<any>>} deps.models
   * @param {import('./LibraryRepository.js').LibraryRepository} deps.libraryRepository
   * @param {import('./TagRepository.js').TagRepository} deps.tagRepository
   * @param {import('../../common/TtlCache.js').TtlCache} deps.cache
   */
  constructor({ sequelize, dialect, models, libraryRepository, tagRepository, cache }) {
    this.sequelize = sequelize;
    this.dialect = dialect;
    this.Library = models.Library;
    this.libraries = libraryRepository;
    this.tags = tagRepository;
    this.cache = cache;
  }

  /**
   * Виділяє пошукові токени: слова з літер (зокрема кирилиці) та цифр.
   * Токени не містять службових символів, тому безпечні для tsquery і LIKE.
   * @param {string} [query]
   * @returns {string[]}
   */
  static tokenize(query) {
    const tokens = (query ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    return [...new Set(tokens)].slice(0, MAX_TOKENS);
  }

  /**
   * Умова повнотекстового пошуку та вираз релевантності для поточної СУБД.
   * @param {string[]} tokens
   * @returns {{condition: object, relevance: object}}
   */
  buildTextCondition(tokens) {
    const q = (value) => this.sequelize.escape(value);
    const name = 'lower("Library"."name")';

    if (this.dialect === 'postgres') {
      const vector = `to_tsvector('simple', coalesce("Library"."search_text", ''))`;
      const query = `to_tsquery('simple', ${q(tokens.map((t) => `${t}:*`).join(' & '))})`;
      // ts_rank оцінює щільність збігів; збіг у назві додатково підвищує позицію
      const nameBoost = tokens.map((t) => `CASE WHEN ${name} LIKE ${q(`${t}%`)} THEN 0.5 ELSE 0 END`);
      return {
        condition: literal(`${vector} @@ ${query}`),
        relevance: literal(`(ts_rank(${vector}, ${query}) + ${nameBoost.join(' + ')})`),
      };
    }

    // SQLite: кожен токен має зустрічатися в назві або описі
    const text = '"Library"."search_text"';
    const condition = tokens.map((t) => `${text} LIKE ${q(`%${t}%`)}`).join(' AND ');
    const scores = tokens.map(
      (t) =>
        `(CASE WHEN ${name} = ${q(t)} THEN 10 WHEN ${name} LIKE ${q(`${t}%`)} THEN 6 ` +
        `WHEN ${name} LIKE ${q(`%${t}%`)} THEN 4 ELSE 0 END + ` +
        `CASE WHEN ${text} LIKE ${q(`%${t}%`)} THEN 1 ELSE 0 END)`,
    );
    return { condition: literal(`(${condition})`), relevance: literal(`(${scores.join(' + ')})`) };
  }

  /**
   * Формує умову WHERE з урахуванням тексту та фільтрів.
   * @param {object} params параметри пошуку
   * @param {{skipText?: boolean}} [options]
   * @returns {{where: object, relevance: object|null}}
   */
  buildWhere({ q, ecosystem, license, tags, minRating }) {
    const conditions = [{ status: LIBRARY_STATUS.PUBLISHED }];
    if (ecosystem?.length) conditions.push({ ecosystemId: ecosystem });
    if (license?.length) conditions.push({ license });
    if (minRating) conditions.push({ ratingAvg: { [Op.gte]: minRating } });
    if (tags?.length) {
      const names = tags.map((tag) => this.sequelize.escape(tag)).join(', ');
      conditions.push({
        id: {
          [Op.in]: literal(
            `(SELECT lt.library_id FROM library_tags lt JOIN tags t ON t.id = lt.tag_id WHERE t.name IN (${names}))`,
          ),
        },
      });
    }

    let relevance = null;
    const tokens = SearchEngine.tokenize(q);
    if (tokens.length) {
      const text = this.buildTextCondition(tokens);
      conditions.push(text.condition);
      relevance = text.relevance;
    }
    return { where: { [Op.and]: conditions }, relevance };
  }

  /**
   * Порядок сортування. За наявності пошукового запиту за замовчуванням – релевантність.
   * @param {string} sort
   * @param {object|null} relevance
   */
  static buildOrder(sort, relevance) {
    switch (sort) {
      case SORT_OPTIONS.RATING:
        return [
          ['ratingAvg', 'DESC'],
          ['reviewsCount', 'DESC'],
          ['id', 'ASC'],
        ];
      case SORT_OPTIONS.NAME:
        return [
          [fn('lower', col('name')), 'ASC'],
          ['id', 'ASC'],
        ];
      case SORT_OPTIONS.RELEVANCE:
        if (relevance) {
          return [
            [relevance, 'DESC'],
            ['ratingAvg', 'DESC'],
            ['id', 'ASC'],
          ];
        }
        return [
          ['updatedAt', 'DESC'],
          ['id', 'DESC'],
        ];
      default:
        return [
          ['updatedAt', 'DESC'],
          ['id', 'DESC'],
        ];
    }
  }

  /**
   * Пошук із кешуванням результатів.
   * @param {object} params q, ecosystem[], license[], tags[], minRating, sort, page, limit
   */
  search(params) {
    return this.cache.wrap(`search:${JSON.stringify(params)}`, () => this.executeSearch(params));
  }

  /** @private */
  async executeSearch(params) {
    const pagination = parsePagination(params);
    const { where, relevance } = this.buildWhere(params);
    const sort = params.sort ?? (relevance ? SORT_OPTIONS.RELEVANCE : SORT_OPTIONS.UPDATED);

    const total = await this.Library.count({ where });
    const rows = await this.Library.findAll({
      attributes: ['id'],
      where,
      order: SearchEngine.buildOrder(sort, relevance),
      limit: pagination.limit,
      offset: pagination.offset,
      raw: true,
    });
    const libraries = await this.libraries.findByIdsOrdered(rows.map((row) => row.id));
    return {
      ...buildPage(
        libraries.map((library) => toLibraryDto(library)),
        total,
        pagination,
      ),
      sort,
    };
  }

  /**
   * Фасети для бічної панелі фільтрів: скільки бібліотек відповідає кожному значенню
   * мови, ліцензії, тегу та порогу рейтингу в межах поточного текстового запиту.
   * @param {{q?: string}} params
   */
  facets({ q }) {
    return this.cache.wrap(`facets:${q ?? ''}`, async () => {
      const { where } = this.buildWhere({ q });
      const rows = await this.Library.findAll({
        attributes: ['id', 'ecosystemId', 'license', 'ratingAvg'],
        where,
        raw: true,
      });

      const countBy = (key) =>
        rows.reduce((acc, row) => {
          acc[row[key]] = (acc[row[key]] ?? 0) + 1;
          return acc;
        }, {});

      const tagCounts = await this.tags.countForLibraries(rows.map((row) => row.id));
      const allTags = await this.tags.list();
      return {
        total: rows.length,
        ecosystems: countBy('ecosystemId'),
        licenses: countBy('license'),
        tags: Object.fromEntries(
          allTags.filter((tag) => tagCounts.has(tag.id)).map((tag) => [tag.name, tagCounts.get(tag.id)]),
        ),
        ratings: Object.fromEntries(
          RATING_STEPS.map((step) => [step, rows.filter((row) => row.ratingAvg >= step).length]),
        ),
      };
    });
  }
}
