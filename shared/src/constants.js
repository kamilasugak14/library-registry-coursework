/**
 * Спільні константи предметної області.
 * Використовуються і сервером (схеми Joi, моделі), і клієнтом (форми, підписи),
 * щоб правила валідації та переліки значень не розходились між частинами системи.
 * @module shared/constants
 */

/** Ролі користувачів. Гість не має облікового запису, тому окремою роллю в БД не зберігається. */
export const ROLES = Object.freeze({
  USER: 'user',
  ADMIN: 'admin',
});

/** Життєвий цикл запису бібліотеки в реєстрі. */
export const LIBRARY_STATUS = Object.freeze({
  PENDING: 'pending',
  PUBLISHED: 'published',
  REJECTED: 'rejected',
  ARCHIVED: 'archived',
});

/** Українські підписи статусів для інтерфейсу. */
export const LIBRARY_STATUS_LABELS = Object.freeze({
  pending: 'На модерації',
  published: 'Опубліковано',
  rejected: 'Відхилено',
  archived: 'В архіві',
});

/** Типи заявок на модерацію. */
export const MODERATION_TYPE = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
});

/** Статуси заявок на модерацію. */
export const MODERATION_STATUS = Object.freeze({
  PENDING: 'pending',
  APPROVED: 'approved',
  PARTIALLY_APPROVED: 'partially_approved',
  REJECTED: 'rejected',
  WITHDRAWN: 'withdrawn',
});

export const MODERATION_STATUS_LABELS = Object.freeze({
  pending: 'Очікує розгляду',
  approved: 'Схвалено',
  partially_approved: 'Схвалено частково',
  rejected: 'Відхилено',
  withdrawn: 'Відкликано',
});

/** Типи сповіщень користувача. */
export const NOTIFICATION_TYPE = Object.freeze({
  MODERATION_APPROVED: 'moderation_approved',
  MODERATION_REJECTED: 'moderation_rejected',
  NEW_REVIEW: 'new_review',
  SYSTEM: 'system',
});

/** Перелік ліцензій, доступних для вибору у формах і фільтрах. */
export const LICENSES = Object.freeze([
  'MIT',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'GPL-2.0',
  'GPL-3.0',
  'LGPL-3.0',
  'MPL-2.0',
  'ISC',
  'Unlicense',
  'Proprietary',
]);

/** Варіанти сортування каталогу. */
export const SORT_OPTIONS = Object.freeze({
  UPDATED: 'updated',
  RATING: 'rating',
  NAME: 'name',
  RELEVANCE: 'relevance',
});

/** Обмеження полів, спільні для клієнтської та серверної валідації. */
export const LIMITS = Object.freeze({
  PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 50,
  EMAIL_MAX: 254,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 50,
  PASSWORD_MIN: 8,
  PASSWORD_MAX: 64,
  LIBRARY_NAME_MAX: 100,
  PACKAGE_NAME_MAX: 214,
  VERSION_MAX: 50,
  DESCRIPTION_MIN: 20,
  DESCRIPTION_MAX: 1000,
  URL_MAX: 500,
  TAGS_MAX: 8,
  TAG_MAX: 30,
  REVIEW_MAX: 1000,
  REJECT_REASON_MIN: 10,
  REJECT_REASON_MAX: 500,
  COMPARE_MIN: 2,
  COMPARE_MAX: 3,
  RATING_MIN: 1,
  RATING_MAX: 5,
});

/** Поля бібліотеки, зміни яких проходять модерацію. Порядок визначає порядок показу у порівнянні. */
export const MODERATED_FIELDS = Object.freeze([
  'name',
  'packageName',
  'version',
  'ecosystemId',
  'license',
  'repositoryUrl',
  'description',
  'tags',
]);

/** Людиночитні назви полів бібліотеки (для порівняння версій і повідомлень про помилки). */
export const FIELD_LABELS = Object.freeze({
  name: 'Назва',
  packageName: 'Назва пакета',
  version: 'Версія',
  ecosystemId: 'Мова / екосистема',
  license: 'Ліцензія',
  repositoryUrl: 'URL репозиторію',
  description: 'Опис',
  tags: 'Теги',
});
