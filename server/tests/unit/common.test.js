import { describe, expect, it, jest } from '@jest/globals';
import { TtlCache } from '../../src/common/TtlCache.js';
import { findForbiddenWords } from '../../src/common/contentFilter.js';
import { buildPage, parsePagination } from '../../src/common/pagination.js';
import { loadConfig } from '../../src/config/index.js';
import { errorHandler } from '../../src/gateway/middleware.js';
import { AppError, ValidationError } from '../../src/common/errors.js';

describe('TtlCache', () => {
  it('повертає збережене значення до закінчення TTL', () => {
    let now = 0;
    const cache = new TtlCache({ ttlMs: 1000, now: () => now });
    cache.set('a', 1);
    now = 999;
    expect(cache.get('a')).toBe(1);
    now = 1000;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('витісняє найдавніше використаний запис (LRU)', () => {
    const cache = new TtlCache({ maxEntries: 2 });
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a'); // «a» стає нещодавно використаним
    cache.set('c', 3);
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('a')).toBe(1);
    expect(cache.get('c')).toBe(3);
  });

  it('wrap викликає фабрику лише при промаху кешу', async () => {
    const cache = new TtlCache();
    const factory = jest.fn(async () => 'value');
    await cache.wrap('key', factory);
    await cache.wrap('key', factory);
    expect(factory).toHaveBeenCalledTimes(1);
    cache.clear();
    await cache.wrap('key', factory);
    expect(factory).toHaveBeenCalledTimes(2);
  });

  it('wrap об’єднує одночасні промахи за одним ключем', async () => {
    const cache = new TtlCache();
    let release;
    const factory = jest.fn(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    const first = cache.wrap('key', factory);
    const second = cache.wrap('key', factory);
    release('value');
    expect(await Promise.all([first, second])).toEqual(['value', 'value']);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(cache.get('key')).toBe('value');
  });

  it('не зберігає значення, обчислене до очищення кешу, і не кешує помилки', async () => {
    const cache = new TtlCache();
    let release;
    const stale = cache.wrap(
      'key',
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    cache.clear();
    release('old');
    expect(await stale).toBe('old');
    expect(cache.get('key')).toBeUndefined();

    await expect(
      cache.wrap('key', async () => {
        throw new Error('db');
      }),
    ).rejects.toThrow('db');
    expect(await cache.wrap('key', async () => 'new')).toBe('new');
    cache.clear();
    await expect(
      cache.wrap('sync', () => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  it('оновлення існуючого ключа не збільшує розмір кешу', () => {
    const cache = new TtlCache({ maxEntries: 2 });
    cache.set('a', 1);
    cache.set('a', 2);
    expect(cache.size).toBe(1);
    expect(cache.get('a')).toBe(2);
  });
});

describe('contentFilter', () => {
  it('знаходить заборонені слова без урахування регістру', () => {
    expect(findForbiddenWords('Заходьте в КАЗИНО!')).toEqual(['казино']);
    expect(findForbiddenWords('Free Money here')).toEqual(['free money']);
  });

  it('не реагує на частину іншого слова', () => {
    expect(findForbiddenWords('Тестую casinos-like API')).toEqual([]);
    expect(findForbiddenWords('')).toEqual([]);
  });

  it('підтримує власний перелік слів', () => {
    expect(findForbiddenWords('це спам', ['спам'])).toEqual(['спам']);
  });
});

describe('pagination', () => {
  it('нормалізує некоректні значення', () => {
    expect(parsePagination({ page: '-3', limit: '1000' })).toEqual({ page: 1, limit: 50, offset: 0 });
    expect(parsePagination({ page: '3', limit: '10' })).toEqual({ page: 3, limit: 10, offset: 20 });
    expect(parsePagination()).toEqual({ page: 1, limit: 20, offset: 0 });
  });

  it('обчислює кількість сторінок', () => {
    expect(buildPage([], 0, { page: 1, limit: 20 }).totalPages).toBe(1);
    expect(buildPage([1], 41, { page: 1, limit: 20 }).totalPages).toBe(3);
  });
});

describe('loadConfig', () => {
  it('у production вимагає JWT_SECRET', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 's' }).github.verify).toBe(true);
  });

  it('розбирає числа, логічні значення та списки', () => {
    const config = loadConfig({
      NODE_ENV: 'development',
      PORT: '8080',
      GITHUB_VERIFY: 'yes',
      RATE_LIMIT: '0',
      FORBIDDEN_WORDS: 'a, b',
      PORT_INVALID: 'x',
    });
    expect(config.port).toBe(8080);
    expect(config.github.verify).toBe(true);
    expect(config.rateLimit.enabled).toBe(false);
    expect(config.forbiddenWords).toEqual(['a', 'b']);
    expect(config.db.dialect).toBe('postgres');
  });
});

describe('errorHandler', () => {
  const run = (error) => {
    const logger = { error: jest.fn() };
    const res = {
      headersSent: false,
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    errorHandler(logger)(error, { method: 'GET', originalUrl: '/api/x' }, res, jest.fn());
    return { res, logger, body: res.json.mock.calls[0][0] };
  };

  it('перетворює прикладні помилки на відповідь з деталями', () => {
    const { res, body } = run(ValidationError.field('email', 'Помилка'));
    expect(res.status).toHaveBeenCalledWith(400);
    expect(body.error.details).toEqual([{ field: 'email', message: 'Помилка' }]);
    expect(run(new AppError(418, 'TEAPOT', 'x')).res.status).toHaveBeenCalledWith(418);
  });

  it('обробляє помилки обмежень Sequelize', () => {
    expect(run({ name: 'SequelizeUniqueConstraintError' }).res.status).toHaveBeenCalledWith(409);
    expect(run({ name: 'SequelizeForeignKeyConstraintError' }).res.status).toHaveBeenCalledWith(409);
    const validation = run({
      name: 'SequelizeValidationError',
      errors: [{ path: 'rating', message: 'max' }],
    });
    expect(validation.body.error.details).toEqual([{ field: 'rating', message: 'max' }]);
    expect(run({ type: 'entity.too.large' }).res.status).toHaveBeenCalledWith(413);
  });

  it('не розкриває технічних деталей невідомої помилки, але логує їх', () => {
    const { res, body, logger } = run(new Error('relation "users" does not exist'));
    expect(res.status).toHaveBeenCalledWith(500);
    expect(body.error.message).not.toMatch(/relation/);
    expect(logger.error).toHaveBeenCalled();
  });

  it('передає помилку далі, якщо відповідь уже надіслано', () => {
    const next = jest.fn();
    const error = new Error('late');
    errorHandler({ error: jest.fn() })(error, {}, { headersSent: true }, next);
    expect(next).toHaveBeenCalledWith(error);
  });
});
