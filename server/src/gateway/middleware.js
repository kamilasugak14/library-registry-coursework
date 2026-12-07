/**
 * Проміжне програмне забезпечення шлюзу API (API Gateway):
 * автентифікація JWT, перевірка ролей (RBAC), схема-валідація Joi,
 * журналювання запитів та централізована обробка помилок.
 * @module gateway/middleware
 */
import { rateLimit } from 'express-rate-limit';
import { AppError, ForbiddenError, UnauthorizedError, ValidationError } from '../common/errors.js';
import { UK_MESSAGES } from '../common/joi.js';

/**
 * Обгортка для асинхронних обробників: передає відхилені проміси в next(),
 * оскільки Express 4 самостійно їх не перехоплює.
 * @param {import('express').RequestHandler} handler
 * @returns {import('express').RequestHandler}
 */
export const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next);
};

/**
 * Створює middleware автентифікації.
 * Токен передається у заголовку Authorization: Bearer <token>. Окрім підпису й терміну дії
 * перевіряється версія токена (tv) – так анулюються сесії після виходу або блокування.
 * @param {{tokenService: import('../modules/auth/TokenService.js').TokenService,
 *          userRepository: import('../modules/users/UserRepository.js').UserRepository}} deps
 */
export function createAuthMiddleware({ tokenService, userRepository }) {
  const extractToken = (req) => {
    const [scheme, token] = (req.headers.authorization || '').split(' ');
    return scheme === 'Bearer' && token ? token : null;
  };

  const resolveUser = async (token) => {
    const payload = tokenService.verify(token);
    const user = await userRepository.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedError('Сесія завершена. Увійдіть повторно');
    }
    if (user.isBlocked) throw new ForbiddenError('Обліковий запис заблоковано адміністратором');
    return {
      id: user.id,
      role: user.role,
      email: user.email,
      displayName: user.displayName,
      tokenVersion: user.tokenVersion,
    };
  };

  /** Вимагає валідний токен. */
  const required = asyncHandler(async (req, res, next) => {
    const token = extractToken(req);
    if (!token) throw new UnauthorizedError();
    req.user = await resolveUser(token);
    next();
  });

  /** Визначає користувача, якщо токен передано; інакше запит обробляється як від гостя. */
  const optional = asyncHandler(async (req, res, next) => {
    const token = extractToken(req);
    if (token) {
      try {
        req.user = await resolveUser(token);
      } catch {
        req.user = undefined;
      }
    }
    next();
  });

  return { required, optional };
}

/**
 * Перевіряє, що роль користувача входить до дозволених (RBAC).
 * @param {...string} roles
 */
export const authorize =
  (...roles) =>
  (req, res, next) => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) return next(new ForbiddenError());
    return next();
  };

/**
 * Валідує params/query/body за схемами Joi та замінює їх нормалізованими значеннями.
 * Усі помилки збираються одразу (abortEarly: false), щоб форма могла підсвітити кожне поле.
 * @param {{params?: import('joi').Schema, query?: import('joi').Schema, body?: import('joi').Schema}} schemas
 */
export const validate = (schemas) => (req, res, next) => {
  const details = [];
  ['params', 'query', 'body'].forEach((part) => {
    const schema = schemas[part];
    if (!schema) return;
    const { value, error } = schema.validate(req[part] ?? {}, {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
      messages: UK_MESSAGES,
      errors: { wrap: { label: false } },
    });
    if (error) {
      error.details.forEach((item) => {
        details.push({ field: item.path.join('.') || part, message: item.message });
      });
    } else {
      req[part] = value;
    }
  });
  if (details.length) return next(new ValidationError('Дані не пройшли перевірку', details));
  return next();
};

/**
 * Обмежувачі частоти запитів (захист від перебору паролів і спаму).
 * @param {{enabled: boolean, windowMs: number, max: number}} options
 */
export function createRateLimiters({ enabled, windowMs, max }) {
  const passThrough = (req, res, next) => next();
  if (!enabled) return { auth: passThrough };
  return {
    auth: rateLimit({
      windowMs,
      limit: max,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (req, res) =>
        res.status(429).json({
          error: { code: 'TOO_MANY_REQUESTS', message: 'Забагато спроб. Повторіть пізніше' },
        }),
    }),
  };
}

/**
 * Журналювання HTTP-запитів: метод, шлях, статус і тривалість обробки.
 * @param {import('winston').Logger} logger
 */
export const requestLogger = (logger) => (req, res, next) => {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - started) / 1e6;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });
  next();
};

/** Відповідь 404 для невідомих маршрутів API. */
export const notFoundHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Маршрут не знайдено' } });
};

/**
 * Централізований обробник помилок. Повідомлення для клієнта не розкривають
 * технічних деталей; повний стек записується лише в журнал сервера.
 * @param {import('winston').Logger} logger
 */
export const errorHandler = (logger) => (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, ...(err.details && { details: err.details }) },
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Некоректний JSON у тілі запиту' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Завеликий обсяг даних' } });
  }
  if (err.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'Запис із такими даними вже існує' } });
  }
  if (err.name === 'SequelizeValidationError') {
    const details = err.errors.map((item) => ({ field: item.path, message: item.message }));
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Дані не пройшли перевірку', details },
    });
  }
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'Операцію заборонено: на запис посилаються інші дані' },
    });
  }

  logger.error('Необроблена помилка', {
    message: err.message,
    stack: err.stack,
    method: req.method,
    path: req.originalUrl,
  });
  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Внутрішня помилка сервера. Спробуйте пізніше' },
  });
};
