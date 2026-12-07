import { DataTypes } from 'sequelize';
import { NOTIFICATION_TYPE } from '@registry/shared';

/**
 * Сповіщення користувача (результати модерації, нові відгуки, системні повідомлення).
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineNotification(sequelize) {
  return sequelize.define(
    'Notification',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      type: { type: DataTypes.ENUM(...Object.values(NOTIFICATION_TYPE)), allowNull: false },
      title: { type: DataTypes.STRING(150), allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    },
    {
      tableName: 'notifications',
      underscored: true,
      updatedAt: false,
      indexes: [{ fields: ['user_id', 'is_read'] }],
    },
  );
}
