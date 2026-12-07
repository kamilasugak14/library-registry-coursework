/**
 * Наповнення бази даних демонстраційними даними.
 * Запуск: npm run seed (повторний запуск без прапорця --reset нічого не змінює,
 * якщо дані вже є; з прапорцем --reset схема перестворюється).
 * @module db/seed
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { createLogger } from '../common/logger.js';
import { loadConfig } from '../config/index.js';
import { createDatabase, initSchema } from './index.js';
import {
  DEMO_PASSWORD,
  ECOSYSTEMS,
  LIBRARIES,
  PENDING_LIBRARIES,
  PENDING_UPDATE,
  REJECTED_LIBRARY,
  REVIEW_TEXTS,
  TAGS,
  USERS,
} from './seed-data.js';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days, hours = 10) =>
  new Date(Date.now() - days * DAY + hours * 60 * 60 * 1000 - 12 * 60 * 60 * 1000);

async function seed() {
  const reset = process.argv.includes('--reset');
  const config = loadConfig();
  const logger = createLogger({ level: 'info', env: config.env });
  const db = createDatabase(config.db, logger);
  const { models, sequelize } = db;

  await initSchema(db, { force: reset });
  if (!reset && (await models.User.count()) > 0) {
    logger.info('Дані вже існують. Для перестворення запустіть: npm run seed -- --reset');
    await sequelize.close();
    return;
  }

  await sequelize.transaction(async (transaction) => {
    const opts = { transaction };

    const ecosystems = await models.Ecosystem.bulkCreate(ECOSYSTEMS, opts);
    const ecosystemId = (name) => ecosystems.find((e) => e.name === name).id;
    const tags = await models.Tag.bulkCreate(
      TAGS.map((name) => ({ name })),
      opts,
    );
    const tagsByName = (names) => tags.filter((tag) => names.includes(tag.name));

    // Користувачі: адміністратор і демонстраційні акаунти з датами реєстрації за останній місяць
    const admin = await models.User.create(
      {
        email: config.admin.email,
        displayName: 'Адміністратор',
        role: 'admin',
        passwordHash: await bcrypt.hash(config.admin.password, config.bcryptRounds),
        createdAt: daysAgo(45),
        lastLoginAt: daysAgo(0),
      },
      opts,
    );
    const demoHash = await bcrypt.hash(DEMO_PASSWORD, config.bcryptRounds);
    const users = { admin };
    // eslint-disable-next-line no-restricted-syntax
    for (const [index, item] of USERS.entries()) {
      // eslint-disable-next-line no-await-in-loop
      users[item.key] = await models.User.create(
        {
          email: item.email,
          displayName: item.displayName,
          passwordHash: demoHash,
          createdAt: daysAgo(28 - index * 4),
          lastLoginAt: daysAgo(index % 3),
        },
        opts,
      );
    }
    // Відгуки залишають лише звичайні користувачі
    const reviewers = USERS.map((item) => users[item.key]);

    // Опубліковані бібліотеки з відгуками
    // eslint-disable-next-line no-restricted-syntax
    for (const [index, item] of LIBRARIES.entries()) {
      const created = daysAgo(27 - (index % 25), index % 12);
      const owner = users[item.owner];
      // eslint-disable-next-line no-await-in-loop
      const library = await models.Library.create(
        {
          ...pickLibraryFields(item),
          ecosystemId: ecosystemId(item.ecosystem),
          ownerId: owner.id,
          status: 'published',
          isVerified: true,
          publishedAt: created,
          createdAt: created,
          updatedAt: created,
        },
        // silent: дата оновлення береться з даних, а не встановлюється поточною
        { ...opts, silent: true },
      );
      // eslint-disable-next-line no-await-in-loop
      await library.setTags(tagsByName(item.tags), opts);
      // eslint-disable-next-line no-await-in-loop
      await models.ModerationRequest.create(
        {
          libraryId: library.id,
          authorId: owner.id,
          type: 'create',
          status: 'approved',
          reviewerId: admin.id,
          reviewedAt: created,
          createdAt: created,
        },
        opts,
      );

      const authors = reviewers.filter((user) => user.id !== owner.id);
      const reviews = item.ratings.map((rating, i) => {
        const texts = REVIEW_TEXTS[rating] ?? [];
        return {
          libraryId: library.id,
          userId: authors[(index + i) % authors.length].id,
          rating,
          text: texts.length ? texts[(index + i) % texts.length] : null,
          createdAt: daysAgo(Math.max(1, 20 - i * 3 - (index % 5))),
        };
      });
      // eslint-disable-next-line no-await-in-loop
      await models.Review.bulkCreate(
        reviews.map((review) => ({ ...review, updatedAt: review.createdAt })),
        { ...opts, silent: true },
      );
      const average = item.ratings.reduce((sum, value) => sum + value, 0) / item.ratings.length;
      // eslint-disable-next-line no-await-in-loop
      await library.update(
        { ratingAvg: Math.round(average * 100) / 100, reviewsCount: item.ratings.length },
        { ...opts, silent: true },
      );
    }

    // Заявки, що очікують модерації
    // eslint-disable-next-line no-restricted-syntax
    for (const [index, item] of PENDING_LIBRARIES.entries()) {
      // eslint-disable-next-line no-await-in-loop
      const library = await models.Library.create(
        {
          ...pickLibraryFields(item),
          ecosystemId: ecosystemId(item.ecosystem),
          ownerId: users[item.owner].id,
          status: 'pending',
          isVerified: true,
          createdAt: daysAgo(1 - index * 0.2),
        },
        opts,
      );
      // eslint-disable-next-line no-await-in-loop
      await library.setTags(tagsByName(item.tags), opts);
      // eslint-disable-next-line no-await-in-loop
      await models.ModerationRequest.create(
        {
          libraryId: library.id,
          authorId: users[item.owner].id,
          type: 'create',
          createdAt: daysAgo(1 - index * 0.2),
        },
        opts,
      );
    }

    // Відхилена заявка
    const rejected = await models.Library.create(
      {
        ...pickLibraryFields(REJECTED_LIBRARY),
        ecosystemId: ecosystemId(REJECTED_LIBRARY.ecosystem),
        ownerId: users[REJECTED_LIBRARY.owner].id,
        status: 'rejected',
        rejectionReason: REJECTED_LIBRARY.reason,
        createdAt: daysAgo(6),
      },
      opts,
    );
    await rejected.setTags(tagsByName(REJECTED_LIBRARY.tags), opts);
    await models.ModerationRequest.create(
      {
        libraryId: rejected.id,
        authorId: users[REJECTED_LIBRARY.owner].id,
        type: 'create',
        status: 'rejected',
        reason: REJECTED_LIBRARY.reason,
        reviewerId: admin.id,
        reviewedAt: daysAgo(5),
        createdAt: daysAgo(6),
      },
      opts,
    );

    // Пропозиція змін до опублікованої бібліотеки
    const target = await models.Library.findOne({ where: { name: PENDING_UPDATE.library }, transaction });
    await models.ModerationRequest.create(
      {
        libraryId: target.id,
        authorId: users[PENDING_UPDATE.author].id,
        type: 'update',
        changes: PENDING_UPDATE.changes,
        createdAt: daysAgo(0, 6),
      },
      opts,
    );

    // Сповіщення та записи журналу для демонстрації
    await models.Notification.bulkCreate(
      [
        {
          userId: users.olena.id,
          type: 'moderation_rejected',
          title: 'Заявку відхилено',
          message: `Заявку на додавання бібліотеки «left-pad» відхилено. Причина: ${REJECTED_LIBRARY.reason}`,
          libraryId: rejected.id,
          createdAt: daysAgo(5),
        },
        {
          userId: users.olena.id,
          type: 'new_review',
          title: 'Новий відгук',
          message: 'Новий відгук від Андрій Мельник до бібліотеки «Express»: оцінка 5/5.',
          createdAt: daysAgo(1),
        },
        {
          userId: users.olena.id,
          type: 'system',
          title: 'Ласкаво просимо!',
          message: 'Дякуємо за реєстрацію в реєстрі програмних бібліотек.',
          isRead: true,
          createdAt: daysAgo(20),
        },
      ],
      opts,
    );
    const auditEvents = [admin, ...reviewers].flatMap((user, index) =>
      [0, 2, 5, 9, 14].map((offset) => ({
        userId: user.id,
        action: 'auth.login',
        entityType: 'user',
        entityId: user.id,
        ip: `192.168.0.${10 + index}`,
        createdAt: daysAgo(offset + (index % 3)),
      })),
    );
    await models.AuditLog.bulkCreate(auditEvents, opts);
  });

  logger.info(`Демонстраційні дані створено. Адміністратор: ${config.admin.email}`);
  logger.info(`Демо-користувачі: ${USERS.map((u) => u.email).join(', ')} (пароль ${DEMO_PASSWORD})`);
  await sequelize.close();
}

function pickLibraryFields(item) {
  const { name, packageName, version, license, repositoryUrl, description } = item;
  return { name, packageName, version, license, repositoryUrl, description };
}

seed().catch((error) => {
  // eslint-disable-next-line no-console
  console.error('Помилка наповнення БД:', error);
  process.exit(1);
});
