/**
 * Бізнес-логіка каталогу бібліотек: створення, редагування, видалення,
 * перегляд деталей, порівняння та довідникові дані для форм.
 *
 * Ключове правило: жодна зміна не потрапляє до публічного каталогу без модерації.
 *  - нова бібліотека створюється зі статусом pending разом із заявкою типу create;
 *  - зміни опублікованої бібліотеки зберігаються як заявка типу update, а сам запис
 *    лишається незмінним до рішення адміністратора;
 *  - зміни ще не опублікованого запису застосовуються одразу й повертають його на модерацію.
 * @module libraries/LibraryManager
 */
import {
  LIBRARY_STATUS,
  LICENSES,
  MODERATION_TYPE,
  ROLES,
  compareFields,
  normalizeTag,
} from '@registry/shared';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors.js';
import { toEditableFields, toLibraryDto } from './library.mapper.js';

const EDITABLE_COLUMNS = [
  'name',
  'packageName',
  'version',
  'ecosystemId',
  'license',
  'repositoryUrl',
  'description',
];

export class LibraryManager {
  /**
   * @param {object} deps
   * @param {import('./LibraryRepository.js').LibraryRepository} deps.libraryRepository
   * @param {import('./TagRepository.js').TagRepository} deps.tagRepository
   * @param {import('./EcosystemRepository.js').EcosystemRepository} deps.ecosystemRepository
   * @param {import('../moderation/ModerationRepository.js').ModerationRepository} deps.moderationRepository
   * @param {import('../bookmarks/BookmarkRepository.js').BookmarkRepository} deps.bookmarkRepository
   * @param {import('../reviews/ReviewRepository.js').ReviewRepository} deps.reviewRepository
   * @param {import('../../integrations/GitHubVerifier.js').GitHubVerifier} deps.githubVerifier
   * @param {import('../admin/AuditLogger.js').AuditLogger} deps.auditLogger
   * @param {import('../../common/TtlCache.js').TtlCache} deps.cache
   * @param {import('sequelize').Sequelize} deps.sequelize
   */
  constructor(deps) {
    this.libraries = deps.libraryRepository;
    this.tags = deps.tagRepository;
    this.ecosystems = deps.ecosystemRepository;
    this.moderation = deps.moderationRepository;
    this.bookmarks = deps.bookmarkRepository;
    this.reviews = deps.reviewRepository;
    this.github = deps.githubVerifier;
    this.audit = deps.auditLogger;
    this.cache = deps.cache;
    this.sequelize = deps.sequelize;
  }

  /** Довідники для форм і фільтрів: мови, дозволені теги, ліцензії. */
  getMeta() {
    return this.cache.wrap('meta', async () => {
      const [ecosystems, tags] = await Promise.all([this.ecosystems.list(), this.tags.list()]);
      return {
        ecosystems: ecosystems.map((e) => ({
          id: e.id,
          name: e.name,
          packageManager: e.packageManager,
          installTemplate: e.installTemplate,
        })),
        tags: tags.map((tag) => tag.name),
        licenses: LICENSES,
      };
    });
  }

  /**
   * Деталі бібліотеки. Неопубліковані записи доступні лише автору та адміністратору.
   * Картка для гостя однакова для всіх, тому кешується разом із результатами пошуку
   * і скидається тим самим cache.clear() після будь-якої зміни каталогу.
   * @param {number} id
   * @param {{id?: number, role?: string}} [viewer]
   */
  async getById(id, viewer = {}) {
    if (!viewer.id) {
      return this.cache.wrap(`library:${id}`, () => this.loadDetails(id, viewer));
    }
    return this.loadDetails(id, viewer);
  }

  /** Завантажує деталі бібліотеки з урахуванням прав переглядача. */
  async loadDetails(id, viewer) {
    const library = await this.libraries.findById(id);
    const isOwner = Boolean(viewer.id) && library?.ownerId === viewer.id;
    const isAdmin = viewer.role === ROLES.ADMIN;
    if (!library || (library.status !== LIBRARY_STATUS.PUBLISHED && !isOwner && !isAdmin)) {
      throw new NotFoundError('Бібліотеку не знайдено');
    }

    const dto = toLibraryDto(library, { includePrivate: isOwner || isAdmin });
    if (viewer.id) {
      const [isBookmarked, myReview, pendingUpdate] = await Promise.all([
        this.bookmarks.exists(viewer.id, id),
        this.reviews.findByLibraryAndUser(id, viewer.id),
        isOwner ? this.moderation.findPending(id, MODERATION_TYPE.UPDATE) : null,
      ]);
      dto.viewer = {
        isOwner,
        isBookmarked,
        myReview: myReview ? { id: myReview.id, rating: myReview.rating, text: myReview.text } : null,
        pendingUpdateId: pendingUpdate?.id ?? null,
      };
    }
    return dto;
  }

  /**
   * Перевіряє, що всі теги входять до переліку дозволених.
   * @param {string[]} names
   */
  async resolveTags(names = []) {
    const unique = [...new Set(names.map(normalizeTag).filter(Boolean))];
    const found = await this.tags.findByNames(unique);
    const missing = unique.filter((name) => !found.some((tag) => tag.name === name));
    if (missing.length) {
      throw ValidationError.field('tags', `Теги відсутні у переліку дозволених: ${missing.join(', ')}`);
    }
    return found;
  }

  /** @param {number} ecosystemId */
  async ensureEcosystem(ecosystemId) {
    const ecosystem = await this.ecosystems.findById(ecosystemId);
    if (!ecosystem) {
      throw ValidationError.field('ecosystemId', 'Обрана мова програмування відсутня у переліку');
    }
    return ecosystem;
  }

  /**
   * Перевіряє URL через GitHub API. Відсутній репозиторій – помилка валідації,
   * недоступність API – запис без позначки верифікації.
   * @param {string} url
   * @returns {Promise<boolean>} чи підтверджено репозиторій
   */
  async verifyRepository(url) {
    const result = await this.github.verify(url);
    if (result.status === 'not_found') {
      throw ValidationError.field(
        'repositoryUrl',
        'Репозиторій за вказаним URL не знайдено на GitHub або він приватний',
      );
    }
    return result.verified;
  }

  /** Спільна підготовка даних форми для створення та редагування. */
  async prepare(data, excludeId) {
    await this.ensureEcosystem(data.ecosystemId);
    // Якщо назву пакета не вказано, вона утворюється з назви бібліотеки (пробіли → дефіси)
    const packageName = (data.packageName || data.name.toLowerCase().replace(/\s+/g, '-')).trim();
    const duplicate = await this.libraries.findDuplicate({
      ecosystemId: data.ecosystemId,
      packageName,
      excludeId,
    });
    if (duplicate) {
      throw new ConflictError('Бібліотека з такою назвою пакета вже зареєстрована в цій екосистемі');
    }
    const tags = await this.resolveTags(data.tags);
    const fields = { ...data, packageName };
    return { fields, tags };
  }

  /**
   * Створює бібліотеку та заявку на модерацію.
   * @param {{id: number, ip: string}} actor
   * @param {object} data валідовані дані форми
   */
  async create(actor, data) {
    const { fields, tags } = await this.prepare(data);
    const isVerified = await this.verifyRepository(fields.repositoryUrl);

    const library = await this.sequelize.transaction(async (transaction) => {
      const created = await this.libraries.create(
        {
          ...pick(fields, EDITABLE_COLUMNS),
          ownerId: actor.id,
          status: LIBRARY_STATUS.PENDING,
          isVerified,
        },
        transaction,
      );
      await created.setTags(tags, { transaction });
      await this.moderation.create(
        { libraryId: created.id, authorId: actor.id, type: MODERATION_TYPE.CREATE },
        transaction,
      );
      return created;
    });

    await this.audit.log({
      userId: actor.id,
      action: 'library.create',
      entityType: 'library',
      entityId: library.id,
      details: { name: library.name },
      ip: actor.ip,
    });
    return toLibraryDto(await this.libraries.findById(library.id), { includePrivate: true });
  }

  /**
   * Редагує власну бібліотеку.
   * @returns {Promise<{status: 'pending_review'|'updated', requestId?: number, library: object}>}
   */
  async update(actor, id, data) {
    const library = await this.libraries.findById(id);
    if (!library) throw new NotFoundError('Бібліотеку не знайдено');
    if (library.ownerId !== actor.id) throw new ForbiddenError('Редагувати можна лише власні бібліотеки');
    if (library.status === LIBRARY_STATUS.ARCHIVED) {
      throw new ConflictError('Архівний запис не можна редагувати');
    }

    const { fields, tags } = await this.prepare(data, id);
    const proposed = { ...pick(fields, EDITABLE_COLUMNS), tags: tags.map((tag) => tag.name).sort() };
    const changes = compareFields(toEditableFields(library), proposed);
    if (!changes.length) throw new ValidationError('Ви не внесли жодних змін');

    const urlChanged = changes.some((change) => change.field === 'repositoryUrl');
    const isVerified = urlChanged ? await this.verifyRepository(proposed.repositoryUrl) : library.isVerified;

    if (library.status === LIBRARY_STATUS.PUBLISHED) {
      const changeSet = Object.fromEntries(changes.map((change) => [change.field, change.after]));
      const request = await this.sequelize.transaction(async (transaction) => {
        const existing = await this.moderation.findPending(id, MODERATION_TYPE.UPDATE, transaction);
        if (existing) return existing.update({ changes: changeSet }, { transaction });
        return this.moderation.create(
          { libraryId: id, authorId: actor.id, type: MODERATION_TYPE.UPDATE, changes: changeSet },
          transaction,
        );
      });
      await this.audit.log({
        userId: actor.id,
        action: 'library.update_requested',
        entityType: 'library',
        entityId: id,
        details: { fields: Object.keys(changeSet) },
        ip: actor.ip,
      });
      return {
        status: 'pending_review',
        requestId: request.id,
        library: toLibraryDto(library, { includePrivate: true }),
      };
    }

    // Запис ще не опубліковано: зміни застосовуються одразу і запис повертається на модерацію
    await this.sequelize.transaction(async (transaction) => {
      await library.update(
        {
          ...pick(fields, EDITABLE_COLUMNS),
          isVerified,
          status: LIBRARY_STATUS.PENDING,
          rejectionReason: null,
        },
        { transaction },
      );
      await library.setTags(tags, { transaction });
      const pending = await this.moderation.findPending(id, MODERATION_TYPE.CREATE, transaction);
      if (!pending) {
        await this.moderation.create(
          { libraryId: id, authorId: actor.id, type: MODERATION_TYPE.CREATE },
          transaction,
        );
      }
    });
    await this.audit.log({
      userId: actor.id,
      action: 'library.update',
      entityType: 'library',
      entityId: id,
      details: { fields: changes.map((change) => change.field) },
      ip: actor.ip,
    });
    return {
      status: 'updated',
      library: toLibraryDto(await this.libraries.findById(id), { includePrivate: true }),
    };
  }

  /**
   * Логічно видаляє бібліотеку (автор або адміністратор) та відкликає відкриті заявки.
   */
  async remove(actor, id) {
    const library = await this.libraries.findById(id);
    if (!library) throw new NotFoundError('Бібліотеку не знайдено');
    if (library.ownerId !== actor.id && actor.role !== ROLES.ADMIN) {
      throw new ForbiddenError('Видаляти можна лише власні бібліотеки');
    }
    await this.sequelize.transaction(async (transaction) => {
      await this.moderation.withdrawPendingForLibrary(id, transaction);
      await library.destroy({ transaction });
    });
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'library.delete',
      entityType: 'library',
      entityId: id,
      details: { name: library.name },
      ip: actor.ip,
    });
  }

  /** Відновлює логічно видалений запис (адміністратор). */
  async restore(actor, id) {
    const library = await this.libraries.findById(id, { paranoid: false });
    if (!library || !library.deletedAt) throw new NotFoundError('Видалену бібліотеку не знайдено');
    await library.restore();
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'library.restore',
      entityType: 'library',
      entityId: id,
      details: { name: library.name },
      ip: actor.ip,
    });
    return toLibraryDto(await this.libraries.findById(id), { includePrivate: true });
  }

  /**
   * Дані для порівняльної таблиці (2–3 опубліковані бібліотеки).
   * @param {number[]} ids
   */
  async compare(ids) {
    const unique = [...new Set(ids)];
    const libraries = (await this.libraries.findByIdsOrdered(unique)).filter(
      (library) => library.status === LIBRARY_STATUS.PUBLISHED,
    );
    if (libraries.length !== unique.length) {
      throw new NotFoundError('Деякі бібліотеки для порівняння не знайдено');
    }
    return libraries.map((library) => toLibraryDto(library));
  }

  /**
   * Бібліотеки поточного користувача з лічильниками за статусами.
   * @param {{id: number}} actor
   * @param {string} [status]
   */
  async listMine(actor, status) {
    const [rows, counts] = await Promise.all([
      this.libraries.findByOwner(actor.id, status),
      this.libraries.countByOwnerStatus(actor.id),
    ]);
    const pending = await this.moderation.findPendingForLibraries(rows.map((row) => row.id));
    const items = rows.map((library) => {
      const request = pending.find((item) => item.libraryId === library.id);
      return {
        ...toLibraryDto(library, { includePrivate: true }),
        pendingRequest: request ? { id: request.id, type: request.type } : null,
      };
    });
    return { items, counts };
  }
}

/** Вибирає з об'єкта лише вказані ключі. */
function pick(source, keys) {
  return Object.fromEntries(keys.filter((key) => key in source).map((key) => [key, source[key]]));
}
