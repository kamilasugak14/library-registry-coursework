/**
 * Реєстрація моделей Sequelize та зв'язків між ними.
 * @module db/models
 */
import defineUser from './User.js';
import defineEcosystem from './Ecosystem.js';
import defineLibrary from './Library.js';
import { defineTag, defineLibraryTag } from './Tag.js';
import defineReview from './Review.js';
import defineModerationRequest from './ModerationRequest.js';
import defineBookmark from './Bookmark.js';
import defineNotification from './Notification.js';
import defineAuditLog from './AuditLog.js';
import definePasswordResetToken from './PasswordResetToken.js';

/**
 * Створює всі моделі для переданого підключення та налаштовує асоціації.
 * @param {import('sequelize').Sequelize} sequelize
 * @returns {Record<string, import('sequelize').ModelStatic<any>>}
 */
export function defineModels(sequelize) {
  const User = defineUser(sequelize);
  const Ecosystem = defineEcosystem(sequelize);
  const Library = defineLibrary(sequelize);
  const Tag = defineTag(sequelize);
  const LibraryTag = defineLibraryTag(sequelize);
  const Review = defineReview(sequelize);
  const ModerationRequest = defineModerationRequest(sequelize);
  const Bookmark = defineBookmark(sequelize);
  const Notification = defineNotification(sequelize);
  const AuditLog = defineAuditLog(sequelize);
  const PasswordResetToken = definePasswordResetToken(sequelize);

  const required = (name) => ({ name, allowNull: false });

  // Бібліотека належить автору та екосистемі
  User.hasMany(Library, { as: 'libraries', foreignKey: required('ownerId'), onDelete: 'RESTRICT' });
  Library.belongsTo(User, { as: 'owner', foreignKey: required('ownerId'), onDelete: 'RESTRICT' });
  Ecosystem.hasMany(Library, {
    as: 'libraries',
    foreignKey: required('ecosystemId'),
    onDelete: 'RESTRICT',
  });
  Library.belongsTo(Ecosystem, {
    as: 'ecosystem',
    foreignKey: required('ecosystemId'),
    onDelete: 'RESTRICT',
  });

  // Теги: зв'язок багато-до-багатьох через library_tags
  Library.belongsToMany(Tag, {
    through: LibraryTag,
    as: 'tags',
    foreignKey: 'libraryId',
    otherKey: 'tagId',
    onDelete: 'CASCADE',
  });
  Tag.belongsToMany(Library, {
    through: LibraryTag,
    as: 'libraries',
    foreignKey: 'tagId',
    otherKey: 'libraryId',
    onDelete: 'CASCADE',
  });

  // Відгуки
  Library.hasMany(Review, { as: 'reviews', foreignKey: required('libraryId'), onDelete: 'CASCADE' });
  Review.belongsTo(Library, { as: 'library', foreignKey: required('libraryId'), onDelete: 'CASCADE' });
  User.hasMany(Review, { as: 'reviews', foreignKey: required('userId'), onDelete: 'CASCADE' });
  Review.belongsTo(User, { as: 'author', foreignKey: required('userId'), onDelete: 'CASCADE' });

  // Заявки на модерацію
  Library.hasMany(ModerationRequest, {
    as: 'moderationRequests',
    foreignKey: required('libraryId'),
    onDelete: 'CASCADE',
  });
  ModerationRequest.belongsTo(Library, {
    as: 'library',
    foreignKey: required('libraryId'),
    onDelete: 'CASCADE',
  });
  ModerationRequest.belongsTo(User, { as: 'author', foreignKey: required('authorId') });
  ModerationRequest.belongsTo(User, {
    as: 'reviewer',
    foreignKey: 'reviewerId',
    onDelete: 'SET NULL',
  });

  // Закладки
  Bookmark.belongsTo(User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
  Bookmark.belongsTo(Library, { as: 'library', foreignKey: 'libraryId', onDelete: 'CASCADE' });

  // Сповіщення
  User.hasMany(Notification, { as: 'notifications', foreignKey: required('userId') });
  Notification.belongsTo(User, { as: 'user', foreignKey: required('userId'), onDelete: 'CASCADE' });
  Notification.belongsTo(Library, { as: 'library', foreignKey: 'libraryId', onDelete: 'SET NULL' });

  // Журнал аудиту та токени відновлення пароля
  AuditLog.belongsTo(User, { as: 'user', foreignKey: 'userId', onDelete: 'SET NULL' });
  PasswordResetToken.belongsTo(User, {
    as: 'user',
    foreignKey: required('userId'),
    onDelete: 'CASCADE',
  });

  return {
    User,
    Ecosystem,
    Library,
    Tag,
    LibraryTag,
    Review,
    ModerationRequest,
    Bookmark,
    Notification,
    AuditLog,
    PasswordResetToken,
  };
}
