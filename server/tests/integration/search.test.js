import { afterAll, beforeAll, describe, expect, it } from '@jest/globals';
import { createTestContext } from '../helpers/context.js';

/**
 * Пошук і фільтрація каталогу (FR-6 – FR-9).
 * Набір даних підібрано так, щоб перевірити релевантність, кожен фільтр та їх комбінації.
 */
describe('Пошук і фільтрація каталогу', () => {
  let ctx;
  let author;

  const fixtures = [
    {
      name: 'Express',
      packageName: 'express',
      ecosystemId: 1,
      license: 'MIT',
      tags: ['web', 'http'],
      description: 'Веб-фреймворк для Node.js з маршрутизацією запитів',
    },
    {
      name: 'Axios',
      packageName: 'axios',
      ecosystemId: 1,
      license: 'MIT',
      tags: ['http'],
      description: 'HTTP-клієнт на промісах для браузера і Node.js',
    },
    {
      name: 'Jest',
      packageName: 'jest',
      ecosystemId: 1,
      license: 'MIT',
      tags: ['testing'],
      description: 'Фреймворк тестування JavaScript з моками та знімками',
    },
    {
      name: 'Requests',
      packageName: 'requests',
      ecosystemId: 2,
      license: 'Apache-2.0',
      tags: ['http'],
      description: 'Проста HTTP-бібліотека для Python з підтримкою сесій',
    },
    {
      name: 'Django',
      packageName: 'django',
      ecosystemId: 2,
      license: 'BSD-3-Clause',
      tags: ['web', 'orm'],
      description: 'Високорівневий веб-фреймворк для Python з ORM',
    },
    {
      name: 'Pandas',
      packageName: 'pandas',
      ecosystemId: 2,
      license: 'BSD-3-Clause',
      tags: ['data-science'],
      description: 'Аналіз табличних даних на Python',
    },
  ];

  beforeAll(async () => {
    ctx = await createTestContext();
    author = await ctx.createUser({ email: 'author@test.dev' });
    // eslint-disable-next-line no-restricted-syntax
    for (const [index, item] of fixtures.entries()) {
      // eslint-disable-next-line no-await-in-loop
      await ctx.createLibrary(author.token, {
        ...item,
        version: '1.0.0',
        repositoryUrl: `https://example.org/repo-${index}`,
      });
    }
    // Рейтинги задаються напряму, щоб перевірити фільтр і сортування за рейтингом
    const ratings = { Express: 4.8, Axios: 4.2, Jest: 3.1, Requests: 4.5, Django: 2.5, Pandas: 0 };
    await Promise.all(
      Object.entries(ratings).map(([name, ratingAvg]) =>
        ctx.models.Library.update({ ratingAvg, reviewsCount: ratingAvg ? 3 : 0 }, { where: { name } }),
      ),
    );
    ctx.container.cache.clear();
  });

  afterAll(() => ctx.close());

  const names = (res) => res.body.items.map((item) => item.name);

  it('за замовчуванням повертає всі опубліковані записи з метаданими пагінації', async () => {
    const res = await ctx.api.get('/api/libraries');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ total: 6, page: 1, limit: 20, totalPages: 1, sort: 'updated' });
  });

  it('шукає за назвою та описом і ставить збіг у назві вище', async () => {
    const res = await ctx.api.get('/api/libraries').query({ q: 'express' });
    expect(names(res)[0]).toBe('Express');

    const http = await ctx.api.get('/api/libraries').query({ q: 'http' });
    expect(names(http).sort()).toEqual(['Axios', 'Requests']);
    expect(http.body.sort).toBe('relevance');
  });

  it('усі слова запиту мають зустрічатися в записі', async () => {
    const res = await ctx.api.get('/api/libraries').query({ q: 'веб-фреймворк python' });
    expect(names(res)).toEqual(['Django']);
  });

  it('ігнорує службові символи в запиті (захист від ін’єкцій)', async () => {
    const res = await ctx.api.get('/api/libraries').query({ q: "jest' OR 1=1 --" });
    expect(res.status).toBe(200);
    expect(names(res)).toEqual([]);
    const safe = await ctx.api.get('/api/libraries').query({ q: '%_jest' });
    expect(names(safe)).toEqual(['Jest']);
  });

  it('повертає порожній результат, якщо нічого не знайдено', async () => {
    const res = await ctx.api.get('/api/libraries').query({ q: 'кобол' });
    expect(res.body).toMatchObject({ items: [], total: 0, totalPages: 1 });
  });

  it('фільтрує за мовою, ліцензією, рейтингом і тегами та комбінує фільтри', async () => {
    expect((await ctx.api.get('/api/libraries').query({ ecosystem: 2 })).body.total).toBe(3);
    expect((await ctx.api.get('/api/libraries').query({ license: 'MIT,Apache-2.0' })).body.total).toBe(4);
    expect(names(await ctx.api.get('/api/libraries').query({ minRating: 4.4, sort: 'rating' }))).toEqual([
      'Express',
      'Requests',
    ]);
    expect(names(await ctx.api.get('/api/libraries').query({ tags: 'orm' }))).toEqual(['Django']);

    const combined = await ctx.api
      .get('/api/libraries')
      .query({ ecosystem: 1, tags: 'http,testing', minRating: 4, sort: 'name' });
    expect(names(combined)).toEqual(['Axios', 'Express']);
  });

  it('сортує за назвою та рейтингом', async () => {
    expect(names(await ctx.api.get('/api/libraries').query({ sort: 'name' }))).toEqual([
      'Axios',
      'Django',
      'Express',
      'Jest',
      'Pandas',
      'Requests',
    ]);
    expect(names(await ctx.api.get('/api/libraries').query({ sort: 'rating' }))[0]).toBe('Express');
  });

  it('розбиває результати на сторінки', async () => {
    const first = await ctx.api.get('/api/libraries').query({ sort: 'name', limit: 4 });
    const second = await ctx.api.get('/api/libraries').query({ sort: 'name', limit: 4, page: 2 });
    expect(first.body.totalPages).toBe(2);
    expect(names(first)).toHaveLength(4);
    expect(names(second)).toEqual(['Pandas', 'Requests']);
  });

  it('валідує параметри запиту', async () => {
    const res = await ctx.api.get('/api/libraries').query({ sort: 'random', minRating: 7, limit: 500 });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(
      expect.arrayContaining(['sort', 'minRating', 'limit']),
    );
  });

  it('підраховує фасети в межах пошукового запиту', async () => {
    const all = await ctx.api.get('/api/libraries/facets');
    expect(all.body.total).toBe(6);
    expect(all.body.ecosystems).toEqual({ 1: 3, 2: 3 });
    expect(all.body.licenses.MIT).toBe(3);
    expect(all.body.tags.http).toBe(3);
    expect(all.body.ratings).toMatchObject({ 4: 3, 3: 4 });

    const http = await ctx.api.get('/api/libraries/facets').query({ q: 'http' });
    expect(http.body.total).toBe(2);
    expect(http.body.tags).toEqual({ http: 2 });
  });

  it('кешує результати та скидає кеш після публікації нового запису', async () => {
    const before = await ctx.api.get('/api/libraries');
    expect(ctx.container.cache.size).toBeGreaterThan(0);
    await ctx.createLibrary(author.token, {
      name: 'Flask',
      packageName: 'flask',
      ecosystemId: 2,
      repositoryUrl: 'https://example.org/flask',
    });
    const after = await ctx.api.get('/api/libraries');
    expect(after.body.total).toBe(before.body.total + 1);
  });
});
