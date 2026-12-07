/**
 * Обробка запитів пошуку та перегляду каталогу.
 * @module libraries/SearchController
 */
import { facetsQuerySchema, searchQuerySchema } from './library.schemas.js';

const TAG = 'Каталог';

export class SearchController {
  /** @param {import('./SearchEngine.js').SearchEngine} searchEngine */
  constructor(searchEngine) {
    this.engine = searchEngine;
  }

  search = async (req, res) => {
    res.json(await this.engine.search(req.query));
  };

  facets = async (req, res) => {
    res.json(await this.engine.facets(req.query));
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/libraries',
        tag: TAG,
        summary: 'Каталог: пошук, фільтрація, сортування та пагінація опублікованих бібліотек',
        validate: { query: searchQuerySchema },
        responses: { 200: 'Сторінка результатів' },
        handler: this.search,
      },
      {
        method: 'get',
        path: '/libraries/facets',
        tag: TAG,
        summary: 'Лічильники записів для значень фільтрів (фасети)',
        validate: { query: facetsQuerySchema },
        responses: { 200: 'Кількість бібліотек за мовами, ліцензіями, тегами, рейтингом' },
        handler: this.facets,
      },
    ];
  }
}
