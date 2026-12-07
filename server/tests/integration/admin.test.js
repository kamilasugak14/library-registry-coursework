import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { PASSWORD, createTestContext } from '../helpers/context.js';

describe('Адміністрування (FR-21, FR-22, FR-39, FR-40)', () => {
  let ctx;
  let admin;
  let user;

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = ctx.admin;
    user = await ctx.createUser({ email: 'taras@test.dev', displayName: 'Тарас' });
    await ctx.createUser({ email: 'iryna@test.dev', displayName: 'Ірина' });
  });

  afterAll(() => ctx.close());

  describe('користувачі', () => {
    it('шукає користувачів за e-mail або іменем', async () => {
      const res = await ctx.api.get('/api/admin/users').query({ search: 'taras' }).set(ctx.auth(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.items.map((u) => u.email)).toEqual(['taras@test.dev']);
      expect(res.body.items[0]).toHaveProperty('librariesCount', 0);

      const admins = await ctx.api
        .get('/api/admin/users')
        .query({ role: 'admin' })
        .set(ctx.auth(admin.token));
      expect(admins.body.total).toBe(1);
    });

    it('звичайний користувач не має доступу до адмін-панелі', async () => {
      expect((await ctx.api.get('/api/admin/users').set(ctx.auth(user.token))).status).toBe(403);
    });

    it('не дозволяє заблокувати себе або іншого адміністратора', async () => {
      const self = await ctx.api
        .patch(`/api/admin/users/${admin.user.id}/block`)
        .set(ctx.auth(admin.token))
        .send({ reason: 'Перевірка обмежень' });
      expect(self.status).toBe(400);

      const other = await ctx.createUser({ email: 'second-admin@test.dev', role: 'admin' });
      const res = await ctx.api
        .patch(`/api/admin/users/${other.user.id}/block`)
        .set(ctx.auth(admin.token))
        .send({ reason: 'Перевірка обмежень' });
      expect(res.status).toBe(409);
    });

    it('блокування анулює токени та забороняє вхід; розблокування відновлює доступ', async () => {
      const res = await ctx.api
        .patch(`/api/admin/users/${user.user.id}/block`)
        .set(ctx.auth(admin.token))
        .send({ reason: 'Розміщення спаму у відгуках' });
      expect(res.status).toBe(200);
      expect(res.body.user.isBlocked).toBe(true);

      expect((await ctx.api.get('/api/users/me').set(ctx.auth(user.token))).status).toBe(401);
      const login = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'taras@test.dev', password: PASSWORD });
      expect(login.status).toBe(403);

      const audit = await ctx.models.AuditLog.findOne({ where: { action: 'user.block' } });
      expect(audit.details.reason).toBe('Розміщення спаму у відгуках');

      await ctx.api.patch(`/api/admin/users/${user.user.id}/unblock`).set(ctx.auth(admin.token));
      const relogin = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'taras@test.dev', password: PASSWORD });
      expect(relogin.status).toBe(200);
      user.token = relogin.body.token;
    });

    it('змінює роль користувача та вимагає повторного входу', async () => {
      const res = await ctx.api
        .patch(`/api/admin/users/${user.user.id}/role`)
        .set(ctx.auth(admin.token))
        .send({ role: 'admin' });
      expect(res.body.user.role).toBe('admin');
      await ctx.api
        .patch(`/api/admin/users/${user.user.id}/role`)
        .set(ctx.auth(admin.token))
        .send({ role: 'user' });
      expect((await ctx.api.get('/api/users/me').set(ctx.auth(user.token))).status).toBe(401);
      const relogin = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'taras@test.dev', password: PASSWORD });
      user.token = relogin.body.token;

      const missing = await ctx.api
        .patch('/api/admin/users/9999/role')
        .set(ctx.auth(admin.token))
        .send({ role: 'user' });
      expect(missing.status).toBe(404);
    });
  });

  describe('системні повідомлення', () => {
    it('надсилає повідомлення всім активним користувачам із дублюванням листом', async () => {
      const before = ctx.mail.messages.length;
      const res = await ctx.api
        .post('/api/admin/messages')
        .set(ctx.auth(admin.token))
        .send({ title: 'Оновлення реєстру', message: 'Додано фільтрацію за тегами', sendEmail: true });
      expect(res.status).toBe(200);
      const users = await ctx.models.User.count({ where: { isBlocked: false } });
      expect(res.body).toEqual({ recipients: users, emailed: users });
      expect(ctx.mail.messages.length - before).toBe(users);
    });

    it('повертає 404 для неіснуючого адресата', async () => {
      const res = await ctx.api
        .post('/api/admin/messages')
        .set(ctx.auth(admin.token))
        .send({ userId: 9999, title: 'Тест', message: 'Повідомлення' });
      expect(res.status).toBe(404);
    });

    it('збій SMTP не перериває розсилку', async () => {
      ctx.mail.fail = true;
      const res = await ctx.api
        .post('/api/admin/messages')
        .set(ctx.auth(admin.token))
        .send({ userId: user.user.id, title: 'Тест', message: 'Перевірка збою пошти', sendEmail: true });
      ctx.mail.fail = false;
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ recipients: 1, emailed: 0 });
    });
  });

  describe('статистика та журнал', () => {
    it('повертає зведені показники та денну активність за 30 днів', async () => {
      await ctx.createLibrary(user.token);
      const res = await ctx.api.get('/api/admin/stats').set(ctx.auth(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.series).toHaveLength(30);
      expect(res.body.totals).toMatchObject({ libraries: 1, requests: 1, pendingRequests: 0 });
      expect(res.body.totals.users).toBeGreaterThanOrEqual(3);
      const today = res.body.series.at(-1);
      expect(today.registrations).toBeGreaterThanOrEqual(3);
      expect(res.body.topAuthors[0]).toMatchObject({ displayName: 'Тарас', libraries: 1 });
    });

    it('валідує період (дата «до» не раніше дати «від»)', async () => {
      const res = await ctx.api
        .get('/api/admin/stats')
        .query({ from: '2026-05-10', to: '2026-05-01' })
        .set(ctx.auth(admin.token));
      expect(res.status).toBe(400);
    });

    it('експортує статистику у CSV з BOM і заголовком', async () => {
      const res = await ctx.api
        .get('/api/admin/stats/export')
        .query({ from: '2026-01-01', to: '2026-01-03' })
        .set(ctx.auth(admin.token));
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toMatch(/text\/csv/);
      expect(res.headers['content-disposition']).toContain('statistics_2026-01-01_2026-01-03.csv');
      const lines = res.text
        .replace(/^\uFEFF/, '')
        .trim()
        .split('\r\n');
      expect(lines[0]).toBe('Дата,Реєстрації,Нові бібліотеки,Заявки на модерацію,Входи в систему');
      expect(lines).toHaveLength(4);
      expect(lines[1]).toBe('2026-01-01,0,0,0,0');
    });

    it('фільтрує журнал дій за типом і користувачем', async () => {
      const res = await ctx.api
        .get('/api/admin/audit')
        .query({ action: 'auth.login', userId: user.user.id })
        .set(ctx.auth(admin.token));
      expect(res.status).toBe(200);
      expect(res.body.total).toBeGreaterThanOrEqual(1);
      expect(res.body.items.every((item) => item.action === 'auth.login')).toBe(true);
      expect(res.body.items[0].user.email).toBe('taras@test.dev');

      const byText = await ctx.api
        .get('/api/admin/audit')
        .query({ action: 'auth.login', user: 'TARAS@' })
        .set(ctx.auth(admin.token));
      expect(byText.body.total).toBe(res.body.total);
    });
  });

  describe('архівування та довідники', () => {
    it('знаходить і архівує бібліотеки без активності', async () => {
      const library = await ctx.models.Library.findOne({ where: { status: 'published' } });
      await ctx.db.sequelize.query('UPDATE libraries SET updated_at = :date WHERE id = :id', {
        replacements: { date: '2025-01-01 00:00:00.000 +00:00', id: library.id },
      });

      const preview = await ctx.api
        .post('/api/admin/libraries/archive')
        .set(ctx.auth(admin.token))
        .send({ inactiveSince: '2025-06-01', dryRun: true });
      expect(preview.body).toMatchObject({ count: 1, archived: 0 });
      expect(preview.body.preview[0].id).toBe(library.id);

      const res = await ctx.api
        .post('/api/admin/libraries/archive')
        .set(ctx.auth(admin.token))
        .send({ inactiveSince: '2025-06-01' });
      expect(res.body.archived).toBe(1);
      await library.reload();
      expect(library.status).toBe('archived');
      expect((await ctx.api.get('/api/libraries')).body.total).toBe(0);
    });

    it('керує переліком дозволених тегів', async () => {
      const created = await ctx.api
        .post('/api/admin/tags')
        .set(ctx.auth(admin.token))
        .send({ name: 'Machine Learning' });
      expect(created.status).toBe(201);
      expect(created.body.name).toBe('machine-learning');

      const duplicate = await ctx.api
        .post('/api/admin/tags')
        .set(ctx.auth(admin.token))
        .send({ name: 'machine learning' });
      expect(duplicate.status).toBe(409);

      const list = await ctx.api.get('/api/admin/tags').set(ctx.auth(admin.token));
      const web = list.body.items.find((tag) => tag.name === 'web');
      expect(web.usage).toBe(1);

      expect((await ctx.api.delete(`/api/admin/tags/${web.id}`).set(ctx.auth(admin.token))).status).toBe(204);
      expect(await ctx.models.LibraryTag.count({ where: { tagId: web.id } })).toBe(0);
      expect((await ctx.api.get('/api/meta')).body.tags).not.toContain('web');
    });

    it('керує екосистемами та забороняє видалення використовуваних', async () => {
      const created = await ctx.api
        .post('/api/admin/ecosystems')
        .set(ctx.auth(admin.token))
        .send({ name: 'Rust', packageManager: 'cargo', installTemplate: 'cargo add {package}' });
      expect(created.status).toBe(201);

      const invalid = await ctx.api
        .post('/api/admin/ecosystems')
        .set(ctx.auth(admin.token))
        .send({ name: 'Go', packageManager: 'go', installTemplate: 'go get' });
      expect(invalid.status).toBe(400);

      const updated = await ctx.api
        .put(`/api/admin/ecosystems/${created.body.id}`)
        .set(ctx.auth(admin.token))
        .send({ name: 'Rust', packageManager: 'Cargo', installTemplate: 'cargo add {package}' });
      expect(updated.body.packageManager).toBe('Cargo');

      const conflict = await ctx.api
        .put(`/api/admin/ecosystems/${created.body.id}`)
        .set(ctx.auth(admin.token))
        .send({ name: 'Python', packageManager: 'pip', installTemplate: 'pip install {package}' });
      expect(conflict.status).toBe(409);

      const used = await ctx.api.delete('/api/admin/ecosystems/1').set(ctx.auth(admin.token));
      expect(used.status).toBe(409);
      expect(
        (await ctx.api.delete(`/api/admin/ecosystems/${created.body.id}`).set(ctx.auth(admin.token))).status,
      ).toBe(204);
      const list = await ctx.api.get('/api/admin/ecosystems').set(ctx.auth(admin.token));
      expect(list.body.items.map((e) => e.name)).toEqual(['JavaScript', 'Python']);
    });
  });
});
