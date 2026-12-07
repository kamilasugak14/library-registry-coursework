/**
 * Обробка CRUD-запитів каталогу бібліотек.
 * @module libraries/LibraryController
 */
import { ROLES } from '@registry/shared';
import { actorOf } from '../../common/http.js';
import { idParams } from '../../common/joi.js';
import { compareQuerySchema, libraryBodySchema, myLibrariesQuerySchema } from './library.schemas.js';

const TAG = 'Бібліотеки';

export class LibraryController {
  /** @param {import('./LibraryManager.js').LibraryManager} libraryManager */
  constructor(libraryManager) {
    this.manager = libraryManager;
  }

  meta = async (req, res) => {
    res.json(await this.manager.getMeta());
  };

  getById = async (req, res) => {
    res.json(await this.manager.getById(req.params.id, req.user));
  };

  create = async (req, res) => {
    const library = await this.manager.create(actorOf(req), req.body);
    res.status(201).json({ library, message: 'Бібліотеку надіслано на модерацію' });
  };

  update = async (req, res) => {
    const result = await this.manager.update(actorOf(req), req.params.id, req.body);
    if (result.status === 'pending_review') {
      res.status(202).json({ ...result, message: 'Зміни передано на модерацію' });
      return;
    }
    res.json({ ...result, message: 'Зміни збережено, запис повторно надіслано на модерацію' });
  };

  remove = async (req, res) => {
    await this.manager.remove(actorOf(req), req.params.id);
    res.status(204).end();
  };

  restore = async (req, res) => {
    res.json(await this.manager.restore(actorOf(req), req.params.id));
  };

  compare = async (req, res) => {
    res.json({ items: await this.manager.compare(req.query.ids) });
  };

  mine = async (req, res) => {
    res.json(await this.manager.listMine(actorOf(req), req.query.status));
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/meta',
        tag: 'Довідники',
        summary: 'Мови програмування, дозволені теги та ліцензії',
        responses: { 200: 'Довідникові дані' },
        handler: this.meta,
      },
      {
        method: 'get',
        path: '/libraries/compare',
        tag: TAG,
        summary: 'Дані для порівняльної таблиці 2–3 бібліотек',
        validate: { query: compareQuerySchema },
        responses: { 200: 'Список бібліотек', 404: 'Бібліотеку не знайдено' },
        handler: this.compare,
      },
      {
        method: 'get',
        path: '/libraries/:id',
        tag: TAG,
        summary: 'Детальна інформація про бібліотеку',
        auth: 'optional',
        validate: { params: idParams },
        responses: { 200: 'Бібліотека', 404: 'Не знайдено або не опубліковано' },
        handler: this.getById,
      },
      {
        method: 'post',
        path: '/libraries',
        tag: TAG,
        summary: 'Додавання бібліотеки (створюється заявка на модерацію)',
        auth: true,
        validate: { body: libraryBodySchema },
        responses: { 201: 'Заявку створено', 400: 'Помилка валідації', 409: 'Дублікат пакета' },
        handler: this.create,
      },
      {
        method: 'put',
        path: '/libraries/:id',
        tag: TAG,
        summary: 'Редагування власної бібліотеки',
        auth: true,
        validate: { params: idParams, body: libraryBodySchema },
        responses: {
          200: 'Зміни застосовано (запис ще не опубліковано)',
          202: 'Зміни передано на модерацію',
          403: 'Запис належить іншому користувачу',
        },
        handler: this.update,
      },
      {
        method: 'delete',
        path: '/libraries/:id',
        tag: TAG,
        summary: 'Логічне видалення бібліотеки (автор або адміністратор)',
        auth: true,
        validate: { params: idParams },
        responses: { 204: 'Видалено', 403: 'Недостатньо прав' },
        handler: this.remove,
      },
      {
        method: 'post',
        path: '/admin/libraries/:id/restore',
        tag: 'Адміністрування',
        summary: 'Відновлення видаленої бібліотеки',
        auth: true,
        roles: [ROLES.ADMIN],
        validate: { params: idParams },
        responses: { 200: 'Бібліотеку відновлено', 404: 'Видалений запис не знайдено' },
        handler: this.restore,
      },
      {
        method: 'get',
        path: '/users/me/libraries',
        tag: 'Профіль',
        summary: 'Власні бібліотеки користувача з лічильниками за статусами',
        auth: true,
        validate: { query: myLibrariesQuerySchema },
        responses: { 200: 'Список і лічильники' },
        handler: this.mine,
      },
    ];
  }
}
