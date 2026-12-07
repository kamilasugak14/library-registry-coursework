import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createTestContext, libraryPayload } from '../helpers/context.js';

describe('Модерація заявок (FR-18 – FR-20)', () => {
  let ctx;
  let author;
  let admin;

  const requestFor = (libraryId, type = 'create') =>
    ctx.models.ModerationRequest.findOne({ where: { libraryId, type }, order: [['id', 'DESC']] });

  beforeAll(async () => {
    ctx = await createTestContext();
    admin = ctx.admin;
    author = await ctx.createUser({ email: 'author@test.dev', displayName: 'Ірина' });
  });

  afterAll(() => ctx.close());

  it('черга доступна лише адміністратору', async () => {
    expect((await ctx.api.get('/api/moderation/requests')).status).toBe(401);
    expect((await ctx.api.get('/api/moderation/requests').set(ctx.auth(author.token))).status).toBe(403);
  });

  it('показує нові заявки в порядку надходження зі статистикою автора', async () => {
    await ctx.createLibrary(author.token, { name: 'First', packageName: 'first' }, { approve: false });
    await ctx.createLibrary(author.token, { name: 'Second', packageName: 'second' }, { approve: false });

    const res = await ctx.api.get('/api/moderation/requests').set(ctx.auth(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.library.name)).toEqual(['First', 'Second']);
    expect(res.body.items[0].author).toMatchObject({ displayName: 'Ірина', stats: { total: 2 } });
  });

  it('фільтрує чергу за типом, автором і датою', async () => {
    const byAuthor = await ctx.api
      .get('/api/moderation/requests')
      .query({ authorId: author.user.id, type: 'create' })
      .set(ctx.auth(admin.token));
    expect(byAuthor.body.total).toBe(2);

    const byName = await ctx.api
      .get('/api/moderation/requests')
      .query({ author: 'AUTHOR@test' })
      .set(ctx.auth(admin.token));
    expect(byName.body.total).toBe(2);
    const nobody = await ctx.api
      .get('/api/moderation/requests')
      .query({ author: 'не-існує' })
      .set(ctx.auth(admin.token));
    expect(nobody.body.total).toBe(0);

    const future = await ctx.api
      .get('/api/moderation/requests')
      .query({ from: '2999-01-01' })
      .set(ctx.auth(admin.token));
    expect(future.body.total).toBe(0);
  });

  it('схвалення заявки create публікує бібліотеку та сповіщає автора', async () => {
    const library = await ctx.models.Library.findOne({ where: { name: 'First' } });
    const request = await requestFor(library.id);
    const res = await ctx.api
      .post(`/api/moderation/requests/${request.id}/approve`)
      .set(ctx.auth(admin.token))
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('approved');
    expect(res.body.reviewer.id).toBe(admin.user.id);

    await library.reload();
    expect(library.status).toBe('published');
    expect(library.publishedAt).not.toBeNull();

    const notification = await ctx.models.Notification.findOne({ where: { userId: author.user.id } });
    expect(notification.type).toBe('moderation_approved');
    expect(ctx.mail.to('author@test.dev').at(-1).subject).toMatch(/Бібліотеку опубліковано/);
  });

  it('повторний розгляд заявки неможливий (409)', async () => {
    const library = await ctx.models.Library.findOne({ where: { name: 'First' } });
    const request = await requestFor(library.id);
    const res = await ctx.api
      .post(`/api/moderation/requests/${request.id}/reject`)
      .set(ctx.auth(admin.token))
      .send({ reason: 'Повторна спроба розгляду заявки' });
    expect(res.status).toBe(409);
  });

  it('відхилення вимагає причину не коротшу за 10 символів', async () => {
    const library = await ctx.models.Library.findOne({ where: { name: 'Second' } });
    const request = await requestFor(library.id);
    const empty = await ctx.api
      .post(`/api/moderation/requests/${request.id}/reject`)
      .set(ctx.auth(admin.token))
      .send({});
    expect(empty.status).toBe(400);
    const short = await ctx.api
      .post(`/api/moderation/requests/${request.id}/reject`)
      .set(ctx.auth(admin.token))
      .send({ reason: 'Погано' });
    expect(short.status).toBe(400);
  });

  it('відхилення заявки create зберігає причину та надсилає її автору', async () => {
    const library = await ctx.models.Library.findOne({ where: { name: 'Second' } });
    const request = await requestFor(library.id);
    const reason = 'Опис не розкриває призначення бібліотеки';
    const res = await ctx.api
      .post(`/api/moderation/requests/${request.id}/reject`)
      .set(ctx.auth(admin.token))
      .send({ reason });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'rejected', reason });

    await library.reload();
    expect(library).toMatchObject({ status: 'rejected', rejectionReason: reason });
    expect(ctx.mail.to('author@test.dev').at(-1).text).toContain(reason);
  });

  describe('заявки на зміни', () => {
    let library;
    let request;

    beforeAll(async () => {
      library = await ctx.createLibrary(author.token, {
        name: 'Dayjs',
        packageName: 'dayjs',
        version: '1.11.10',
        description: 'Легка бібліотека для роботи з датами у JavaScript',
        tags: ['utilities'],
      });
      await ctx.api
        .put(`/api/libraries/${library.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Dayjs',
            packageName: 'dayjs',
            version: '1.11.13',
            description: 'Легка й швидка бібліотека для роботи з датами та часом у JavaScript',
            tags: ['utilities', 'web'],
          }),
        );
      request = await requestFor(library.id, 'update');
    });

    it('показує порівняння версій з пословним підсвічуванням опису', async () => {
      const res = await ctx.api.get(`/api/moderation/requests/${request.id}`).set(ctx.auth(admin.token));
      expect(res.status).toBe(200);
      const fields = res.body.changes.map((change) => change.field);
      expect(fields).toEqual(['version', 'description', 'tags']);

      const description = res.body.changes.find((change) => change.field === 'description');
      expect(description.label).toBe('Опис');
      expect(description.segments.some((s) => s.type === 'added' && s.value.includes('швидка'))).toBe(true);
      expect(res.body.changes.find((change) => change.field === 'tags')).toMatchObject({
        before: 'utilities',
        after: 'utilities, web',
      });
    });

    it('не дозволяє схвалити поле, якого немає серед змін', async () => {
      const res = await ctx.api
        .post(`/api/moderation/requests/${request.id}/approve`)
        .set(ctx.auth(admin.token))
        .send({ fields: ['license'] });
      expect(res.status).toBe(400);
    });

    it('часткове схвалення застосовує лише вибрані поля', async () => {
      const res = await ctx.api
        .post(`/api/moderation/requests/${request.id}/approve`)
        .set(ctx.auth(admin.token))
        .send({ fields: ['version', 'tags'] });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ status: 'partially_approved', appliedFields: ['version', 'tags'] });

      const details = await ctx.api.get(`/api/libraries/${library.id}`);
      expect(details.body.version).toBe('1.11.13');
      expect(details.body.tags).toEqual(['utilities', 'web']);
      expect(details.body.description).toBe('Легка бібліотека для роботи з датами у JavaScript');

      const letter = ctx.mail.to('author@test.dev').at(-1);
      expect(letter.subject).toMatch(/схвалено частково/);
    });

    it('оброблені заявки відображаються у відповідному фільтрі', async () => {
      const res = await ctx.api
        .get('/api/moderation/requests')
        .query({ status: 'processed' })
        .set(ctx.auth(admin.token));
      expect(res.body.items.map((item) => item.status)).toEqual(
        expect.arrayContaining(['approved', 'rejected', 'partially_approved']),
      );
    });

    it('відхилення змін залишає опублікований запис без змін', async () => {
      await ctx.api
        .put(`/api/libraries/${library.id}`)
        .set(ctx.auth(author.token))
        .send(
          libraryPayload({
            name: 'Dayjs',
            packageName: 'dayjs',
            version: '2.0.0',
            tags: ['utilities', 'web'],
          }),
        );
      const pending = await requestFor(library.id, 'update');
      const res = await ctx.api
        .post(`/api/moderation/requests/${pending.id}/reject`)
        .set(ctx.auth(admin.token))
        .send({ reason: 'Версії 2.0.0 ще не випущено офіційно' });
      expect(res.status).toBe(200);
      const details = await ctx.api.get(`/api/libraries/${library.id}`);
      expect(details.body).toMatchObject({ version: '1.11.13', status: 'published' });
    });
  });

  it('автор може відкликати власну заявку, сторонній – ні', async () => {
    const draft = await ctx.createLibrary(
      author.token,
      { name: 'Draft', packageName: 'draft' },
      { approve: false },
    );
    const request = await requestFor(draft.id);
    const other = await ctx.createUser({ email: 'other@test.dev' });

    expect(
      (await ctx.api.delete(`/api/moderation/requests/${request.id}`).set(ctx.auth(other.token))).status,
    ).toBe(403);
    expect(
      (await ctx.api.delete(`/api/moderation/requests/${request.id}`).set(ctx.auth(author.token))).status,
    ).toBe(204);
    await request.reload();
    expect(request.status).toBe('withdrawn');
    expect(await ctx.models.Library.findByPk(draft.id)).toBeNull();
    expect(
      (await ctx.api.delete(`/api/moderation/requests/${request.id}`).set(ctx.auth(author.token))).status,
    ).toBe(409);
  });

  it('повертає 404 для неіснуючої заявки', async () => {
    const res = await ctx.api.get('/api/moderation/requests/99999').set(ctx.auth(admin.token));
    expect(res.status).toBe(404);
  });
});
