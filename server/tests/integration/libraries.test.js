import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createTestContext, libraryPayload } from '../helpers/context.js';

describe('Керування бібліотеками (FR-10 – FR-14, FR-27 – FR-30)', () => {
  let ctx;
  let author;
  let stranger;

  beforeAll(async () => {
    ctx = await createTestContext({
      github: { 'ghost/missing': 404, 'flaky/repo': 'error' },
    });
    author = await ctx.createUser({ email: 'author@test.dev', displayName: 'Автор' });
    stranger = await ctx.createUser({ email: 'stranger@test.dev', displayName: 'Сторонній' });
  });

  afterAll(() => ctx.close());

  describe('додавання', () => {
    it('створює запис зі статусом pending і заявку на модерацію', async () => {
      const res = await ctx.api.post('/api/libraries').set(ctx.auth(author.token)).send(libraryPayload());
      expect(res.status).toBe(201);
      expect(res.body.library).toMatchObject({
        status: 'pending',
        isVerified: true,
        installCommand: 'npm install express',
        tags: ['http', 'web'],
      });
      const request = await ctx.models.ModerationRequest.findOne({
        where: { libraryId: res.body.library.id },
      });
      expect(request).toMatchObject({ type: 'create', status: 'pending' });
      expect(ctx.githubCalls).toContain('expressjs/express');
    });

    it('неопублікований запис не видно в каталозі та стороннім користувачам', async () => {
      const [library] = await ctx.models.Library.findAll();
      const catalog = await ctx.api.get('/api/libraries');
      expect(catalog.body.total).toBe(0);
      expect((await ctx.api.get(`/api/libraries/${library.id}`)).status).toBe(404);
      expect((await ctx.api.get(`/api/libraries/${library.id}`).set(ctx.auth(stranger.token))).status).toBe(
        404,
      );
      const own = await ctx.api.get(`/api/libraries/${library.id}`).set(ctx.auth(author.token));
      expect(own.status).toBe(200);
      expect(own.body.viewer.isOwner).toBe(true);
    });

    it('без токена повертає 401', async () => {
      const res = await ctx.api.post('/api/libraries').send(libraryPayload());
      expect(res.status).toBe(401);
    });

    it('валідує URL, версію й ліцензію', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(libraryPayload({ repositoryUrl: 'github.com/a/b', version: 'latest', license: 'WTFPL' }));
      expect(res.status).toBe(400);
      const fields = res.body.error.details.map((d) => d.field);
      expect(fields).toEqual(expect.arrayContaining(['repositoryUrl', 'version', 'license']));
    });

    it('дозволяє лише теги з переліку адміністратора', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(libraryPayload({ packageName: 'other', tags: ['web', 'blockchain'] }));
      expect(res.status).toBe(400);
      expect(res.body.error.details[0]).toMatchObject({ field: 'tags' });
      expect(res.body.error.details[0].message).toMatch(/blockchain/);
    });

    it('відхиляє дублікат пакета в тій самій екосистемі (без урахування регістру)', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(stranger.token))
        .send(libraryPayload({ packageName: 'EXPRESS' }));
      expect(res.status).toBe(409);
    });

    it('відхиляє неіснуючий репозиторій GitHub', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(libraryPayload({ packageName: 'missing', repositoryUrl: 'https://github.com/ghost/missing' }));
      expect(res.status).toBe(400);
      expect(res.body.error.details[0].field).toBe('repositoryUrl');
    });

    it('за недоступності GitHub API зберігає запис без позначки верифікації', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Flaky',
            packageName: 'flaky',
            repositoryUrl: 'https://github.com/flaky/repo',
          }),
        );
      expect(res.status).toBe(201);
      expect(res.body.library.isVerified).toBe(false);
    });

    it('для репозиторіїв поза GitHub не виконує запит до API', async () => {
      const calls = ctx.githubCalls.length;
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Requests',
            packageName: 'requests',
            ecosystemId: 2,
            repositoryUrl: 'https://gitlab.com/psf/requests',
          }),
        );
      expect(res.status).toBe(201);
      expect(res.body.library.installCommand).toBe('pip install requests');
      expect(ctx.githubCalls.length).toBe(calls);
    });

    it('формує назву пакета з назви бібліотеки, якщо її не вказано', async () => {
      const res = await ctx.api
        .post('/api/libraries')
        .set(ctx.auth(author.token))
        .send(libraryPayload({ name: 'Day Picker', packageName: '' }));
      expect(res.status).toBe(201);
      expect(res.body.library.packageName).toBe('day-picker');
    });
  });

  describe('редагування', () => {
    let published;

    beforeAll(async () => {
      published = await ctx.createLibrary(author.token, {
        name: 'Axios',
        packageName: 'axios',
        version: '1.6.0',
        repositoryUrl: 'https://github.com/axios/axios',
      });
    });

    it('зміни опублікованого запису передаються на модерацію (202), запис не змінюється', async () => {
      const res = await ctx.api
        .put(`/api/libraries/${published.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Axios',
            packageName: 'axios',
            version: '1.7.9',
            repositoryUrl: 'https://github.com/axios/axios',
          }),
        );
      expect(res.status).toBe(202);
      expect(res.body.status).toBe('pending_review');

      const details = await ctx.api.get(`/api/libraries/${published.id}`).set(ctx.auth(author.token));
      expect(details.body.version).toBe('1.6.0');
      expect(details.body.viewer.pendingUpdateId).toBe(res.body.requestId);
    });

    it('повторне редагування оновлює ту саму заявку, а не створює нову', async () => {
      await ctx.api
        .put(`/api/libraries/${published.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Axios',
            packageName: 'axios',
            version: '1.8.0',
            repositoryUrl: 'https://github.com/axios/axios',
          }),
        );
      const requests = await ctx.models.ModerationRequest.findAll({
        where: { libraryId: published.id, type: 'update' },
      });
      expect(requests).toHaveLength(1);
      expect(requests[0].changes).toEqual({ version: '1.8.0' });
    });

    it('без жодних змін повертає 400', async () => {
      const library = await ctx.models.Library.findByPk(published.id, { include: ['tags'] });
      const res = await ctx.api
        .put(`/api/libraries/${published.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: library.name,
            packageName: library.packageName,
            version: library.version,
            repositoryUrl: library.repositoryUrl,
          }),
        );
      expect(res.status).toBe(400);
    });

    it('чужий запис редагувати заборонено', async () => {
      const res = await ctx.api
        .put(`/api/libraries/${published.id}`)
        .set(ctx.auth(stranger.token))
        .send(libraryPayload({ packageName: 'axios', version: '9.9.9' }));
      expect(res.status).toBe(403);
    });

    it('зміни неопублікованого запису застосовуються одразу', async () => {
      const draft = await ctx.createLibrary(
        author.token,
        { name: 'Lodash', packageName: 'lodash', repositoryUrl: 'https://github.com/lodash/lodash' },
        { approve: false },
      );
      const res = await ctx.api
        .put(`/api/libraries/${draft.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Lodash',
            packageName: 'lodash',
            version: '4.17.21',
            repositoryUrl: 'https://github.com/lodash/lodash',
            tags: ['utilities'],
          }),
        );
      expect(res.status).toBe(200);
      expect(res.body.library).toMatchObject({ version: '4.17.21', tags: ['utilities'], status: 'pending' });
    });

    it('після відхилення редагування повертає запис на модерацію', async () => {
      const draft = await ctx.createLibrary(
        author.token,
        { name: 'Moment', packageName: 'moment', repositoryUrl: 'https://github.com/moment/moment' },
        { approve: false },
      );
      const request = await ctx.models.ModerationRequest.findOne({ where: { libraryId: draft.id } });
      await ctx.api
        .post(`/api/moderation/requests/${request.id}/reject`)
        .set(ctx.auth(ctx.admin.token))
        .send({ reason: 'Бібліотека застаріла, оберіть сучасну альтернативу' });

      const res = await ctx.api
        .put(`/api/libraries/${draft.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Moment',
            packageName: 'moment',
            version: '2.30.1',
            repositoryUrl: 'https://github.com/moment/moment',
          }),
        );
      expect(res.status).toBe(200);
      expect(res.body.library.status).toBe('pending');
      expect(res.body.library.rejectionReason).toBeNull();
      const pending = await ctx.models.ModerationRequest.count({
        where: { libraryId: draft.id, status: 'pending' },
      });
      expect(pending).toBe(1);
    });
  });

  describe('видалення та відновлення', () => {
    it('автор видаляє запис логічно, адміністратор може відновити', async () => {
      const library = await ctx.createLibrary(author.token, {
        name: 'Jest',
        packageName: 'jest',
        repositoryUrl: 'https://github.com/jestjs/jest',
      });
      expect(
        (await ctx.api.delete(`/api/libraries/${library.id}`).set(ctx.auth(stranger.token))).status,
      ).toBe(403);
      expect((await ctx.api.delete(`/api/libraries/${library.id}`).set(ctx.auth(author.token))).status).toBe(
        204,
      );
      expect((await ctx.api.get(`/api/libraries/${library.id}`)).status).toBe(404);

      const row = await ctx.models.Library.findByPk(library.id, { paranoid: false });
      expect(row.deletedAt).not.toBeNull();

      const restored = await ctx.api
        .post(`/api/admin/libraries/${library.id}/restore`)
        .set(ctx.auth(ctx.admin.token));
      expect(restored.status).toBe(200);
      expect((await ctx.api.get(`/api/libraries/${library.id}`)).status).toBe(200);
    });

    it('відновлення не видаленого запису повертає 404', async () => {
      const [library] = await ctx.models.Library.findAll({ limit: 1 });
      const res = await ctx.api
        .post(`/api/admin/libraries/${library.id}/restore`)
        .set(ctx.auth(ctx.admin.token));
      expect(res.status).toBe(404);
    });
  });

  describe('порівняння', () => {
    let ids;

    beforeAll(async () => {
      const a = await ctx.createLibrary(author.token, {
        name: 'Vue',
        packageName: 'vue',
        repositoryUrl: 'https://github.com/vuejs/core',
      });
      const b = await ctx.createLibrary(author.token, {
        name: 'Svelte',
        packageName: 'svelte',
        license: 'MIT',
        repositoryUrl: 'https://github.com/sveltejs/svelte',
      });
      ids = [a.id, b.id];
    });

    it('повертає параметри 2–3 бібліотек у заданому порядку', async () => {
      const res = await ctx.api.get(`/api/libraries/compare?ids=${ids.join(',')}`);
      expect(res.status).toBe(200);
      expect(res.body.items.map((item) => item.name)).toEqual(['Vue', 'Svelte']);
      expect(res.body.items[0]).toHaveProperty('ratingAvg');
      expect(res.body.items[0]).toHaveProperty('reviewsCount');
    });

    it('не дозволяє порівнювати одну або більше трьох бібліотек', async () => {
      expect(
        (await ctx.api.get(`/api/libraries/compare?ids=${ids[0]}`)).body.error.details[0].message,
      ).toMatch(/щонайменше дві/);
      const four = await ctx.api.get('/api/libraries/compare?ids=1,2,3,4');
      expect(four.status).toBe(400);
      expect(four.body.error.details[0].message).toMatch(/до трьох/);
    });

    it('повертає 404, якщо бібліотеку не опубліковано', async () => {
      const draft = await ctx.models.Library.findOne({ where: { status: 'pending' } });
      const res = await ctx.api.get(`/api/libraries/compare?ids=${ids[0]},${draft.id}`);
      expect(res.status).toBe(404);
    });
  });

  it('повертає довідники для форм', async () => {
    const res = await ctx.api.get('/api/meta');
    expect(res.status).toBe(200);
    expect(res.body.ecosystems.map((e) => e.name)).toEqual(['JavaScript', 'Python']);
    expect(res.body.tags).toContain('web');
    expect(res.body.licenses).toContain('MIT');
  });

  it('повертає власні бібліотеки з лічильниками за статусами', async () => {
    const res = await ctx.api.get('/api/users/me/libraries').set(ctx.auth(author.token));
    expect(res.status).toBe(200);
    expect(res.body.counts.all).toBe(res.body.items.length);
    expect(res.body.counts.published).toBeGreaterThan(0);
    expect(res.body.counts.pending).toBeGreaterThan(0);
    const withRequest = res.body.items.find((item) => item.pendingRequest?.type === 'update');
    expect(withRequest.name).toBe('Axios');

    const filtered = await ctx.api
      .get('/api/users/me/libraries?status=published')
      .set(ctx.auth(author.token));
    expect(filtered.body.items.every((item) => item.status === 'published')).toBe(true);
  });
});
