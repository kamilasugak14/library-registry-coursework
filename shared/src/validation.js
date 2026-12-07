/**
 * Чисті функції валідації, що повторюють серверні правила на клієнті.
 * Кожна функція повертає текст помилки українською мовою або null, якщо значення коректне.
 * @module shared/validation
 */
import { LICENSES, LIMITS } from './constants.js';

/** Спрощений, але практичний шаблон e-mail (локальна частина@домен.зона). */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Версія у форматі SemVer з необов'язковим префіксом «v» і суфіксом pre-release. */
export const VERSION_PATTERN = /^v?\d+(\.\d+){0,2}([-+][0-9A-Za-z.-]+)?$/;

/** Назва пакета: латиниця, цифри, крапка, дефіс, підкреслення, «/» та «@» для scoped-пакетів. */
export const PACKAGE_NAME_PATTERN = /^[@A-Za-z0-9][A-Za-z0-9._\-/:]*$/;

/**
 * Перевіряє адресу електронної пошти.
 * @param {string} value
 * @returns {string|null}
 */
export function validateEmail(value) {
  const email = (value ?? '').trim();
  if (!email) return 'Вкажіть електронну пошту';
  if (email.length > LIMITS.EMAIL_MAX) return `Не більше ${LIMITS.EMAIL_MAX} символів`;
  if (!EMAIL_PATTERN.test(email)) return 'Некоректний формат електронної пошти';
  return null;
}

/**
 * Перевіряє відображуване ім'я користувача.
 * @param {string} value
 * @returns {string|null}
 */
export function validateDisplayName(value) {
  const name = (value ?? '').trim();
  if (name.length < LIMITS.DISPLAY_NAME_MIN) {
    return `Ім'я має містити щонайменше ${LIMITS.DISPLAY_NAME_MIN} символи`;
  }
  if (name.length > LIMITS.DISPLAY_NAME_MAX) return `Не більше ${LIMITS.DISPLAY_NAME_MAX} символів`;
  return null;
}

/**
 * Перевіряє пароль: довжина 8–64, щонайменше одна літера та одна цифра.
 * @param {string} value
 * @returns {string|null}
 */
export function validatePassword(value) {
  const password = value ?? '';
  if (password.length < LIMITS.PASSWORD_MIN) {
    return `Пароль має містити щонайменше ${LIMITS.PASSWORD_MIN} символів`;
  }
  if (password.length > LIMITS.PASSWORD_MAX) return `Не більше ${LIMITS.PASSWORD_MAX} символів`;
  if (!/[A-Za-zА-Яа-яІіЇїЄєҐґ]/.test(password) || !/\d/.test(password)) {
    return 'Пароль має містити хоча б одну літеру та одну цифру';
  }
  return null;
}

/**
 * Оцінює надійність пароля за чотирма критеріями (для індикатора з чотирьох блоків).
 * Критерії: достатня довжина, наявність цифр, наявність спецсимволів,
 * літери різного регістру або довжина від 12 символів.
 * @param {string} password
 * @returns {number} значення від 0 до 4
 */
export function passwordStrength(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= LIMITS.PASSWORD_MIN) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9А-Яа-яІіЇїЄєҐґ]/.test(password)) score += 1;
  if ((/[a-zа-я]/.test(password) && /[A-ZА-Я]/.test(password)) || password.length >= 12) score += 1;
  return score;
}

/**
 * Перевіряє URL репозиторію: лише http(s), коректний хост.
 * @param {string} value
 * @returns {string|null}
 */
export function validateRepositoryUrl(value) {
  const raw = (value ?? '').trim();
  if (!raw) return 'Вкажіть URL репозиторію';
  if (raw.length > LIMITS.URL_MAX) return `Не більше ${LIMITS.URL_MAX} символів`;
  if (!/^https?:\/\//i.test(raw)) return 'URL має починатися з https://';
  try {
    const url = new URL(raw);
    if (!url.hostname.includes('.')) return 'Некоректна адреса репозиторію';
  } catch {
    return 'Некоректна адреса репозиторію';
  }
  return null;
}

/**
 * Нормалізує тег: нижній регістр, пробіли замінюються дефісами.
 * @param {string} tag
 * @returns {string}
 */
export function normalizeTag(tag) {
  return (tag ?? '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, LIMITS.TAG_MAX);
}

/**
 * Перевіряє всю форму бібліотеки й повертає об'єкт помилок за полями.
 * @param {object} data дані форми
 * @param {string} data.name
 * @param {string} [data.packageName]
 * @param {string} data.version
 * @param {number|string} data.ecosystemId
 * @param {string} data.license
 * @param {string} data.repositoryUrl
 * @param {string} data.description
 * @param {string[]} [data.tags]
 * @returns {Record<string, string>} порожній об'єкт, якщо помилок немає
 */
export function validateLibrary(data) {
  const errors = {};
  const name = (data.name ?? '').trim();
  if (!name) errors.name = 'Вкажіть назву бібліотеки';
  else if (name.length > LIMITS.LIBRARY_NAME_MAX) {
    errors.name = `Не більше ${LIMITS.LIBRARY_NAME_MAX} символів`;
  }

  const packageName = (data.packageName ?? '').trim();
  if (packageName && !PACKAGE_NAME_PATTERN.test(packageName)) {
    errors.packageName = 'Назва пакета може містити латиницю, цифри та символи . _ - / @';
  }

  const version = (data.version ?? '').trim();
  if (!version) errors.version = 'Вкажіть версію';
  else if (!VERSION_PATTERN.test(version)) errors.version = 'Версія має бути у форматі 1.2.3';

  if (!data.ecosystemId) errors.ecosystemId = 'Оберіть мову програмування';
  if (!LICENSES.includes(data.license)) errors.license = 'Оберіть ліцензію зі списку';

  const urlError = validateRepositoryUrl(data.repositoryUrl);
  if (urlError) errors.repositoryUrl = urlError;

  const description = (data.description ?? '').trim();
  if (description.length < LIMITS.DESCRIPTION_MIN) {
    errors.description = `Опис має містити щонайменше ${LIMITS.DESCRIPTION_MIN} символів`;
  } else if (description.length > LIMITS.DESCRIPTION_MAX) {
    errors.description = `Не більше ${LIMITS.DESCRIPTION_MAX} символів`;
  }

  if ((data.tags ?? []).length > LIMITS.TAGS_MAX) {
    errors.tags = `Не більше ${LIMITS.TAGS_MAX} тегів`;
  }
  return errors;
}

/**
 * Перевіряє оцінку та текст відгуку.
 * @param {{rating: number, text?: string}} data
 * @returns {Record<string, string>}
 */
export function validateReview({ rating, text }) {
  const errors = {};
  if (!Number.isInteger(rating) || rating < LIMITS.RATING_MIN || rating > LIMITS.RATING_MAX) {
    errors.rating = 'Оберіть оцінку від 1 до 5';
  }
  if ((text ?? '').length > LIMITS.REVIEW_MAX) {
    errors.text = `Відгук не може перевищувати ${LIMITS.REVIEW_MAX} символів`;
  }
  return errors;
}
