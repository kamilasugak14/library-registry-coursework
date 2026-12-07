/**
 * Переносимі (PostgreSQL / SQLite) фрагменти умов для Sequelize.
 * @module common/sql
 */
import { Op, fn, col, where } from 'sequelize';

/**
 * Умова «стовпець містить підрядок» без урахування регістру.
 * Символи шаблону LIKE (% і _) з введення користувача видаляються.
 * @param {string} column ім'я стовпця в БД (snake_case)
 * @param {string} term рядок пошуку
 */
export function containsInsensitive(column, term) {
  const safe = term.toLowerCase().replace(/[%_\\]/g, '');
  return where(fn('lower', col(column)), { [Op.like]: `%${safe}%` });
}

/**
 * Межі періоду [from; to] для фільтрації за датою створення.
 * Кінцева дата включається повністю (до 23:59:59.999).
 * @param {Date|string} [from]
 * @param {Date|string} [to]
 * @returns {object|undefined} умова Sequelize або undefined, якщо межі не задані
 */
export function dateRange(from, to) {
  if (!from && !to) return undefined;
  const range = {};
  if (from) range[Op.gte] = new Date(from);
  if (to) {
    const end = new Date(to);
    end.setUTCHours(23, 59, 59, 999);
    range[Op.lte] = end;
  }
  return range;
}
