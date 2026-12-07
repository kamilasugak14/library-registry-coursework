import { describe, expect, it, jest } from '@jest/globals';
import { GitHubVerifier } from '../../src/integrations/GitHubVerifier.js';
import { MailClient } from '../../src/integrations/MailClient.js';
import { TokenService } from '../../src/modules/auth/TokenService.js';
import { PasswordHasher } from '../../src/modules/auth/PasswordHasher.js';
import { SearchEngine } from '../../src/modules/libraries/SearchEngine.js';
import { buildInstallCommand, toLibraryDto } from '../../src/modules/libraries/library.mapper.js';
import { csvCell, listDays, resolvePeriod } from '../../src/modules/admin/StatsManager.js';
import { describeToOpenApi } from '../../src/docs/openapi.js';
import { Joi } from '../../src/common/joi.js';

const silentLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

describe('GitHubVerifier', () => {
  const verifier = (fetchImpl, enabled = true) =>
    new GitHubVerifier({ enabled, timeoutMs: 50, fetchImpl, logger: silentLogger });

  it('розбирає URL репозиторію GitHub', () => {
    expect(GitHubVerifier.parse('https://github.com/expressjs/express')).toEqual({
      owner: 'expressjs',
      repo: 'express',
    });
    expect(GitHubVerifier.parse('https://www.github.com/a/b.git/tree/main')).toEqual({
      owner: 'a',
      repo: 'b',
    });
    expect(GitHubVerifier.parse('https://gitlab.com/a/b')).toBeNull();
    expect(GitHubVerifier.parse('https://github.com/only-owner')).toBeNull();
    expect(GitHubVerifier.parse('not a url')).toBeNull();
  });

  it('виконує HEAD-запит до GitHub API і інтерпретує статус', async () => {
    const fetchImpl = jest.fn(async () => ({ status: 200 }));
    expect(await verifier(fetchImpl).verify('https://github.com/a/b')).toEqual({
      status: 'ok',
      verified: true,
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://api.github.com/repos/a/b',
      expect.objectContaining({ method: 'HEAD' }),
    );

    expect((await verifier(async () => ({ status: 404 })).verify('https://github.com/a/b')).status).toBe(
      'not_found',
    );
    expect((await verifier(async () => ({ status: 403 })).verify('https://github.com/a/b')).status).toBe(
      'unavailable',
    );
  });

  it('обробляє мережеві помилки та тайм-аут без винятків', async () => {
    const failing = verifier(async () => {
      throw new Error('ECONNRESET');
    });
    expect(await failing.verify('https://github.com/a/b')).toEqual({
      status: 'unavailable',
      verified: false,
    });

    const slow = verifier(
      (url, { signal }) =>
        new Promise((resolve, reject) => {
          signal.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    expect((await slow.verify('https://github.com/a/b')).status).toBe('unavailable');
  });

  it('не звертається до мережі, якщо перевірку вимкнено або URL не з GitHub', async () => {
    const fetchImpl = jest.fn();
    expect((await verifier(fetchImpl, false).verify('https://github.com/a/b')).status).toBe('skipped');
    expect((await verifier(fetchImpl).verify('https://bitbucket.org/a/b')).status).toBe('not_github');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('передає токен у заголовку Authorization', async () => {
    const fetchImpl = jest.fn(async () => ({ status: 200 }));
    await new GitHubVerifier({ enabled: true, token: 't0k', fetchImpl }).verify('https://github.com/a/b');
    expect(fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer t0k');
  });
});

describe('MailClient', () => {
  it('у режимі розробки лише журналює листи', async () => {
    const logger = { ...silentLogger, info: jest.fn() };
    const client = new MailClient({ mailConfig: { from: 'a@b.c', host: '' }, logger });
    expect(await client.send({ to: 'x@y.z', subject: 'Тема', text: 'Текст' })).toBe(true);
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('режим розробки'), expect.any(Object));
  });

  it('повертає false у разі збою транспорту', async () => {
    const transport = { sendMail: jest.fn(async () => Promise.reject(new Error('SMTP down'))) };
    const client = new MailClient({ mailConfig: { from: 'a@b.c' }, logger: silentLogger, transport });
    expect(await client.send({ to: 'x@y.z', subject: 'S', text: 'T' })).toBe(false);
  });

  it('створює SMTP-транспорт, якщо задано хост', () => {
    const client = new MailClient({
      mailConfig: { from: 'a@b.c', host: 'smtp.example.com', port: 587, user: 'u', password: 'p' },
      logger: silentLogger,
    });
    expect(client.devMode).toBe(false);
    expect(client.transport.options.host).toBe('smtp.example.com');
  });
});

describe('TokenService', () => {
  const service = new TokenService({ secret: 'secret', expiresIn: '1h', rememberExpiresIn: '30d' });

  it('видає та перевіряє токен доступу', () => {
    const { token } = service.issue({ id: 7, role: 'user', tokenVersion: 2 });
    expect(service.verify(token)).toMatchObject({ sub: 7, role: 'user', tv: 2 });
  });

  it('службовий токен не приймається як токен доступу і навпаки', () => {
    const purpose = service.issuePurposeToken(7, 'unsubscribe');
    expect(() => service.verify(purpose)).toThrow(/Недійсний/);
    expect(service.verifyPurposeToken(purpose, 'unsubscribe')).toBe(7);
    expect(service.verifyPurposeToken(purpose, 'other')).toBeNull();
    expect(service.verifyPurposeToken('garbage', 'unsubscribe')).toBeNull();
  });
});

describe('PasswordHasher', () => {
  it('хешує пароль із сіллю та перевіряє його', async () => {
    const hasher = new PasswordHasher(4);
    const [a, b] = await Promise.all([hasher.hash('Secret123'), hasher.hash('Secret123')]);
    expect(a).not.toBe(b);
    expect(await hasher.compare('Secret123', a)).toBe(true);
    expect(await hasher.compare('Wrong', a)).toBe(false);
    expect(await hasher.getDummyHash()).toBe(await hasher.getDummyHash());
  });
});

describe('SearchEngine', () => {
  it('виділяє унікальні токени з літер і цифр (не більше 8)', () => {
    expect(SearchEngine.tokenize("Веб-фреймворк; DROP TABLE users'--")).toEqual([
      'веб',
      'фреймворк',
      'drop',
      'table',
      'users',
    ]);
    expect(SearchEngine.tokenize('a a a')).toEqual(['a']);
    expect(SearchEngine.tokenize('1 2 3 4 5 6 7 8 9 10')).toHaveLength(8);
    expect(SearchEngine.tokenize(undefined)).toEqual([]);
  });

  it('обирає порядок сортування', () => {
    expect(SearchEngine.buildOrder('rating', null)[0]).toEqual(['ratingAvg', 'DESC']);
    expect(SearchEngine.buildOrder('relevance', null)[0]).toEqual(['updatedAt', 'DESC']);
    expect(SearchEngine.buildOrder(undefined, null)[0]).toEqual(['updatedAt', 'DESC']);
  });

  it('для PostgreSQL формує префіксний tsquery і ранжування', () => {
    const engine = new SearchEngine({
      sequelize: { escape: (value) => `'${value}'` },
      dialect: 'postgres',
      models: {},
    });
    const { condition, relevance } = engine.buildTextCondition(['http', 'клієнт']);
    expect(condition.val).toContain("to_tsquery('simple', 'http:* & клієнт:*')");
    expect(condition.val).toContain('@@');
    expect(relevance.val).toContain('ts_rank');
  });
});

describe('library.mapper', () => {
  it('підставляє назву пакета в шаблон команди встановлення', () => {
    expect(buildInstallCommand({ installTemplate: 'composer require {package}' }, 'guzzlehttp/guzzle')).toBe(
      'composer require guzzlehttp/guzzle',
    );
    expect(buildInstallCommand(null, 'x')).toBeNull();
  });

  it('округлює рейтинг і сортує теги', () => {
    const dto = toLibraryDto({ id: 1, ratingAvg: 4.6666, tags: [{ name: 'web' }, { name: 'api' }] });
    expect(dto.ratingAvg).toBe(4.67);
    expect(dto.tags).toEqual(['api', 'web']);
    expect(dto.rejectionReason).toBeUndefined();
  });
});

describe('StatsManager helpers', () => {
  it('за замовчуванням бере останні 30 днів', () => {
    const period = resolvePeriod({ to: '2026-10-30' });
    expect(period).toEqual({ from: '2026-10-01', to: '2026-10-30' });
    expect(listDays(period.from, period.to)).toHaveLength(30);
  });

  it('екранує комірки CSV за RFC 4180', () => {
    expect(csvCell('простий')).toBe('простий');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('цитата "x"')).toBe('"цитата ""x"""');
    expect(csvCell(null)).toBe('');
  });
});

describe('describeToOpenApi', () => {
  it('перетворює схему Joi на схему OpenAPI', () => {
    const schema = Joi.object({
      name: Joi.string().min(2).max(10).required().label('Назва'),
      email: Joi.string().email(),
      kind: Joi.string().valid('a', 'b'),
      count: Joi.number().integer().min(0).max(5).default(1),
      ratio: Joi.number(),
      flag: Joi.boolean().valid(true),
      when: Joi.date(),
      list: Joi.csvArray().items(Joi.number().integer().positive()).min(1).max(3).unique(),
      share: Joi.number().positive(),
      any: Joi.any(),
    });
    const result = describeToOpenApi(schema.describe());
    expect(result.required).toEqual(['name']);
    expect(result.properties.name).toMatchObject({
      type: 'string',
      minLength: 2,
      maxLength: 10,
      description: 'Назва',
    });
    expect(result.properties.email.format).toBe('email');
    expect(result.properties.kind.enum).toEqual(['a', 'b']);
    expect(result.properties.count).toMatchObject({ type: 'integer', minimum: 0, maximum: 5, default: 1 });
    expect(result.properties.ratio.type).toBe('number');
    expect(result.properties.flag).toEqual({ type: 'boolean', enum: [true] });
    expect(result.properties.when).toEqual({ type: 'string', format: 'date' });
    expect(result.properties.list).toMatchObject({
      type: 'array',
      minItems: 1,
      maxItems: 3,
      uniqueItems: true,
      items: { type: 'integer', minimum: 1 },
    });
    expect(result.properties.share).toEqual({ type: 'number', minimum: 0, exclusiveMinimum: true });
    expect(result.properties.any).toEqual({});
  });
});
