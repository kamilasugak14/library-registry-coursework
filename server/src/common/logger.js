/**
 * Структуроване логування на базі Winston.
 * У production записи виводяться у форматі JSON (зручно для збирачів логів),
 * помилки додатково зберігаються у файл logs/error.log для подальшого аналізу.
 * @module common/logger
 */
import winston from 'winston';

const { combine, timestamp, json, colorize, printf, errors } = winston.format;

const devFormat = printf(({ level, message, timestamp: time, stack, ...meta }) => {
  const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  return `${time} ${level}: ${stack || message}${rest}`;
});

/**
 * Створює логер з урахуванням середовища.
 * @param {{level?: string, env?: string}} [options]
 * @returns {winston.Logger}
 */
export function createLogger({ level = 'info', env = 'development' } = {}) {
  const silent = level === 'silent';
  const isProduction = env === 'production';

  const transports = [new winston.transports.Console()];
  if (isProduction) {
    transports.push(new winston.transports.File({ filename: 'logs/error.log', level: 'error' }));
  }

  return winston.createLogger({
    level: silent ? 'error' : level,
    silent,
    format: isProduction
      ? combine(errors({ stack: true }), timestamp(), json())
      : combine(errors({ stack: true }), colorize(), timestamp({ format: 'HH:mm:ss' }), devFormat),
    transports,
  });
}

/** Логер за замовчуванням, налаштований зі змінних оточення. */
export const logger = createLogger({
  level: process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
  env: process.env.NODE_ENV,
});
