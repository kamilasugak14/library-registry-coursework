/**
 * Допоміжні функції HTTP-рівня, спільні для контролерів.
 * @module common/http
 */

/**
 * Формує контекст виконавця дії: дані автентифікованого користувача та IP-адреса.
 * Менеджери не залежать від об'єкта запиту Express, а отримують лише цей контекст.
 * @param {import('express').Request} req
 * @returns {{id?: number, role?: string, email?: string, displayName?: string, ip: string}}
 */
export const actorOf = (req) => ({ ...(req.user ?? {}), ip: req.ip });

/**
 * Перетворює модель користувача на об'єкт для відповіді API (без чутливих полів).
 * @param {import('sequelize').Model} user
 */
export const toUserDto = (user) => ({
  id: user.id,
  email: user.email,
  displayName: user.displayName,
  role: user.role,
  notifyReviews: user.notifyReviews,
  isBlocked: user.isBlocked,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt ?? null,
});
