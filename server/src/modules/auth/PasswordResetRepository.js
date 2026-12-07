import { Op } from 'sequelize';

/**
 * Доступ до таблиці password_reset_tokens.
 * @module auth/PasswordResetRepository
 */
export class PasswordResetRepository {
  /** @param {{PasswordResetToken: import('sequelize').ModelStatic<any>}} models */
  constructor({ PasswordResetToken }) {
    this.PasswordResetToken = PasswordResetToken;
  }

  create(data) {
    return this.PasswordResetToken.create(data);
  }

  /**
   * Знаходить невикористаний токен, строк дії якого ще не минув.
   * @param {string} tokenHash SHA-256 хеш токена
   */
  findValid(tokenHash) {
    return this.PasswordResetToken.findOne({
      where: { tokenHash, usedAt: null, expiresAt: { [Op.gt]: new Date() } },
    });
  }

  /** Анулює всі попередні невикористані токени користувача. */
  invalidateForUser(userId) {
    return this.PasswordResetToken.update({ usedAt: new Date() }, { where: { userId, usedAt: null } });
  }
}
