/**
 * Форматування дат, чисел і підбір форм слів для українського інтерфейсу.
 * @module utils/format
 */

const dateFormatter = new Intl.DateTimeFormat('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric' });
const dateTimeFormatter = new Intl.DateTimeFormat('uk-UA', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** @param {string|Date|null} value */
export const formatDate = (value) => (value ? dateFormatter.format(new Date(value)) : '–');

/** @param {string|Date|null} value */
export const formatDateTime = (value) => (value ? dateTimeFormatter.format(new Date(value)) : '–');

/** Рейтинг з одним знаком після коми («4,7»). */
export const formatRating = (value) =>
  Number(value || 0).toLocaleString('uk-UA', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Українська форма множини: 1 відгук, 2 відгуки, 5 відгуків.
 * @param {number} count
 * @param {[string, string, string]} forms форми для 1, 2–4 і 5+
 * @returns {string}
 */
export function plural(count, [one, few, many]) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** «3 відгуки» */
export const countLabel = (count, forms) => `${count} ${plural(count, forms)}`;

/** Тривалість у секундах → «2 д 5 год» / «3 год 12 хв». */
export function formatDuration(seconds) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days) return `${days} д ${hours} год`;
  if (hours) return `${hours} год ${minutes} хв`;
  return `${minutes} хв`;
}

/** Ініціали для аватара. */
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
