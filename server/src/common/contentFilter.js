/**
 * Фільтр забороненої лексики та типових спам-маркерів у відгуках.
 * Перелік можна перевизначити змінною оточення FORBIDDEN_WORDS (через кому).
 * @module common/contentFilter
 */

export const DEFAULT_FORBIDDEN_WORDS = Object.freeze([
  'casino',
  'viagra',
  'free money',
  'казино',
  'ставки на спорт',
  'швидкий заробіток',
]);

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Шукає заборонені слова та фрази в тексті без урахування регістру.
 * Межі слів перевіряються з урахуванням кирилиці (вбудоване \b її не підтримує).
 * @param {string} text текст для перевірки
 * @param {readonly string[]} [words] перелік заборонених слів
 * @returns {string[]} знайдені заборонені слова
 */
export function findForbiddenWords(text, words = DEFAULT_FORBIDDEN_WORDS) {
  if (!text) return [];
  return words.filter((word) => {
    const pattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(word)}($|[^\\p{L}\\p{N}])`, 'iu');
    return pattern.test(text);
  });
}
