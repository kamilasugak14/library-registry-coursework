/**
 * Закладки («Збережені бібліотеки»): бізнес-логіка невелика, тому
 * контролер звертається до репозиторію напряму.
 * @module bookmarks/BookmarkController
 */
import { LIBRARY_STATUS } from '@registry/shared';
import { NotFoundError } from '../../common/errors.js';
import { Joi } from '../../common/joi.js';
import { toLibraryDto } from '../libraries/library.mapper.js';

const TAG = 'Закладки';
const libraryParams = Joi.object({
  libraryId: Joi.number().integer().positive().required().label('Бібліотека'),
});

export class BookmarkController {
  /**
   * @param {import('./BookmarkRepository.js').BookmarkRepository} bookmarkRepository
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} libraryRepository
   */
  constructor(bookmarkRepository, libraryRepository) {
    this.bookmarks = bookmarkRepository;
    this.libraries = libraryRepository;
  }

  list = async (req, res) => {
    const rows = await this.bookmarks.listForUser(req.user.id);
    res.json({
      items: rows.map((row) => ({ ...toLibraryDto(row.library), savedAt: row.createdAt })),
    });
  };

  add = async (req, res) => {
    const library = await this.libraries.findById(req.params.libraryId);
    if (!library || library.status !== LIBRARY_STATUS.PUBLISHED) {
      throw new NotFoundError('Бібліотеку не знайдено');
    }
    const created = await this.bookmarks.add(req.user.id, library.id);
    res.status(created ? 201 : 200).json({ libraryId: library.id, isBookmarked: true });
  };

  remove = async (req, res) => {
    await this.bookmarks.remove(req.user.id, req.params.libraryId);
    res.json({ libraryId: req.params.libraryId, isBookmarked: false });
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    return [
      {
        method: 'get',
        path: '/bookmarks',
        tag: TAG,
        summary: 'Список збережених бібліотек',
        auth: true,
        responses: { 200: 'Збережені бібліотеки' },
        handler: this.list,
      },
      {
        method: 'post',
        path: '/bookmarks/:libraryId',
        tag: TAG,
        summary: 'Додавання бібліотеки до збережених',
        auth: true,
        validate: { params: libraryParams },
        responses: { 201: 'Додано', 200: 'Вже збережено', 404: 'Бібліотеку не знайдено' },
        handler: this.add,
      },
      {
        method: 'delete',
        path: '/bookmarks/:libraryId',
        tag: TAG,
        summary: 'Видалення бібліотеки зі збережених',
        auth: true,
        validate: { params: libraryParams },
        responses: { 200: 'Видалено' },
        handler: this.remove,
      },
    ];
  }
}
