/**
 * Бізнес-логіка модерації заявок.
 *
 * Схвалення заявки create публікує бібліотеку. Для заявки update адміністратор
 * бачить порівняння поточної та запропонованої версій і може схвалити зміни
 * повністю або частково – лише вибрані поля (часткове схвалення).
 * Відхилення завжди вимагає причини, яку автор отримує у сповіщенні та листі.
 * @module moderation/ModerationManager
 */
import {
  FIELD_LABELS,
  LIBRARY_STATUS,
  MODERATION_STATUS,
  MODERATION_TYPE,
  NOTIFICATION_TYPE,
  compareFields,
  diffWords,
} from '@registry/shared';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../common/errors.js';
import { buildPage, parsePagination } from '../../common/pagination.js';
import { toEditableFields, toLibraryDto } from '../libraries/library.mapper.js';

export class ModerationManager {
  /**
   * @param {object} deps
   * @param {import('./ModerationRepository.js').ModerationRepository} deps.moderationRepository
   * @param {import('../libraries/TagRepository.js').TagRepository} deps.tagRepository
   * @param {import('../libraries/EcosystemRepository.js').EcosystemRepository} deps.ecosystemRepository
   * @param {import('../notifications/NotificationManager.js').NotificationManager} deps.notificationManager
   * @param {import('../../integrations/GitHubVerifier.js').GitHubVerifier} deps.githubVerifier
   * @param {import('../admin/AuditLogger.js').AuditLogger} deps.auditLogger
   * @param {import('../../common/TtlCache.js').TtlCache} deps.cache
   * @param {import('sequelize').Sequelize} deps.sequelize
   */
  constructor(deps) {
    this.requests = deps.moderationRepository;
    this.tags = deps.tagRepository;
    this.ecosystems = deps.ecosystemRepository;
    this.notifications = deps.notificationManager;
    this.github = deps.githubVerifier;
    this.audit = deps.auditLogger;
    this.cache = deps.cache;
    this.sequelize = deps.sequelize;
  }

  /** Короткий опис заявки для списку. */
  static toSummary(request, stats) {
    return {
      id: request.id,
      type: request.type,
      status: request.status,
      reason: request.reason ?? null,
      changedFields: request.changes ? Object.keys(request.changes) : [],
      appliedFields: request.appliedFields ?? null,
      createdAt: request.createdAt,
      reviewedAt: request.reviewedAt ?? null,
      library: request.library ? toLibraryDto(request.library, { includePrivate: true }) : null,
      author: request.author
        ? {
            id: request.author.id,
            displayName: request.author.displayName,
            email: request.author.email,
            stats: stats?.get(request.author.id) ?? null,
          }
        : null,
      reviewer: request.reviewer
        ? { id: request.reviewer.id, displayName: request.reviewer.displayName }
        : null,
    };
  }

  /**
   * Черга заявок із фільтрами та пагінацією.
   * @param {object} query status, type, authorId, from, to, page, limit
   */
  async list(query) {
    const pagination = parsePagination(query);
    const { rows, count } = await this.requests.list({ ...query, ...pagination });
    const stats = await this.requests.authorStats([...new Set(rows.map((row) => row.authorId))]);
    return buildPage(
      rows.map((row) => ModerationManager.toSummary(row, stats)),
      count,
      pagination,
    );
  }

  /** Перетворює значення поля на зрозумілий для людини вигляд. */
  async displayValue(field, value) {
    if (field === 'ecosystemId') {
      const ecosystem = value ? await this.ecosystems.findById(value) : null;
      return ecosystem?.name ?? value;
    }
    if (field === 'tags') return (value ?? []).join(', ');
    return value;
  }

  /**
   * Детальна картка заявки з порівнянням версій.
   * @param {number} id
   */
  async get(id) {
    const request = await this.requests.findById(id);
    if (!request) throw new NotFoundError('Заявку не знайдено');
    const stats = await this.requests.authorStats([request.authorId]);
    const summary = ModerationManager.toSummary(request, stats);

    if (request.type !== MODERATION_TYPE.UPDATE || !request.library) {
      return { ...summary, changes: [] };
    }
    const differences = compareFields(toEditableFields(request.library), request.changes ?? {});
    const changes = await Promise.all(
      differences.map(async ({ field, before, after }) => ({
        field,
        label: FIELD_LABELS[field] ?? field,
        before: await this.displayValue(field, before),
        after: await this.displayValue(field, after),
        // Для опису додатково обчислюється пословна різниця для підсвічування змін
        segments: field === 'description' ? diffWords(before, after) : undefined,
      })),
    );
    return { ...summary, changes };
  }

  /** Завантажує заявку та перевіряє, що її ще не розглянуто. */
  async loadPending(id) {
    const request = await this.requests.findById(id);
    if (!request) throw new NotFoundError('Заявку не знайдено');
    if (request.status !== MODERATION_STATUS.PENDING) {
      throw new ConflictError('Заявку вже розглянуто або відкликано');
    }
    if (!request.library || request.library.deletedAt) {
      throw new ConflictError('Бібліотеку, до якої належить заявка, видалено');
    }
    return request;
  }

  /**
   * Схвалює заявку.
   * @param {{id: number, ip: string}} actor адміністратор
   * @param {number} id
   * @param {{fields?: string[]}} options fields – поля для часткового схвалення змін
   */
  async approve(actor, id, { fields } = {}) {
    const request = await this.loadPending(id);
    const { library } = request;
    const reviewed = { reviewerId: actor.id, reviewedAt: new Date() };
    let appliedFields = null;
    let status = MODERATION_STATUS.APPROVED;

    if (request.type === MODERATION_TYPE.CREATE) {
      await this.sequelize.transaction(async (transaction) => {
        await library.update(
          { status: LIBRARY_STATUS.PUBLISHED, publishedAt: new Date(), rejectionReason: null },
          { transaction },
        );
        await request.update({ status, ...reviewed }, { transaction });
      });
      await this.notifications.notify(
        request.authorId,
        {
          type: NOTIFICATION_TYPE.MODERATION_APPROVED,
          title: 'Бібліотеку опубліковано',
          message: `Вашу бібліотеку «${library.name}» схвалено та опубліковано в реєстрі.`,
          libraryId: library.id,
        },
        { email: true },
      );
    } else {
      const changed = compareFields(toEditableFields(library), request.changes ?? {}).map((c) => c.field);
      const selected = fields?.length ? [...new Set(fields)] : changed;
      const unknown = selected.filter((field) => !changed.includes(field));
      if (unknown.length) {
        throw ValidationError.field('fields', `Поля відсутні серед змін заявки: ${unknown.join(', ')}`);
      }
      appliedFields = selected;
      status =
        selected.length === changed.length
          ? MODERATION_STATUS.APPROVED
          : MODERATION_STATUS.PARTIALLY_APPROVED;

      const patch = Object.fromEntries(
        selected.filter((field) => field !== 'tags').map((field) => [field, request.changes[field]]),
      );
      if (patch.repositoryUrl) {
        patch.isVerified = (await this.github.verify(patch.repositoryUrl)).verified;
      }
      const newTags = selected.includes('tags') ? await this.tags.findByNames(request.changes.tags) : null;

      await this.sequelize.transaction(async (transaction) => {
        if (Object.keys(patch).length) await library.update(patch, { transaction });
        if (newTags) await library.setTags(newTags, { transaction });
        await request.update({ status, appliedFields, ...reviewed }, { transaction });
      });

      const labels = selected.map((field) => FIELD_LABELS[field] ?? field).join(', ');
      await this.notifications.notify(
        request.authorId,
        {
          type: NOTIFICATION_TYPE.MODERATION_APPROVED,
          title: status === MODERATION_STATUS.APPROVED ? 'Зміни схвалено' : 'Зміни схвалено частково',
          message: `Зміни до бібліотеки «${library.name}» застосовано: ${labels}.`,
          libraryId: library.id,
        },
        { email: true },
      );
    }

    this.cache.clear();
    await this.audit.log({
      userId: actor.id,
      action: 'moderation.approve',
      entityType: 'moderation_request',
      entityId: request.id,
      details: { libraryId: library.id, type: request.type, status, appliedFields },
      ip: actor.ip,
    });
    return this.get(id);
  }

  /**
   * Відхиляє заявку із зазначенням причини.
   * @param {{id: number, ip: string}} actor
   * @param {number} id
   * @param {{reason: string}} data
   */
  async reject(actor, id, { reason }) {
    const request = await this.loadPending(id);
    const { library } = request;

    await this.sequelize.transaction(async (transaction) => {
      if (request.type === MODERATION_TYPE.CREATE) {
        await library.update({ status: LIBRARY_STATUS.REJECTED, rejectionReason: reason }, { transaction });
      }
      await request.update(
        {
          status: MODERATION_STATUS.REJECTED,
          reason,
          reviewerId: actor.id,
          reviewedAt: new Date(),
        },
        { transaction },
      );
    });

    const subject =
      request.type === MODERATION_TYPE.CREATE
        ? `Заявку на додавання бібліотеки «${library.name}» відхилено`
        : `Зміни до бібліотеки «${library.name}» відхилено`;
    await this.notifications.notify(
      request.authorId,
      {
        type: NOTIFICATION_TYPE.MODERATION_REJECTED,
        title: 'Заявку відхилено',
        message: `${subject}. Причина: ${reason}`,
        libraryId: library.id,
      },
      { email: true },
    );
    await this.audit.log({
      userId: actor.id,
      action: 'moderation.reject',
      entityType: 'moderation_request',
      entityId: request.id,
      details: { libraryId: library.id, type: request.type, reason },
      ip: actor.ip,
    });
    return this.get(id);
  }

  /**
   * Відкликання власної заявки автором. Відкликана заявка create видаляє чернетку бібліотеки.
   * @param {{id: number, ip: string}} actor
   * @param {number} id
   */
  async withdraw(actor, id) {
    const request = await this.requests.findById(id);
    if (!request) throw new NotFoundError('Заявку не знайдено');
    if (request.authorId !== actor.id) throw new ForbiddenError('Можна відкликати лише власні заявки');
    if (request.status !== MODERATION_STATUS.PENDING) {
      throw new ConflictError('Заявку вже розглянуто');
    }
    await this.sequelize.transaction(async (transaction) => {
      await request.update({ status: MODERATION_STATUS.WITHDRAWN }, { transaction });
      if (request.type === MODERATION_TYPE.CREATE && request.library) {
        await request.library.destroy({ transaction });
      }
    });
    await this.audit.log({
      userId: actor.id,
      action: 'moderation.withdraw',
      entityType: 'moderation_request',
      entityId: request.id,
      details: { libraryId: request.libraryId, type: request.type },
      ip: actor.ip,
    });
  }
}
