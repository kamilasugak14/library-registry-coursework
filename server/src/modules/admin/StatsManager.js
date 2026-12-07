/**
 * Системна статистика для сторінки аналітики адміністратора та експорт у CSV.
 *
 * Денні ряди будуються на рівні застосунку: з БД вибираються лише позначки часу
 * за період, а групування за датою виконується в JavaScript. Це дає однаковий
 * результат для PostgreSQL і SQLite без залежності від функцій дат конкретної СУБД.
 * @module admin/StatsManager
 */
import { Op, fn, col } from 'sequelize';
import { LIBRARY_STATUS, MODERATION_STATUS } from '@registry/shared';
import { dateRange } from '../../common/sql.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PERIOD_DAYS = 30;

/** Дата у форматі РРРР-ММ-ДД (UTC). */
const toDay = (value) => new Date(value).toISOString().slice(0, 10);

/**
 * Нормалізує період: за замовчуванням – останні 30 днів включно з сьогоднішнім.
 * @param {{from?: string|Date, to?: string|Date}} period
 */
export function resolvePeriod({ from, to } = {}) {
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(end.getTime() - (DEFAULT_PERIOD_DAYS - 1) * DAY_MS);
  return { from: toDay(start), to: toDay(end) };
}

/** Перелік днів періоду (включно з обома межами). */
export function listDays(from, to) {
  const days = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY_MS) days.push(toDay(t));
  return days;
}

/** Екранує значення комірки CSV згідно з RFC 4180. */
export function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export class StatsManager {
  /** @param {{models: Record<string, import('sequelize').ModelStatic<any>>}} deps */
  constructor({ models }) {
    this.models = models;
  }

  /**
   * Підраховує кількість записів моделі за кожен день періоду.
   * @param {import('sequelize').ModelStatic<any>} Model
   * @param {object} period
   * @param {object} [extraWhere]
   * @param {{paranoid?: boolean}} [options]
   */
  async dailyCounts(Model, period, extraWhere = {}, { paranoid = true } = {}) {
    const rows = await Model.findAll({
      attributes: ['createdAt'],
      where: { ...extraWhere, createdAt: dateRange(period.from, period.to) },
      raw: true,
      paranoid,
    });
    return rows.reduce((acc, row) => {
      const day = toDay(row.createdAt);
      acc[day] = (acc[day] ?? 0) + 1;
      return acc;
    }, {});
  }

  /**
   * Зведені показники, денна активність і топ-5 авторів.
   * @param {{from?: string, to?: string}} query
   */
  async overview(query) {
    const period = resolvePeriod(query);
    const { User, Library, ModerationRequest } = this.models;
    const range = dateRange(period.from, period.to);

    const [libraries, users, activeUsers, requests, pendingRequests] = await Promise.all([
      Library.count({ where: { status: LIBRARY_STATUS.PUBLISHED } }),
      User.count(),
      User.count({ where: { lastLoginAt: range } }),
      ModerationRequest.count({ where: { createdAt: range } }),
      ModerationRequest.count({ where: { status: MODERATION_STATUS.PENDING } }),
    ]);

    const [requestsByDay, registrationsByDay] = await Promise.all([
      this.dailyCounts(ModerationRequest, period),
      this.dailyCounts(User, period),
    ]);
    const series = listDays(period.from, period.to).map((date) => ({
      date,
      requests: requestsByDay[date] ?? 0,
      registrations: registrationsByDay[date] ?? 0,
    }));

    return {
      period,
      totals: {
        libraries,
        users,
        activeUsers,
        requests,
        pendingRequests,
        uptimeSeconds: Math.round(process.uptime()),
      },
      series,
      topAuthors: await this.topAuthors(),
    };
  }

  /** П'ять користувачів з найбільшою кількістю опублікованих бібліотек. */
  async topAuthors(limit = 5) {
    const { Library, User } = this.models;
    const rows = await Library.findAll({
      attributes: ['ownerId', [fn('COUNT', col('id')), 'count']],
      where: { status: LIBRARY_STATUS.PUBLISHED },
      group: ['ownerId'],
      raw: true,
    });
    const top = rows
      .map((row) => ({ ownerId: row.ownerId, count: Number(row.count) }))
      .sort((a, b) => b.count - a.count || a.ownerId - b.ownerId)
      .slice(0, limit);
    const users = await User.findAll({ where: { id: { [Op.in]: top.map((row) => row.ownerId) } } });
    return top.map((row) => {
      const user = users.find((item) => item.id === row.ownerId);
      return {
        id: row.ownerId,
        displayName: user?.displayName ?? '–',
        email: user?.email ?? '',
        libraries: row.count,
      };
    });
  }

  /**
   * Експорт статистики використання у CSV (UTF-8 з BOM для коректного відкриття в Excel).
   * @param {{from?: string, to?: string}} query
   * @returns {Promise<{filename: string, content: string}>}
   */
  async exportCsv(query) {
    const period = resolvePeriod(query);
    const { User, Library, ModerationRequest, AuditLog } = this.models;
    const [registrations, libraries, requests, logins] = await Promise.all([
      this.dailyCounts(User, period),
      this.dailyCounts(Library, period, {}, { paranoid: false }),
      this.dailyCounts(ModerationRequest, period),
      this.dailyCounts(AuditLog, period, { action: 'auth.login' }),
    ]);

    const header = ['Дата', 'Реєстрації', 'Нові бібліотеки', 'Заявки на модерацію', 'Входи в систему'];
    const lines = listDays(period.from, period.to).map((day) =>
      [day, registrations[day] ?? 0, libraries[day] ?? 0, requests[day] ?? 0, logins[day] ?? 0]
        .map(csvCell)
        .join(','),
    );
    return {
      filename: `statistics_${period.from}_${period.to}.csv`,
      content: `\uFEFF${[header.map(csvCell).join(','), ...lines].join('\r\n')}\r\n`,
    };
  }
}
