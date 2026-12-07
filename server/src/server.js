/**
 * Точка входу серверної частини: підключення до БД, ініціалізація схеми,
 * запуск HTTP-сервера та коректне завершення роботи за сигналами ОС.
 * @module server
 */
import 'dotenv/config';
import { createApp } from './app.js';
import { createLogger } from './common/logger.js';
import { loadConfig } from './config/index.js';
import { createContainer } from './container.js';
import { createDatabase, initSchema } from './db/index.js';

async function main() {
  const config = loadConfig();
  const logger = createLogger({ level: config.logLevel, env: config.env });
  const db = createDatabase(config.db, logger);

  await db.sequelize.authenticate();
  await initSchema(db, { alter: config.db.sync === 'alter' });
  logger.info(`Підключено до БД (${config.db.dialect})`);

  const app = createApp(createContainer({ config, db, logger }));
  const server = app.listen(config.port, () => {
    logger.info(`API запущено: http://localhost:${config.port}/api (документація: /api/docs)`);
  });

  const shutdown = (signal) => {
    logger.info(`Отримано ${signal}, завершення роботи...`);
    server.close(async () => {
      await db.sequelize.close();
      process.exit(0);
    });
    // Аварійне завершення, якщо активні з'єднання не закрилися вчасно
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Не вдалося запустити сервер:', error);
  process.exit(1);
});
