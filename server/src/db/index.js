/**
 * Підключення до бази даних та ініціалізація схеми.
 *
 * Основна СУБД – PostgreSQL 16. Для автоматизованих тестів і локальної демонстрації
 * без встановленого PostgreSQL підтримується SQLite (DB_DIALECT=sqlite): бізнес-логіка
 * однакова, відрізняється лише реалізація повнотекстового пошуку (див. SearchEngine).
 * @module db
 */
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { Sequelize } from 'sequelize';
import { defineModels } from './models/index.js';

/**
 * Обмеження CHECK та GIN-індекс повнотекстового пошуку, які Sequelize не створює
 * автоматично. Команди ідемпотентні, тому безпечно виконуються при кожному запуску.
 */
const POSTGRES_EXTRAS = [
  'ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_rating_check',
  'ALTER TABLE reviews ADD CONSTRAINT reviews_rating_check CHECK (rating BETWEEN 1 AND 5)',
  'ALTER TABLE reviews DROP CONSTRAINT IF EXISTS reviews_text_length_check',
  'ALTER TABLE reviews ADD CONSTRAINT reviews_text_length_check CHECK (text IS NULL OR char_length(text) <= 1000)',
  'ALTER TABLE libraries DROP CONSTRAINT IF EXISTS libraries_rating_check',
  'ALTER TABLE libraries ADD CONSTRAINT libraries_rating_check CHECK (rating_avg BETWEEN 0 AND 5 AND reviews_count >= 0)',
  'ALTER TABLE libraries DROP CONSTRAINT IF EXISTS libraries_description_check',
  'ALTER TABLE libraries ADD CONSTRAINT libraries_description_check CHECK (char_length(description) <= 1000)',
  `CREATE INDEX IF NOT EXISTS libraries_search_idx ON libraries
     USING GIN (to_tsvector('simple', coalesce(search_text, '')))`,
];

/**
 * Створює підключення та моделі.
 * @param {object} dbConfig секція db конфігурації
 * @param {import('winston').Logger} [logger]
 * @returns {{sequelize: Sequelize, models: ReturnType<typeof defineModels>, dialect: string}}
 */
export function createDatabase(dbConfig, logger) {
  const logging = dbConfig.logging && logger ? (sql) => logger.debug(sql) : false;
  if (dbConfig.dialect === 'sqlite' && dbConfig.storage !== ':memory:') {
    mkdirSync(dirname(dbConfig.storage), { recursive: true });
  }

  const sequelize =
    dbConfig.dialect === 'sqlite'
      ? new Sequelize({ dialect: 'sqlite', storage: dbConfig.storage, logging })
      : new Sequelize(dbConfig.name, dbConfig.user, dbConfig.password, {
          host: dbConfig.host,
          port: dbConfig.port,
          dialect: 'postgres',
          logging,
          pool: { max: 10, min: 0, idle: 10_000 },
        });

  return { sequelize, models: defineModels(sequelize), dialect: dbConfig.dialect };
}

/**
 * Створює відсутні таблиці та додаткові обмеження.
 * @param {{sequelize: Sequelize, dialect: string}} db
 * @param {{force?: boolean, alter?: boolean}} [options] force – перестворити схему (лише для тестів і seed)
 */
export async function initSchema(db, { force = false, alter = false } = {}) {
  await db.sequelize.sync({ force, alter });
  if (db.dialect === 'postgres') {
    // eslint-disable-next-line no-restricted-syntax
    for (const statement of POSTGRES_EXTRAS) {
      // Порядок важливий: спершу DROP, потім ADD, тому виконуємо послідовно
      // eslint-disable-next-line no-await-in-loop
      await db.sequelize.query(statement);
    }
  }
}
