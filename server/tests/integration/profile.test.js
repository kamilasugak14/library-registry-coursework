import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { PASSWORD, createTestContext } from '../helpers/context.js';

describe('Особистий кабінет, закладки та сповіщення (FR-23 – FR-26, FR-31 – FR-33)', () => {
  let ctx;
  let user;
  let library;

  beforeAll(async () => {
    ctx = await createTestContext();
    user = await ctx.createUser({ email: 'me@test.dev', displayName: 'Каміла' });
    const author = await ctx.createUser({ email: 'author@test.dev' });
    library = await ctx.createLibrary(author.token);
  });

  afterAll(() => ctx.close());

  describe('профіль', () => {
    it('повертає профіль зі статистикою активності', async () => {
      const res = await ctx.api.get('/api/users/me').set(ctx.auth(user.token));
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ email: 'me@test.dev', displayName: 'Каміла' });
      expect(res.body.stats).toMatchObject({ reviewsCount: 0, bookmarksCount: 0, averageRating: 0 });
      expect(res.body.stats.libraries.all).toBe(0);
    });

    it('оновлює ім’я та перевіряє унікальність e-mail', async () => {
      const ok = await ctx.api
        .patch('/api/users/me')
        .set(ctx.auth(user.token))
        .send({ displayName: 'Каміла С.' });
      expect(ok.body.user.displayName).toBe('Каміла С.');
      const conflict = await ctx.api
        .patch('/api/users/me')
        .set(ctx.auth(user.token))
        .send({ email: 'author@test.dev' });
      expect(conflict.status).toBe(409);
      const empty = await ctx.api.patch('/api/users/me').set(ctx.auth(user.token)).send({});
      expect(empty.status).toBe(400);
    });

    it('змінює e-mail на вільний', async () => {
      const res = await ctx.api
        .patch('/api/users/me')
        .set(ctx.auth(user.token))
        .send({ email: 'New@Test.dev' });
      expect(res.body.user.email).toBe('new@test.dev');
    });

    it('зміна пароля вимагає правильний поточний пароль і видає новий токен', async () => {
      const wrong = await ctx.api
        .patch('/api/users/me/password')
        .set(ctx.auth(user.token))
        .send({ currentPassword: 'Wrong1234', newPassword: 'Another123' });
      expect(wrong.status).toBe(400);
      expect(wrong.body.error.details[0].field).toBe('currentPassword');

      const same = await ctx.api
        .patch('/api/users/me/password')
        .set(ctx.auth(user.token))
        .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
      expect(same.status).toBe(400);

      const res = await ctx.api
        .patch('/api/users/me/password')
        .set(ctx.auth(user.token))
        .send({ currentPassword: PASSWORD, newPassword: 'Another123' });
      expect(res.status).toBe(200);
      expect((await ctx.api.get('/api/users/me').set(ctx.auth(user.token))).status).toBe(401);
      user.token = res.body.token;
      expect((await ctx.api.get('/api/users/me').set(ctx.auth(user.token))).status).toBe(200);
    });

    it('зберігає налаштування email-сповіщень', async () => {
      const res = await ctx.api
        .patch('/api/users/me/preferences')
        .set(ctx.auth(user.token))
        .send({ notifyReviews: false });
      expect(res.body.user.notifyReviews).toBe(false);
    });
  });

  describe('закладки', () => {
    it('додає бібліотеку до збережених ідемпотентно', async () => {
      const first = await ctx.api.post(`/api/bookmarks/${library.id}`).set(ctx.auth(user.token));
      const second = await ctx.api.post(`/api/bookmarks/${library.id}`).set(ctx.auth(user.token));
      expect(first.status).toBe(201);
      expect(second.status).toBe(200);
      expect(await ctx.models.Bookmark.count()).toBe(1);
    });

    it('показує збережені бібліотеки та позначку в деталях', async () => {
      const list = await ctx.api.get('/api/bookmarks').set(ctx.auth(user.token));
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({ id: library.id, name: 'Express' });
      expect(list.body.items[0].savedAt).toBeTruthy();

      const details = await ctx.api.get(`/api/libraries/${library.id}`).set(ctx.auth(user.token));
      expect(details.body.viewer.isBookmarked).toBe(true);
    });

    it('не дозволяє зберегти неіснуючу бібліотеку', async () => {
      expect((await ctx.api.post('/api/bookmarks/9999').set(ctx.auth(user.token))).status).toBe(404);
    });

    it('видаляє бібліотеку зі збережених', async () => {
      const res = await ctx.api.delete(`/api/bookmarks/${library.id}`).set(ctx.auth(user.token));
      expect(res.body.isBookmarked).toBe(false);
      expect((await ctx.api.get('/api/bookmarks').set(ctx.auth(user.token))).body.items).toHaveLength(0);
    });
  });

  describe('сповіщення', () => {
    beforeAll(async () => {
      await ctx.api.post('/api/admin/messages').set(ctx.auth(ctx.admin.token)).send({
        userId: user.user.id,
        title: 'Технічні роботи',
        message: 'Сервіс буде недоступний 10 хвилин',
      });
      await ctx.api
        .post('/api/admin/messages')
        .set(ctx.auth(ctx.admin.token))
        .send({ userId: user.user.id, title: 'Оновлення', message: 'Додано порівняння бібліотек' });
    });

    it('повертає останні сповіщення та лічильник непрочитаних', async () => {
      const res = await ctx.api.get('/api/notifications').set(ctx.auth(user.token));
      expect(res.body.unread).toBe(2);
      expect(res.body.items[0].title).toBe('Оновлення');
      const count = await ctx.api.get('/api/notifications/unread-count').set(ctx.auth(user.token));
      expect(count.body.unread).toBe(2);
    });

    it('позначає одне та всі сповіщення як прочитані', async () => {
      const { body } = await ctx.api.get('/api/notifications').set(ctx.auth(user.token));
      const one = await ctx.api
        .patch(`/api/notifications/${body.items[0].id}/read`)
        .set(ctx.auth(user.token));
      expect(one.body.isRead).toBe(true);

      const all = await ctx.api.post('/api/notifications/read-all').set(ctx.auth(user.token));
      expect(all.body.updated).toBe(1);
      expect(
        (await ctx.api.get('/api/notifications/unread-count').set(ctx.auth(user.token))).body.unread,
      ).toBe(0);
    });

    it('не дає доступу до чужих сповіщень', async () => {
      const other = await ctx.createUser({ email: 'other@test.dev' });
      const notification = await ctx.models.Notification.findOne({ where: { userId: user.user.id } });
      const res = await ctx.api
        .patch(`/api/notifications/${notification.id}/read`)
        .set(ctx.auth(other.token));
      expect(res.status).toBe(404);
    });
  });
});
