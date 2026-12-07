/**
 * Композиційний корінь застосунку: створення та зв'язування всіх компонентів
 * (репозиторії → менеджери → контролери). Залежності передаються через конструктори,
 * що дозволяє у тестах підміняти зовнішні інтеграції (пошту, GitHub API).
 * @module container
 */
import { TtlCache } from './common/TtlCache.js';
import { createAuthMiddleware } from './gateway/middleware.js';
import { GitHubVerifier } from './integrations/GitHubVerifier.js';
import { MailClient } from './integrations/MailClient.js';
import { AdminController } from './modules/admin/AdminController.js';
import { AdminManager } from './modules/admin/AdminManager.js';
import { AuditLogger } from './modules/admin/AuditLogger.js';
import { StatsManager } from './modules/admin/StatsManager.js';
import { AuthController } from './modules/auth/AuthController.js';
import { AuthManager } from './modules/auth/AuthManager.js';
import { PasswordHasher } from './modules/auth/PasswordHasher.js';
import { PasswordResetRepository } from './modules/auth/PasswordResetRepository.js';
import { TokenService } from './modules/auth/TokenService.js';
import { BookmarkController } from './modules/bookmarks/BookmarkController.js';
import { BookmarkRepository } from './modules/bookmarks/BookmarkRepository.js';
import { EcosystemRepository } from './modules/libraries/EcosystemRepository.js';
import { LibraryController } from './modules/libraries/LibraryController.js';
import { LibraryManager } from './modules/libraries/LibraryManager.js';
import { LibraryRepository } from './modules/libraries/LibraryRepository.js';
import { SearchController } from './modules/libraries/SearchController.js';
import { SearchEngine } from './modules/libraries/SearchEngine.js';
import { TagRepository } from './modules/libraries/TagRepository.js';
import { ModerationController } from './modules/moderation/ModerationController.js';
import { ModerationManager } from './modules/moderation/ModerationManager.js';
import { ModerationRepository } from './modules/moderation/ModerationRepository.js';
import { NotificationController } from './modules/notifications/NotificationController.js';
import { NotificationManager } from './modules/notifications/NotificationManager.js';
import { ReviewController } from './modules/reviews/ReviewController.js';
import { ReviewManager } from './modules/reviews/ReviewManager.js';
import { ReviewRepository } from './modules/reviews/ReviewRepository.js';
import { UserController } from './modules/users/UserController.js';
import { UserManager } from './modules/users/UserManager.js';
import { UserRepository } from './modules/users/UserRepository.js';

/**
 * @param {object} options
 * @param {object} options.config конфігурація (див. config/index.js)
 * @param {{sequelize: import('sequelize').Sequelize, models: object, dialect: string}} options.db
 * @param {import('winston').Logger} options.logger
 * @param {{sendMail: Function}} [options.mailTransport] власний поштовий транспорт
 * @param {typeof fetch} [options.fetchImpl] реалізація fetch для GitHubVerifier
 */
export function createContainer({ config, db, logger, mailTransport, fetchImpl }) {
  const { models, sequelize, dialect } = db;

  // Інфраструктура та інтеграції
  const cache = new TtlCache(config.cache);
  const auditLogger = new AuditLogger({ models, logger });
  const mailClient = new MailClient({ mailConfig: config.mail, logger, transport: mailTransport });
  const githubVerifier = new GitHubVerifier({
    ...config.github,
    enabled: config.github.verify,
    fetchImpl,
    logger,
  });
  const tokenService = new TokenService(config.jwt);
  const passwordHasher = new PasswordHasher(config.bcryptRounds);

  // Репозиторії (доступ до даних)
  const userRepository = new UserRepository(models);
  const libraryRepository = new LibraryRepository(models);
  const tagRepository = new TagRepository(models);
  const ecosystemRepository = new EcosystemRepository(models);
  const moderationRepository = new ModerationRepository(models, libraryRepository);
  const reviewRepository = new ReviewRepository(models);
  const bookmarkRepository = new BookmarkRepository(models, libraryRepository);
  const resetRepository = new PasswordResetRepository(models);

  // Менеджери (бізнес-логіка)
  const notificationManager = new NotificationManager({ models, userRepository, mailClient });
  const authManager = new AuthManager({
    userRepository,
    resetRepository,
    passwordHasher,
    tokenService,
    mailClient,
    auditLogger,
    sequelize,
    config,
  });
  const libraryManager = new LibraryManager({
    libraryRepository,
    tagRepository,
    ecosystemRepository,
    moderationRepository,
    bookmarkRepository,
    reviewRepository,
    githubVerifier,
    auditLogger,
    cache,
    sequelize,
  });
  const searchEngine = new SearchEngine({
    sequelize,
    dialect,
    models,
    libraryRepository,
    tagRepository,
    cache,
  });
  const moderationManager = new ModerationManager({
    moderationRepository,
    tagRepository,
    ecosystemRepository,
    notificationManager,
    githubVerifier,
    auditLogger,
    cache,
    sequelize,
  });
  const reviewManager = new ReviewManager({
    reviewRepository,
    libraryRepository,
    userRepository,
    notificationManager,
    tokenService,
    auditLogger,
    cache,
    sequelize,
    config,
  });
  const userManager = new UserManager({
    userRepository,
    libraryRepository,
    reviewRepository,
    bookmarkRepository,
    passwordHasher,
    tokenService,
    auditLogger,
  });
  const adminManager = new AdminManager({
    userRepository,
    libraryRepository,
    tagRepository,
    ecosystemRepository,
    notificationManager,
    mailClient,
    auditLogger,
    cache,
  });
  const statsManager = new StatsManager({ models });

  // Контролери. Порядок важливий: статичні шляхи (/libraries/facets, /libraries/compare)
  // мають реєструватися раніше за параметризований /libraries/:id
  const controllers = [
    new SearchController(searchEngine),
    new LibraryController(libraryManager),
    new ReviewController(reviewManager),
    new AuthController(authManager),
    new UserController(userManager),
    new BookmarkController(bookmarkRepository, libraryRepository),
    new NotificationController(notificationManager),
    new ModerationController(moderationManager),
    new AdminController(adminManager, statsManager, auditLogger),
  ];

  return {
    config,
    db,
    logger,
    cache,
    mailClient,
    githubVerifier,
    tokenService,
    passwordHasher,
    managers: {
      authManager,
      libraryManager,
      searchEngine,
      moderationManager,
      reviewManager,
      userManager,
      adminManager,
      statsManager,
      notificationManager,
      auditLogger,
    },
    routes: controllers.flatMap((controller) => controller.routes()),
    auth: createAuthMiddleware({ tokenService, userRepository }),
  };
}
