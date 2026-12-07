import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createTestContext } from '../helpers/context.js';

describe('Оцінки та відгуки (FR-15 – FR-17, FR-34 – FR-36)', () => {
  let ctx;
  let owner;
  let alice;
  let bob;
  let library;

  beforeAll(async () => {
    ctx = await createTestContext();
    owner = await ctx.createUser({ email: 'owner@test.dev', displayName: 'Автор' });
    alice = await ctx.createUser({ email: 'alice@test.dev', displayName: 'Аліса' });
    bob = await ctx.createUser({ email: 'bob@test.dev', displayName: 'Богдан' });
    library = await ctx.createLibrary(owner.token);
  });

  afterAll(() => ctx.close());

  const rate = (user, body, id = library.id) =>
    ctx.api.post(`/api/libraries/${id}/reviews`).set(ctx.auth(user.token)).send(body);

  it('створює відгук і перераховує середній рейтинг', async () => {
    const res = await rate(alice, { rating: 5, text: 'Чудова документація та стабільний API' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ created: true, rating: { avg: 5, count: 1 } });
    expect(res.body.review.author.displayName).toBe('Аліса');

    const second = await rate(bob, { rating: 2 });
    expect(second.body.rating).toEqual({ avg: 3.5, count: 2 });
  });

  it('повторна оцінка тим самим користувачем замінює попередню', async () => {
    const res = await rate(bob, { rating: 4, text: 'Після оновлення стало значно краще' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ created: false, rating: { avg: 4.5, count: 2 } });
    expect(await ctx.models.Review.count({ where: { libraryId: library.id } })).toBe(2);
  });

  it('не змінює дату оновлення бібліотеки під час перерахунку рейтингу', async () => {
    const row = await ctx.models.Library.findByPk(library.id);
    expect(row.ratingAvg).toBe(4.5);
    expect(new Date(row.updatedAt).getTime()).toBeLessThanOrEqual(new Date(row.publishedAt).getTime() + 1000);
  });

  it('сповіщає автора бібліотеки про новий відгук і додає посилання для відписки', async () => {
    const notifications = await ctx.models.Notification.findAll({
      where: { userId: owner.user.id, type: 'new_review' },
    });
    expect(notifications).toHaveLength(2);
    const letter = ctx.mail.to('owner@test.dev').find((m) => m.subject.startsWith('Новий відгук'));
    expect(letter.text).toMatch(/unsubscribe\?token=/);
  });

  it('відписка за посиланням вимикає листи про нові відгуки', async () => {
    const letter = ctx.mail.to('owner@test.dev').find((m) => m.subject.startsWith('Новий відгук'));
    const token = letter.text.match(/unsubscribe\?token=([\w.-]+)/)[1];
    expect((await ctx.api.post('/api/users/unsubscribe').send({ token })).status).toBe(200);
    expect((await ctx.models.User.findByPk(owner.user.id)).notifyReviews).toBe(false);

    const carol = await ctx.createUser({ email: 'carol@test.dev', displayName: 'Карина' });
    const lettersBefore = ctx.mail.to('owner@test.dev').length;
    await rate(carol, { rating: 3 });
    expect(ctx.mail.to('owner@test.dev').length).toBe(lettersBefore);

    expect((await ctx.api.post('/api/users/unsubscribe').send({ token: 'broken' })).status).toBe(400);
  });

  it('автор не може оцінювати власну бібліотеку', async () => {
    expect((await rate(owner, { rating: 5 })).status).toBe(403);
  });

  it('перевіряє оцінку, довжину тексту та заборонену лексику', async () => {
    expect((await rate(alice, { rating: 6 })).status).toBe(400);
    expect((await rate(alice, { rating: 4, text: 'x'.repeat(1001) })).status).toBe(400);
    const spam = await rate(alice, { rating: 4, text: 'Найкраще онлайн казино тут' });
    expect(spam.status).toBe(400);
    expect(spam.body.error.details[0].field).toBe('text');
  });

  it('неопубліковану бібліотеку оцінити не можна', async () => {
    const draft = await ctx.createLibrary(
      owner.token,
      { name: 'Draft', packageName: 'draft' },
      { approve: false },
    );
    expect((await rate(alice, { rating: 5 }, draft.id)).status).toBe(404);
  });

  it('повертає стрічку відгуків від найновіших', async () => {
    const res = await ctx.api.get(`/api/libraries/${library.id}/reviews`);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items[0].author.displayName).toBe('Карина');
  });

  it('кешує стрічку відгуків і картку для гостя до наступної зміни', async () => {
    const before = await ctx.api.get(`/api/libraries/${library.id}`);
    // зміна в обхід API не скидає кеш – гість бачить збережену версію
    await ctx.models.Library.update({ description: 'Змінено напряму в базі даних' }, { where: { id: library.id } });
    const cached = await ctx.api.get(`/api/libraries/${library.id}`);
    expect(cached.body.description).toBe(before.body.description);

    // будь-яка зміна через API очищує кеш
    const dave = await ctx.createUser({ email: 'dave@test.dev', displayName: 'Данило' });
    await rate(dave, { rating: 1, text: 'Не підійшла для нашого проєкту' });
    const fresh = await ctx.api.get(`/api/libraries/${library.id}`);
    expect(fresh.body.description).toBe('Змінено напряму в базі даних');
    const reviews = await ctx.api.get(`/api/libraries/${library.id}/reviews`);
    expect(reviews.body.total).toBe(4);
    expect(reviews.body.items[0].author.displayName).toBe('Данило');
    await ctx.api.delete(`/api/reviews/${reviews.body.items[0].id}`).set(ctx.auth(dave.token));
  });

  it('користувач редагує лише власний відгук', async () => {
    const review = await ctx.models.Review.findOne({ where: { userId: alice.user.id } });
    const foreign = await ctx.api
      .put(`/api/reviews/${review.id}`)
      .set(ctx.auth(bob.token))
      .send({ rating: 1 });
    expect(foreign.status).toBe(403);

    const res = await ctx.api
      .put(`/api/reviews/${review.id}`)
      .set(ctx.auth(alice.token))
      .send({ rating: 3, text: 'Знайшла кілька незручностей' });
    expect(res.status).toBe(200);
    expect(res.body.review).toMatchObject({ rating: 3, text: 'Знайшла кілька незручностей' });
    expect(res.body.rating.count).toBe(3);
  });

  it('показує користувачу перелік його відгуків', async () => {
    const res = await ctx.api.get('/api/users/me/reviews').set(ctx.auth(alice.token));
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].library.name).toBe('Express');
  });

  it('видалення відгуку перераховує рейтинг; адміністратор може видалити будь-який відгук', async () => {
    const review = await ctx.models.Review.findOne({ where: { userId: bob.user.id } });
    expect((await ctx.api.delete(`/api/reviews/${review.id}`).set(ctx.auth(alice.token))).status).toBe(403);

    const res = await ctx.api.delete(`/api/reviews/${review.id}`).set(ctx.auth(ctx.admin.token));
    expect(res.status).toBe(200);
    expect(res.body.rating.count).toBe(2);
    expect((await ctx.api.delete(`/api/reviews/${review.id}`).set(ctx.auth(ctx.admin.token))).status).toBe(
      404,
    );
  });

  it('деталі бібліотеки містять власний відгук переглядача', async () => {
    const res = await ctx.api.get(`/api/libraries/${library.id}`).set(ctx.auth(alice.token));
    expect(res.body.viewer.myReview).toMatchObject({ rating: 3 });
  });
});
