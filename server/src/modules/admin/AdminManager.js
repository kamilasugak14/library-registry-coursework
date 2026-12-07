/**
 * Адміністрування: облікові записи, системні повідомлення, архівування застарілих
 * записів, довідники тегів і екосистем.
 * @module admin/AdminManager
 */
import { LIBRARY_STATUS, NOTIFICATION_TYPE, ROLES, normalizeTag } from '@registry/shared';
import { ConflictError, NotFoundError, ValidationError } from '../../common/errors.js';
import { toUserDto } from '../../common/http.js';
import { buildPage, parsePagination } from '../../common/pagination.js';

const EMAIL_BATCH_SIZE = 10;

export class AdminManager {
  /**
   * @param {object} deps
   * @param {import('../users/UserRepository.js').UserRepository} deps.userRepository
   * @param {import('../libraries/LibraryRepository.js').LibraryRepository} deps.libraryRepository
   * @param {import('../libraries/TagRepository.js').TagRepository} deps.tagRepository
   * @param {import('../libraries/EcosystemRepository.js').EcosystemRepository} deps.ecosystemRepository
   * @param {import('../notifications/NotificationManager.js').NotificationManager} deps.notificationManager
   * @param {import('../../integrations/MailClient.js').MailClient} deps.mailClient
   * @param {import('./AuditLogger.js').AuditLogger} deps.auditLogger
   * @param {import('../../common/TtlCache.js').TtlCache} deps.cache
   */
  constructor(deps) {
    this.users = deps.userRepository;
    this.libraries = deps.libraryRepository;
    this.tags = deps.tagRepository;
    this.ecosystems = deps.ecosystemRepository;
    this.notifications = deps.notificationManager;
    this.mail = deps.mailClient;
    this.audit = deps.auditLogger;
    this.cache = deps.cache;
  }

  // ---------------------------------------------------------------- користувачі

  /** Список користувачів із пошуком і фільтрами. */
  async listUsers(query) {
    const pagination = parsePagination(query);
    const { rows, count, counts } = await this.users.list({ ...query, ...pagination });
    const items = rows.map((user) => ({
      ...toUserDto(user),
      blockedReason: user.blockedReason ?? null,
      librariesCount: counts.get(user.id) ?? 0,
    }));
    return buildPage(items, count, pagination);
  }

  /** Завантажує користувача, над яким виконується дія, з перевіркою «не сам над собою». */
  async loadTarget(actor, id) {
    if (actor.id === id) {
      throw new ValidationError('Цю дію не можна виконати над власним обліковим записом');
    }
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundError('Користувача не знайдено');
    return user;
  }

  /**
   * Блокує користувача та анулює всі його активні токени.
   * @param {{id: number, ip: string}} actor
   * @param {number} id
   * @param {{reason: string}} data
   */
  async blockUser(actor, id, { reason }) {
    const user = await this.loadTarget(actor, id);
    if (user.role === ROLES.ADMIN) {
      throw new ConflictError('Неможливо заблокувати адміністратора – спершу змініть його роль');
    }
    await user.update({ isBlocked: true, blockedReason: reason, tokenVersion: user.tokenVersion + 1 });
    await this.audit.log({
      userId: actor.id,
      action: 'user.block',
      entityType: 'user',
      entityId: user.id,
      details: { reason, email: user.email },
      ip: actor.ip,
    });
    return toUserDto(user);
  }

  async unblockUser(actor, id) {
    const user = await this.loadTarget(actor, id);
    await user.update({ isBlocked: false, blockedReason: null });
    await this.audit.log({
      userId: actor.id,
      action: 'user.unblock',
      entityType: 'user',
      entityId: user.id,
      details: { email: user.email },
      ip: actor.ip,
    });
    return toUserDto(user);
  }

  async changeRole(actor, id, { role }) {
    const user = await this.loadTarget(actor, id);
    const previous = user.role;
    await user.update({ role, tokenVersion: user.tokenVersion + 1 });
    await this.audit.log({
      userId: actor.id,
      action: 'user.role_change',
      entityType: 'user',
      entityId: user.id,
      details: { from: previous, to: role },
      ip: actor.ip,
    });
    return toUserDto(user);
  }

  /**
   * Системне повідомлення одному користувачу або всім активним користувачам.
   * Листи надсилаються невеликими пакетами, щоб не перевантажувати SMTP-сервер.
   * @param {{id: number, ip: string}} actor
   * @param {{userId?: number, title: string, message: string, sendEmail?: boolean}} data
   */
  async broadcast(actor, { userId, title, message, sendEmail = false }) {
    const recipients = await this.users.findRecipients(userId);
    if (userId && !recipients.length) throw new NotFoundError('Користувача не знайдено або його заблоковано');

    await this.notifications.broadcast(
      recipients.map((user) => user.id),
      { type: NOTIFICATION_TYPE.SYSTEM, title, message },
    );

    let emailed = 0;
    if (sendEmail) {
      for (let i = 0; i < recipients.length; i += EMAIL_BATCH_SIZE) {
        const batch = recipients.slice(i, i + EMAIL_BATCH_SIZE);
        // eslint-disable-next-line no-await-in-loop
        const results = await Promise.all(
          batch.map((user) =>
            this.mail.send({
              to: user.email,
              subject: `${title} – Реєстр програмних бібліотек`,
              text: `Вітаємо, ${user.displayName}!\n\n${message}`,
            }),
          ),
        );
        emailed += results.filter(Boolean).length;
      }
    }
    await this.audit.log({
      userId: actor.id,
      action: 'admin.broadcast',
      entityType: 'notification',
      details: { title, recipients: recipients.length, emailed, target: userId ?? 'all' },
      ip: actor.ip,
    });
    return { recipients: recipients.length, emailed };
  }

  // ---------------------------------------------------------------- каталог

  /**
   * Масове архівування застарілих записів: опубліковані бібліотеки без оновлень
   * і без нових відгуків з указаної дати. Режим dryRun лише показує кандидатів.
   * @param {{id: number, ip: string}} actor
   * @param {{inactiveSince: string, dryRun?: boolean}} data
   */
  async archiveStale(actor, { inactiveSince, dryRun = false }) {
    const stale = await this.libraries.findStale(new Date(inactiveSince));
    const preview = stale.slice(0, 20).map((library) => ({ id: library.id, name: library.name }));
    if (dryRun || !stale.length) return { count: stale.length, archived: 0, preview };

    const ids = stale.map((library) => library.id);
    await this.libraries.updateStatus(ids, LIBRARY_STATUS.ARCHIVED);
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'admin.archive',
      entityType: 'library',
      details: { inactiveSince, count: ids.length, ids },
      ip: actor.ip,
    });
    return { count: stale.length, archived: ids.length, preview };
  }

  // ---------------------------------------------------------------- довідники

  async listTags() {
    const [tags, usage] = await Promise.all([this.tags.list(), this.tags.usageCounts()]);
    return { items: tags.map((tag) => ({ id: tag.id, name: tag.name, usage: usage.get(tag.id) ?? 0 })) };
  }

  async createTag(actor, { name }) {
    const normalized = normalizeTag(name);
    if (!normalized) throw ValidationError.field('name', 'Вкажіть назву тегу');
    if (await this.tags.findByName(normalized)) throw new ConflictError('Такий тег уже існує');
    const tag = await this.tags.create(normalized);
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'settings.tag_create',
      entityType: 'tag',
      entityId: tag.id,
      details: { name: normalized },
      ip: actor.ip,
    });
    return { id: tag.id, name: tag.name, usage: 0 };
  }

  async deleteTag(actor, id) {
    const tag = await this.tags.findById(id);
    if (!tag) throw new NotFoundError('Тег не знайдено');
    await this.tags.remove(tag);
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'settings.tag_delete',
      entityType: 'tag',
      entityId: id,
      details: { name: tag.name },
      ip: actor.ip,
    });
  }

  async listEcosystems() {
    const [ecosystems, usage] = await Promise.all([this.ecosystems.list(), this.ecosystems.usageCounts()]);
    return {
      items: ecosystems.map((e) => ({
        id: e.id,
        name: e.name,
        packageManager: e.packageManager,
        installTemplate: e.installTemplate,
        usage: usage.get(e.id) ?? 0,
      })),
    };
  }

  async createEcosystem(actor, data) {
    if (await this.ecosystems.findByName(data.name)) {
      throw new ConflictError('Екосистема з такою назвою вже існує');
    }
    const ecosystem = await this.ecosystems.create(data);
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'settings.ecosystem_create',
      entityType: 'ecosystem',
      entityId: ecosystem.id,
      details: { name: data.name },
      ip: actor.ip,
    });
    return ecosystem.get({ plain: true });
  }

  async updateEcosystem(actor, id, data) {
    const ecosystem = await this.ecosystems.findById(id);
    if (!ecosystem) throw new NotFoundError('Екосистему не знайдено');
    if (data.name && data.name !== ecosystem.name && (await this.ecosystems.findByName(data.name))) {
      throw new ConflictError('Екосистема з такою назвою вже існує');
    }
    await ecosystem.update(data);
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'settings.ecosystem_update',
      entityType: 'ecosystem',
      entityId: id,
      details: data,
      ip: actor.ip,
    });
    return ecosystem.get({ plain: true });
  }

  async deleteEcosystem(actor, id) {
    const ecosystem = await this.ecosystems.findById(id);
    if (!ecosystem) throw new NotFoundError('Екосистему не знайдено');
    const usage = (await this.ecosystems.usageCounts()).get(id) ?? 0;
    if (usage > 0) {
      throw new ConflictError(`Неможливо видалити: екосистема використовується у ${usage} бібліотеках`);
    }
    await ecosystem.destroy();
    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'settings.ecosystem_delete',
      entityType: 'ecosystem',
      entityId: id,
      details: { name: ecosystem.name },
      ip: actor.ip,
    });
  }
}
