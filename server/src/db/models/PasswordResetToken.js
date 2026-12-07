import { DataTypes } from 'sequelize';

/**
 * Одноразовий токен відновлення пароля.
 * У БД зберігається лише SHA-256 хеш токена, тож витік таблиці не дає змоги
 * скористатися посиланнями з листів.
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function definePasswordResetToken(sequelize) {
  return sequelize.define(
    'PasswordResetToken',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      tokenHash: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      usedAt: { type: DataTypes.DATE },
    },
    { tableName: 'password_reset_tokens', underscored: true, updatedAt: false },
  );
}
