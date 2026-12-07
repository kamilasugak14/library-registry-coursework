import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import jwt from 'jsonwebtoken';
import { createTestContext } from '../helpers/context.js';

describe('API Gateway: безпека, помилки, документація', () => {
  let ctx;

  beforeAll(async () => {
    ctx = await createTestContext();
  });

  afterAll(() => ctx.close());

  it('перевіряє стан сервісу та БД', async () => {
    const res = await ctx.api.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('додає захисні HTTP-заголовки та не розкриває технологію сервера', async () => {
    const res = await ctx.api.get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('повертає 404 у єдиному форматі для невідомого маршруту', async () => {
    const res = await ctx.api.get('/api/unknown');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('повертає 400 для некоректного JSON', async () => {
    const res = await ctx.api
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BAD_JSON');
  });

  it('відхиляє токени з чужим підписом, простроченим строком або службового призначення', async () => {
    const forged = jwt.sign({ sub: String(ctx.admin.user.id), role: 'admin', tv: 0 }, 'other-secret');
    const expired = jwt.sign(
      { sub: String(ctx.admin.user.id), role: 'admin', tv: 0 },
      ctx.config.jwt.secret,
      {
        expiresIn: -10,
      },
    );
    const purpose = ctx.container.tokenService.issuePurposeToken(ctx.admin.user.id, 'unsubscribe');

    // eslint-disable-next-line no-restricted-syntax
    for (const token of [forged, expired, purpose, 'not-a-jwt']) {
      // eslint-disable-next-line no-await-in-loop
      const res = await ctx.api.get('/api/admin/users').set(ctx.auth(token));
      expect(res.status).toBe(401);
    }
    const noScheme = await ctx.api.get('/api/users/me').set('Authorization', ctx.admin.token);
    expect(noScheme.status).toBe(401);
  });

  it('за необов’язкової автентифікації недійсний токен обробляється як гість', async () => {
    const author = await ctx.createUser({ email: 'author@test.dev' });
    const library = await ctx.createLibrary(author.token);
    const res = await ctx.api.get(`/api/libraries/${library.id}`).set(ctx.auth('broken-token'));
    expect(res.status).toBe(200);
    expect(res.body.viewer).toBeUndefined();
  });

  it('перевіряє тип ідентифікатора у шляху', async () => {
    const res = await ctx.api.get('/api/libraries/abc');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('id');
  });

  describe('документація OpenAPI', () => {
    let spec;

    beforeAll(async () => {
      spec = (await ctx.api.get('/api/openapi.json')).body;
    });

    it('відповідає специфікації OpenAPI 3.0 та описує схему JWT', () => {
      expect(spec.openapi).toMatch(/^3\.0/);
      expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
    });

    it('документує кожен зареєстрований маршрут', () => {
      const documented = Object.entries(spec.paths).flatMap(([path, methods]) =>
        Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
      );
      const registered = ctx.container.routes.map(
        (route) => `${route.method.toUpperCase()} /api${route.path.replace(/:(\w+)/g, '{$1}')}`,
      );
      expect(documented).toEqual(expect.arrayContaining(registered));
      expect(documented.length).toBe(registered.length + 1); // + /api/health
    });

    it('генерує схеми тіла запиту з правил валідації', () => {
      const body = spec.paths['/api/libraries'].post.requestBody.content['application/json'].schema;
      expect(body.required).toEqual(
        expect.arrayContaining(['name', 'version', 'ecosystemId', 'license', 'repositoryUrl', 'description']),
      );
      expect(body.properties.license.enum).toContain('MIT');
      expect(body.properties.description).toMatchObject({ minLength: 20, maxLength: 1000 });
      expect(body.properties.repositoryUrl.format).toBe('uri');
      expect(body.properties.tags).toMatchObject({ type: 'array', maxItems: 8, uniqueItems: true });

      const search = spec.paths['/api/libraries'].get.parameters;
      expect(search.find((p) => p.name === 'tags')).toMatchObject({
        in: 'query',
        style: 'form',
        explode: false,
      });
      expect(spec.paths['/api/libraries/{id}'].get.parameters[0]).toMatchObject({
        in: 'path',
        required: true,
      });
    });

    it('позначає захищені маршрути та типові відповіді помилок', () => {
      const moderation = spec.paths['/api/moderation/requests'].get;
      expect(moderation.security).toEqual([{ bearerAuth: [] }]);
      expect(Object.keys(moderation.responses)).toEqual(expect.arrayContaining(['200', '400', '401', '403']));
    });

    it('віддає інтерактивну сторінку Swagger UI', async () => {
      const res = await ctx.api.get('/api/docs/');
      expect(res.status).toBe(200);
      expect(res.text).toContain('swagger');
    });
  });
});
