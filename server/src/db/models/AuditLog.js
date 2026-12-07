import { DataTypes } from 'sequelize';

/**
 * Запис журналу дій користувачів (аудит) для розслідування інцидентів.
 * Записи лише додаються і ніколи не змінюються.
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineAuditLog(sequelize) {
  return sequelize.define(
    'AuditLog',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      action: { type: DataTypes.STRING(50), allowNull: false },
      entityType: { type: DataTypes.STRING(30) },
      entityId: { type: DataTypes.INTEGER },
      details: { type: DataTypes.JSON },
      ip: { type: DataTypes.STRING(45) },
    },
    {
      tableName: 'audit_logs',
      underscored: true,
      updatedAt: false,
      indexes: [{ fields: ['action'] }, { fields: ['user_id'] }, { fields: ['created_at'] }],
    },
  );
}
