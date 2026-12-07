import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { PASSWORD, createTestContext } from '../helpers/context.js';

describe('Автентифікація (FR-2 – FR-5, FR-37, FR-38)', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(() => ctx.close());

  const registration = (overrides = {}) => ({
    email: 'olena@example.com',
    displayName: 'Олена',
    password: 'Qwerty123',
    acceptTerms: true,
    ...overrides,
  });

  describe('реєстрація', () => {
    it('створює користувача з роллю user і не повертає хеш пароля', async () => {
      const res = await ctx.api.post('/api/auth/register').send(registration());
      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({ email: 'olena@example.com', role: 'user' });
      expect(res.body.user.passwordHash).toBeUndefined();

      const stored = await ctx.models.User.scope('withPassword').findOne({
        where: { email: 'olena@example.com' },
      });
      expect(stored.passwordHash).toMatch(/^\$2[aby]\$/);
    });

    it('нормалізує e-mail і відхиляє повторну реєстрацію (409)', async () => {
      const res = await ctx.api
        .post('/api/auth/register')
        .send(registration({ email: ' OLENA@example.com ' }));
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
    });

    it('повертає помилки за кожним некоректним полем', async () => {
      const res = await ctx.api
        .post('/api/auth/register')
        .send({ email: 'not-an-email', displayName: 'A', password: 'short', acceptTerms: false });
      expect(res.status).toBe(400);
      const fields = res.body.error.details.map((detail) => detail.field);
      expect(fields).toEqual(expect.arrayContaining(['email', 'displayName', 'password', 'acceptTerms']));
      expect(res.body.error.details.find((d) => d.field === 'acceptTerms').message).toBe(
        'Необхідно погодитися з умовами сервісу',
      );
    });

    it('вимагає в паролі літеру та цифру', async () => {
      const res = await ctx.api
        .post('/api/auth/register')
        .send(registration({ email: 'digits@example.com', password: '12345678' }));
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].message).toMatch(/літеру та одну цифру/);
    });
  });

  describe('вхід і вихід', () => {
    it('видає JWT на 24 години', async () => {
      const res = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'olena@example.com', password: 'Qwerty123' });
      expect(res.status).toBe(200);
      expect(res.body.expiresIn).toBe('24h');
      const payload = jwt.decode(res.body.token);
      expect(payload.exp - payload.iat).toBe(24 * 60 * 60);
      expect(res.body.user.lastLoginAt).toBeTruthy();
    });

    it('з опцією «Запам’ятати мене» видає токен на 30 днів', async () => {
      const res = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'olena@example.com', password: 'Qwerty123', remember: true });
      const payload = jwt.decode(res.body.token);
      expect(payload.exp - payload.iat).toBe(30 * 24 * 60 * 60);
    });

    it('не розкриває, що саме неправильно – e-mail чи пароль', async () => {
      const wrongPassword = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'olena@example.com', password: 'Wrong1234' });
      const unknownEmail = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'nobody@example.com', password: 'Wrong1234' });
      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body.error.message).toBe(unknownEmail.body.error.message);
    });

    it('фіксує невдалі спроби входу в журналі аудиту', async () => {
      const failed = await ctx.models.AuditLog.count({ where: { action: 'auth.login_failed' } });
      expect(failed).toBeGreaterThanOrEqual(2);
    });

    it('після виходу попередній токен стає недійсним', async () => {
      const { token } = await ctx.createUser({ email: 'logout@example.com' });
      expect((await ctx.api.get('/api/users/me').set(ctx.auth(token))).status).toBe(200);

      expect((await ctx.api.post('/api/auth/logout').set(ctx.auth(token))).status).toBe(204);
      const after = await ctx.api.get('/api/users/me').set(ctx.auth(token));
      expect(after.status).toBe(401);
    });

    it('заблокований користувач не може увійти (403)', async () => {
      const { user } = await ctx.createUser({ email: 'blocked@example.com' });
      await user.update({ isBlocked: true });
      const res = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'blocked@example.com', password: PASSWORD });
      expect(res.status).toBe(403);
    });
  });

  describe('відновлення пароля', () => {
    it('відповідає нейтрально для неіснуючої адреси і не надсилає листа', async () => {
      const before = ctx.mail.messages.length;
      const res = await ctx.api.post('/api/auth/forgot-password').send({ email: 'ghost@example.com' });
      expect(res.status).toBe(200);
      expect(ctx.mail.messages.length).toBe(before);
    });

    it('надсилає одноразове посилання та дозволяє встановити новий пароль', async () => {
      const { token: oldToken } = await ctx.createUser({ email: 'reset@example.com' });
      const res = await ctx.api.post('/api/auth/forgot-password').send({ email: 'reset@example.com' });
      expect(res.status).toBe(200);

      const [letter] = ctx.mail.to('reset@example.com');
      const resetToken = letter.text.match(/reset-password\?token=([\w-]+)/)[1];
      expect(resetToken.length).toBeGreaterThanOrEqual(43); // 32 байти у base64url

      // У БД зберігається лише хеш токена
      const stored = await ctx.models.PasswordResetToken.findOne();
      expect(stored.tokenHash).not.toBe(resetToken);
      expect(stored.tokenHash).toHaveLength(64);

      const reset = await ctx.api
        .post('/api/auth/reset-password')
        .send({ token: resetToken, password: 'NewPass123' });
      expect(reset.status).toBe(200);

      // Старі сесії анульовано, новий пароль працює
      expect((await ctx.api.get('/api/users/me').set(ctx.auth(oldToken))).status).toBe(401);
      const login = await ctx.api
        .post('/api/auth/login')
        .send({ email: 'reset@example.com', password: 'NewPass123' });
      expect(login.status).toBe(200);

      // Повторне використання посилання неможливе
      const again = await ctx.api
        .post('/api/auth/reset-password')
        .send({ token: resetToken, password: 'Other123' });
      expect(again.status).toBe(400);
    });

    it('відхиляє прострочений токен', async () => {
      await ctx.createUser({ email: 'expired@example.com' });
      await ctx.api.post('/api/auth/forgot-password').send({ email: 'expired@example.com' });
      const [letter] = ctx.mail.to('expired@example.com');
      const resetToken = letter.text.match(/token=([\w-]+)/)[1];
      await ctx.models.PasswordResetToken.update(
        { expiresAt: new Date(Date.now() - 1000) },
        { where: { usedAt: null } },
      );
      const res = await ctx.api
        .post('/api/auth/reset-password')
        .send({ token: resetToken, password: 'NewPass123' });
      expect(res.status).toBe(400);
      expect(res.body.error.message).toMatch(/термін його дії минув/);
    });
  });
});
