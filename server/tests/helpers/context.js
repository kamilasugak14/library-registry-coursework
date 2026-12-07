/**
 * Тестове оточення: окремий екземпляр застосунку з власною БД для кожного файлу тестів.
 * За замовчуванням використовується SQLite у пам'яті; у CI ті самі тести запускаються
 * з PostgreSQL (DB_DIALECT=postgres). Зовнішні інтеграції підмінено фейками:
 * пошта накопичує листи в масиві, GitHub API відповідає заданими статусами.
 */
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createLogger } from '../../src/common/logger.js';
import { loadConfig } from '../../src/config/index.js';
import { createContainer } from '../../src/container.js';
import { createDatabase, initSchema } from '../../src/db/index.js';

export const PASSWORD = 'Secret123!';

/** Поштовий транспорт, що зберігає листи замість відправлення. */
export class FakeMailTransport {
  constructor() {
    this.messages = [];
    this.fail = false;
  }

  async sendMail(message) {
    if (this.fail) throw new Error('SMTP недоступний');
    this.messages.push(message);
    return { messageId: String(this.messages.length) };
  }

  to(email) {
    return this.messages.filter((message) => message.to === email);
  }
}

/** Базова валідна форма бібліотеки. */
export const libraryPayload = (overrides = {}) => ({
  name: 'Express',
  packageName: 'express',
  version: '4.21.2',
  ecosystemId: 1,
  license: 'MIT',
  repositoryUrl: 'https://github.com/expressjs/express',
  description: 'Мінімалістичний веб-фреймворк для Node.js з маршрутизацією та middleware',
  tags: ['web', 'http'],
  ...overrides,
});

/**
 * Створює тестове оточення.
 * @param {{github?: Record<string, number|'error'>, env?: object}} [options]
 *   github – статуси відповідей GitHub API за шляхом owner/repo (за замовчуванням 200)
 */
export async function createTestContext({ github = {}, env = {} } = {}) {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    BCRYPT_ROUNDS: '4',
    GITHUB_VERIFY: 'true',
    CLIENT_URL: 'http://localhost:5173',
    ...env,
  });
  const logger = createLogger({ level: 'silent' });
  const db = createDatabase(config.db, logger);
  await initSchema(db, { force: true });

  const mail = new FakeMailTransport();
  const githubCalls = [];
  const fetchImpl = async (url) => {
    const repo = decodeURIComponent(url.split('/repos/')[1] ?? '');
    githubCalls.push(repo);
    const status = github[repo] ?? 200;
    if (status === 'error') throw new Error('network error');
    return { status };
  };

  const container = createContainer({ config, db, logger, mailTransport: mail, fetchImpl });
  const app = createApp(container);
  const api = request(app);
  const { models } = db;

  await models.Ecosystem.bulkCreate([
    { name: 'JavaScript', packageManager: 'npm', installTemplate: 'npm install {package}' },
    { name: 'Python', packageManager: 'pip', installTemplate: 'pip install {package}' },
  ]);
  await models.Tag.bulkCreate(
    ['web', 'http', 'testing', 'orm', 'utilities', 'data-science'].map((name) => ({ name })),
  );

  const ctx = {
    config,
    db,
    models,
    container,
    app,
    api,
    mail,
    githubCalls,

    /** Заголовок авторизації. */
    auth: (token) => ({ Authorization: `Bearer ${token}` }),

    /** Реєструє користувача напряму в БД і повертає його разом із токеном. */
    async createUser({
      email,
      displayName = 'Тестовий користувач',
      role = 'user',
      password = PASSWORD,
    } = {}) {
      const address = email ?? `user${Math.random().toString(36).slice(2, 10)}@test.dev`;
      const user = await models.User.create({
        email: address,
        displayName,
        role,
        passwordHash: await container.passwordHasher.hash(password),
      });
      const response = await api.post('/api/auth/login').send({ email: address, password });
      return { user, token: response.body.token, email: address };
    },

    /** Створює бібліотеку від імені користувача та (опційно) схвалює її адміністратором. */
    async createLibrary(token, overrides = {}, { approve = true, adminToken } = {}) {
      const created = await api.post('/api/libraries').set(ctx.auth(token)).send(libraryPayload(overrides));
      if (created.status !== 201)
        throw new Error(`Не вдалося створити бібліотеку: ${JSON.stringify(created.body)}`);
      const { library } = created.body;
      if (approve) {
        const moderationRequest = await models.ModerationRequest.findOne({
          where: { libraryId: library.id },
        });
        const approved = await api
          .post(`/api/moderation/requests/${moderationRequest.id}/approve`)
          .set(ctx.auth(adminToken ?? ctx.admin.token))
          .send({});
        if (approved.status !== 200) throw new Error(`Не вдалося схвалити: ${JSON.stringify(approved.body)}`);
      }
      return library;
    },

    close: () => db.sequelize.close(),
  };

  ctx.admin = await ctx.createUser({ email: 'admin@test.dev', displayName: 'Адміністратор', role: 'admin' });
  return ctx;
}
