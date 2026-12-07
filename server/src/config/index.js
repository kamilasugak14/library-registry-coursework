/**
 * Конфігурація серверної частини.
 * Усі параметри зчитуються зі змінних оточення (див. .env.example), для середовищ
 * development і test передбачено безпечні значення за замовчуванням.
 * @module config
 */

const toInt = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const toBool = (value, fallback) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

/**
 * Формує об'єкт конфігурації.
 * @param {NodeJS.ProcessEnv} [env=process.env] джерело змінних оточення
 * @returns {object} конфігурація застосунку
 */
export function loadConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';
  const isTest = nodeEnv === 'test';

  const config = {
    env: nodeEnv,
    port: toInt(env.PORT, 3000),
    clientUrl: env.CLIENT_URL || 'http://localhost:5173',
    db: {
      dialect: env.DB_DIALECT || (isTest ? 'sqlite' : 'postgres'),
      host: env.DB_HOST || 'localhost',
      port: toInt(env.DB_PORT, 5432),
      name: env.DB_NAME || 'library_registry',
      user: env.DB_USER || 'registry',
      password: env.DB_PASSWORD || 'registry',
      storage: env.DB_STORAGE || ':memory:',
      logging: toBool(env.DB_LOGGING, false),
      sync: env.DB_SYNC || 'safe',
    },
    jwt: {
      secret: env.JWT_SECRET || (isProduction ? '' : 'dev-only-secret-change-me'),
      expiresIn: env.JWT_EXPIRES_IN || '24h',
      rememberExpiresIn: env.JWT_REMEMBER_EXPIRES_IN || '30d',
    },
    // Коефіцієнт складності bcrypt; у тестах його можна зменшити лише для швидкодії
    bcryptRounds: toInt(env.BCRYPT_ROUNDS, 10),
    resetTokenTtlHours: toInt(env.RESET_TOKEN_TTL_HOURS, 24),
    mail: {
      host: env.SMTP_HOST || '',
      port: toInt(env.SMTP_PORT, 587),
      secure: toBool(env.SMTP_SECURE, false),
      user: env.SMTP_USER || '',
      password: env.SMTP_PASSWORD || '',
      from: env.MAIL_FROM || 'Реєстр бібліотек <no-reply@library-registry.local>',
    },
    github: {
      verify: toBool(env.GITHUB_VERIFY, isProduction),
      token: env.GITHUB_TOKEN || '',
      timeoutMs: toInt(env.GITHUB_TIMEOUT_MS, 5000),
    },
    cache: {
      ttlMs: toInt(env.CACHE_TTL_MS, 30_000),
      maxEntries: toInt(env.CACHE_MAX_ENTRIES, 200),
    },
    rateLimit: {
      enabled: toBool(env.RATE_LIMIT, !isTest),
      windowMs: toInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
      max: toInt(env.RATE_LIMIT_MAX, 20),
    },
    forbiddenWords: env.FORBIDDEN_WORDS ? env.FORBIDDEN_WORDS.split(',').map((w) => w.trim()) : null,
    logLevel: env.LOG_LEVEL || (isTest ? 'silent' : 'info'),
    admin: {
      email: env.ADMIN_EMAIL || 'admin@registry.local',
      password: env.ADMIN_PASSWORD || 'Admin12345!',
    },
  };

  if (!config.jwt.secret) {
    throw new Error('Змінна JWT_SECRET обов’язкова у production-середовищі');
  }
  return config;
}
