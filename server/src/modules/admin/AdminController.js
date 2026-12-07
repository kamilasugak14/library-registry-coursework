/**
 * HTTP-обробники адміністративної панелі. Усі маршрути доступні лише ролі admin.
 * @module admin/AdminController
 */
import { ROLES } from '@registry/shared';
import { actorOf } from '../../common/http.js';
import { Joi, idParams, paginationQuery } from '../../common/joi.js';

const TAG = 'Адміністрування';

const periodQuery = {
  from: Joi.date().iso().label('Дата від'),
  to: Joi.date().iso().min(Joi.ref('from')).label('Дата до'),
};

const usersQuerySchema = Joi.object({
  search: Joi.string().trim().max(100).allow('').label('Пошук'),
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .label('Роль'),
  blocked: Joi.boolean().label('Заблоковані'),
  ...paginationQuery,
});

const blockSchema = Joi.object({
  reason: Joi.string().trim().min(5).max(500).required().label('Причина блокування'),
});

const roleSchema = Joi.object({
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .required()
    .label('Роль'),
});

const broadcastSchema = Joi.object({
  userId: Joi.number().integer().positive().label('Користувач'),
  title: Joi.string().trim().min(3).max(150).required().label('Заголовок'),
  message: Joi.string().trim().min(5).max(2000).required().label('Текст повідомлення'),
  sendEmail: Joi.boolean().default(false).label('Надіслати листом'),
});

const auditQuerySchema = Joi.object({
  action: Joi.string().trim().max(50).label('Тип дії'),
  userId: Joi.number().integer().positive().label('Користувач'),
  user: Joi.string().trim().max(100).allow('').label('Користувач (ім’я або e-mail)'),
  ...periodQuery,
  ...paginationQuery,
});

const archiveSchema = Joi.object({
  inactiveSince: Joi.date().iso().max('now').required().label('Без активності з'),
  dryRun: Joi.boolean().default(false),
});

const tagSchema = Joi.object({ name: Joi.string().trim().min(1).max(30).required().label('Назва тегу') });

const ecosystemSchema = Joi.object({
  name: Joi.string().trim().min(1).max(50).required().label('Назва'),
  packageManager: Joi.string().trim().min(1).max(30).required().label('Менеджер пакетів'),
  installTemplate: Joi.string()
    .trim()
    .max(200)
    .pattern(/\{package\}/)
    .required()
    .messages({ 'string.pattern.base': 'Шаблон команди має містити плейсхолдер {package}' })
    .label('Шаблон команди встановлення'),
});

export class AdminController {
  /**
   * @param {import('./AdminManager.js').AdminManager} adminManager
   * @param {import('./StatsManager.js').StatsManager} statsManager
   * @param {import('./AuditLogger.js').AuditLogger} auditLogger
   */
  constructor(adminManager, statsManager, auditLogger) {
    this.admin = adminManager;
    this.stats = statsManager;
    this.audit = auditLogger;
  }

  listUsers = async (req, res) => res.json(await this.admin.listUsers(req.query));

  blockUser = async (req, res) =>
    res.json({ user: await this.admin.blockUser(actorOf(req), req.params.id, req.body) });

  unblockUser = async (req, res) =>
    res.json({ user: await this.admin.unblockUser(actorOf(req), req.params.id) });

  changeRole = async (req, res) =>
    res.json({ user: await this.admin.changeRole(actorOf(req), req.params.id, req.body) });

  broadcast = async (req, res) => res.json(await this.admin.broadcast(actorOf(req), req.body));

  statsOverview = async (req, res) => res.json(await this.stats.overview(req.query));

  statsExport = async (req, res) => {
    const { filename, content } = await this.stats.exportCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  };

  auditLog = async (req, res) => res.json(await this.audit.list(req.query));

  archive = async (req, res) => res.json(await this.admin.archiveStale(actorOf(req), req.body));

  listTags = async (req, res) => res.json(await this.admin.listTags());

  createTag = async (req, res) => res.status(201).json(await this.admin.createTag(actorOf(req), req.body));

  deleteTag = async (req, res) => {
    await this.admin.deleteTag(actorOf(req), req.params.id);
    res.status(204).end();
  };

  listEcosystems = async (req, res) => res.json(await this.admin.listEcosystems());

  createEcosystem = async (req, res) =>
    res.status(201).json(await this.admin.createEcosystem(actorOf(req), req.body));

  updateEcosystem = async (req, res) =>
    res.json(await this.admin.updateEcosystem(actorOf(req), req.params.id, req.body));

  deleteEcosystem = async (req, res) => {
    await this.admin.deleteEcosystem(actorOf(req), req.params.id);
    res.status(204).end();
  };

  /** @returns {import('../../gateway/buildRouter.js').RouteDefinition[]} */
  routes() {
    const admin = { tag: TAG, auth: true, roles: [ROLES.ADMIN] };
    return [
      {
        ...admin,
        method: 'get',
        path: '/admin/users',
        summary: 'Список користувачів з пошуком і фільтрами',
        validate: { query: usersQuerySchema },
        responses: { 200: 'Сторінка користувачів' },
        handler: this.listUsers,
      },
      {
        ...admin,
        method: 'patch',
        path: '/admin/users/:id/block',
        summary: 'Блокування користувача з анулюванням його токенів',
        validate: { params: idParams, body: blockSchema },
        responses: { 200: 'Користувача заблоковано', 400: 'Спроба заблокувати себе' },
        handler: this.blockUser,
      },
      {
        ...admin,
        method: 'patch',
        path: '/admin/users/:id/unblock',
        summary: 'Розблокування користувача',
        validate: { params: idParams },
        responses: { 200: 'Користувача розблоковано' },
        handler: this.unblockUser,
      },
      {
        ...admin,
        method: 'patch',
        path: '/admin/users/:id/role',
        summary: 'Зміна ролі користувача',
        validate: { params: idParams, body: roleSchema },
        responses: { 200: 'Роль змінено' },
        handler: this.changeRole,
      },
      {
        ...admin,
        method: 'post',
        path: '/admin/messages',
        summary: 'Системне повідомлення користувачу або всім користувачам',
        validate: { body: broadcastSchema },
        responses: { 200: 'Кількість адресатів' },
        handler: this.broadcast,
      },
      {
        ...admin,
        method: 'get',
        path: '/admin/stats',
        summary: 'Зведена статистика, денна активність і топ-5 авторів',
        validate: { query: Joi.object(periodQuery) },
        responses: { 200: 'Статистика' },
        handler: this.statsOverview,
      },
      {
        ...admin,
        method: 'get',
        path: '/admin/stats/export',
        summary: 'Експорт статистики використання у CSV',
        validate: { query: Joi.object(periodQuery) },
        responses: { 200: 'Файл CSV' },
        handler: this.statsExport,
      },
      {
        ...admin,
        method: 'get',
        path: '/admin/audit',
        summary: 'Журнал дій користувачів',
        validate: { query: auditQuerySchema },
        responses: { 200: 'Сторінка журналу' },
        handler: this.auditLog,
      },
      {
        ...admin,
        method: 'post',
        path: '/admin/libraries/archive',
        summary: 'Масове архівування бібліотек без активності (з режимом попереднього перегляду)',
        validate: { body: archiveSchema },
        responses: { 200: 'Кількість знайдених та архівованих записів' },
        handler: this.archive,
      },
      {
        ...admin,
        method: 'get',
        path: '/admin/tags',
        summary: 'Перелік дозволених тегів',
        responses: { 200: 'Теги з кількістю використань' },
        handler: this.listTags,
      },
      {
        ...admin,
        method: 'post',
        path: '/admin/tags',
        summary: 'Додавання дозволеного тегу',
        validate: { body: tagSchema },
        responses: { 201: 'Тег створено', 409: 'Тег уже існує' },
        handler: this.createTag,
      },
      {
        ...admin,
        method: 'delete',
        path: '/admin/tags/:id',
        summary: 'Видалення тегу',
        validate: { params: idParams },
        responses: { 204: 'Тег видалено' },
        handler: this.deleteTag,
      },
      {
        ...admin,
        method: 'get',
        path: '/admin/ecosystems',
        summary: 'Перелік мов програмування / екосистем',
        responses: { 200: 'Екосистеми з кількістю бібліотек' },
        handler: this.listEcosystems,
      },
      {
        ...admin,
        method: 'post',
        path: '/admin/ecosystems',
        summary: 'Додавання екосистеми',
        validate: { body: ecosystemSchema },
        responses: { 201: 'Екосистему створено', 409: 'Назва зайнята' },
        handler: this.createEcosystem,
      },
      {
        ...admin,
        method: 'put',
        path: '/admin/ecosystems/:id',
        summary: 'Редагування екосистеми',
        validate: { params: idParams, body: ecosystemSchema },
        responses: { 200: 'Екосистему оновлено' },
        handler: this.updateEcosystem,
      },
      {
        ...admin,
        method: 'delete',
        path: '/admin/ecosystems/:id',
        summary: 'Видалення екосистеми, що не використовується',
        validate: { params: idParams },
        responses: { 204: 'Видалено', 409: 'Екосистема використовується' },
        handler: this.deleteEcosystem,
      },
    ];
  }
}
