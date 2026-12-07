/**
 * Доступ до закладок користувачів.
 * @module bookmarks/BookmarkRepository
 */
import { LIBRARY_STATUS } from '@registry/shared';

export class BookmarkRepository {
  /**
   * @param {Record<string, import('sequelize').ModelStatic<any>>} models
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} libraryRepository
   */
  constructor({ Bookmark, Library }, libraryRepository) {
    this.Bookmark = Bookmark;
    this.Library = Library;
    this.libraryRepository = libraryRepository;
  }

  async exists(userId, libraryId) {
    return (await this.Bookmark.count({ where: { userId, libraryId } })) > 0;
  }

  /** @returns {Promise<boolean>} true, якщо закладку створено (а не існувала раніше) */
  async add(userId, libraryId) {
    const [, created] = await this.Bookmark.findOrCreate({ where: { userId, libraryId } });
    return created;
  }

  remove(userId, libraryId) {
    return this.Bookmark.destroy({ where: { userId, libraryId } });
  }

  /** Збережені бібліотеки (лише опубліковані), від нещодавно доданих. */
  listForUser(userId) {
    return this.Bookmark.findAll({
      where: { userId },
      include: [
        {
          model: this.Library,
          as: 'library',
          where: { status: LIBRARY_STATUS.PUBLISHED },
          include: this.libraryRepository.includes(),
        },
      ],
      order: [['createdAt', 'DESC']],
    });
  }

  countForUser(userId) {
    return this.Bookmark.count({ where: { userId } });
  }
}
