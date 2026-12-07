import { DataTypes } from 'sequelize';
import { ROLES, LIMITS } from '@registry/shared';

/**
 * Обліковий запис користувача.
 * Пароль зберігається лише у вигляді bcrypt-хешу; поле tokenVersion використовується
 * для анулювання всіх виданих JWT (вихід із системи, блокування, зміна пароля).
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineUser(sequelize) {
  return sequelize.define(
    'User',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      email: {
        type: DataTypes.STRING(LIMITS.EMAIL_MAX),
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
      },
      displayName: { type: DataTypes.STRING(LIMITS.DISPLAY_NAME_MAX), allowNull: false },
      passwordHash: { type: DataTypes.STRING(100), allowNull: false },
      role: {
        type: DataTypes.ENUM(...Object.values(ROLES)),
        allowNull: false,
        defaultValue: ROLES.USER,
      },
      isBlocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      blockedReason: { type: DataTypes.TEXT },
      tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      notifyReviews: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      lastLoginAt: { type: DataTypes.DATE },
    },
    {
      tableName: 'users',
      underscored: true,
      // Хеш пароля не потрапляє у вибірки, якщо його не запитано явно (scope 'withPassword')
      defaultScope: { attributes: { exclude: ['passwordHash'] } },
      scopes: { withPassword: { attributes: { include: ['passwordHash'] } } },
      indexes: [{ fields: ['role'] }, { fields: ['is_blocked'] }],
    },
  );
}
