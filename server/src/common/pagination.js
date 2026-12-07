/**
 * Допоміжні функції пагінації (LIMIT/OFFSET на рівні SQL).
 * @module common/pagination
 */
import { LIMITS } from '@registry/shared';

/**
 * Нормалізує параметри сторінки з рядка запиту.
 * @param {{page?: number|string, limit?: number|string}} query
 * @returns {{page: number, limit: number, offset: number}}
 */
export function parsePagination({ page, limit } = {}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const requested = Number.parseInt(limit, 10) || LIMITS.PAGE_SIZE;
  const safeLimit = Math.min(Math.max(1, requested), LIMITS.MAX_PAGE_SIZE);
  return { page: safePage, limit: safeLimit, offset: (safePage - 1) * safeLimit };
}

/**
 * Формує стандартну відповідь зі сторінкою записів.
 * @template T
 * @param {T[]} items записи поточної сторінки
 * @param {number} total загальна кількість записів
 * @param {{page: number, limit: number}} pagination
 * @returns {{items: T[], page: number, limit: number, total: number, totalPages: number}}
 */
export function buildPage(items, total, { page, limit }) {
  return {
    items,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
