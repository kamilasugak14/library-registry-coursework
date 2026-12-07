/**
 * HTTP-обробники черги модерації.
 * @module moderation/ModerationController
 */
import { LIMITS, MODERATED_FIELDS, ROLES } from '@registry/shared';
import { actorOf } from '../../common/http.js';
import { Joi, idParams, paginationQuery } from '../../common/joi.js';

const TAG = 'Модерація';

const listQuerySchema = Joi.object({
  status: Joi.string().valid('pending', 'processed').default('pending').label('Статус'),
  type: Joi.string().valid('create', 'update').label('Тип заявки'),
  authorId: Joi.number().integer().positive().label('Автор'),
  author: Joi.string().trim().max(100).allow('').label('Автор (ім’я або e-mail)'),
  from: Joi.date().iso().label('Дата від'),
  to: Joi.date().iso().label('Дата до'),
  ...paginationQuery,
});

const approveSchema = Joi.object({
  fields: Joi.array()
    .items(Joi.string().valid(...MODERATED_FIELDS))
    .unique()
    .label('Поля для схвалення'),
});

const rejectSchema = Joi.object({
  reason: Joi.string()
    .trim()
    .min(LIMITS.REJECT_REASON_MIN)
    .max(LIMITS.REJECT_REASON_MAX)
    .required()
    .label('Причина відхилення'),
});

export class ModerationController {
  /** @param {import('./ModerationManager.js').ModerationManager} moderationManager */
  constructor(moderationManager) {
    this.manager = moderationManager;
  }

  list = async (req, res) => {
    res.json(await this.manager.list(req.query));
  };

  get = async (req, res) => {
    res.json(await this.manager.get(req.params.id));
  };

  approve = async (req, res) => {
    res.json(await this.manager.approve(actorOf(req), req.params.id, req.body));
  };

  reject = async (req, res) => {
    res.json(await this.manager.reject(actorOf(req), req.params.id, req.body));
  };

  withdraw = async (req, res) => {
    await this.manager.withdraw(actorOf(req), req.params.id);
    res.status(204).end();
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    const admin = { auth: true, roles: [ROLES.ADMIN] };
    return [
      {
        method: 'get',
        path: '/moderation/requests',
        tag: TAG,
        summary: 'Черга заявок на модерацію з фільтрами',
        ...admin,
        validate: { query: listQuerySchema },
        responses: { 200: 'Сторінка заявок' },
        handler: this.list,
      },
      {
        method: 'get',
        path: '/moderation/requests/:id',
        tag: TAG,
        summary: 'Картка заявки з порівнянням поточної та запропонованої версій',
        ...admin,
        validate: { params: idParams },
        responses: { 200: 'Заявка', 404: 'Не знайдено' },
        handler: this.get,
      },
      {
        method: 'post',
        path: '/moderation/requests/:id/approve',
        tag: TAG,
        summary: 'Схвалення заявки (повне або часткове для змін)',
        ...admin,
        validate: { params: idParams, body: approveSchema },
        responses: { 200: 'Заявку схвалено', 409: 'Заявку вже розглянуто' },
        handler: this.approve,
      },
      {
        method: 'post',
        path: '/moderation/requests/:id/reject',
        tag: TAG,
        summary: 'Відхилення заявки з обов’язковою причиною',
        ...admin,
        validate: { params: idParams, body: rejectSchema },
        responses: { 200: 'Заявку відхилено', 400: 'Не вказано причину' },
        handler: this.reject,
      },
      {
        method: 'delete',
        path: '/moderation/requests/:id',
        tag: TAG,
        summary: 'Відкликання власної заявки автором',
        auth: true,
        validate: { params: idParams },
        responses: { 204: 'Заявку відкликано', 403: 'Чужа заявка' },
        handler: this.withdraw,
      },
    ];
  }
}
