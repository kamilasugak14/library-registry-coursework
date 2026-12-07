import { DataTypes } from 'sequelize';
import { MODERATION_STATUS, MODERATION_TYPE } from '@registry/shared';

/**
 * Заявка на модерацію: додавання нової бібліотеки (create) або зміна існуючої (update).
 * Для заявок update у полі changes зберігаються лише змінені поля, а в appliedFields –
 * поля, які адміністратор фактично схвалив (підтримка часткового схвалення).
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineModerationRequest(sequelize) {
  return sequelize.define(
    'ModerationRequest',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      type: { type: DataTypes.ENUM(...Object.values(MODERATION_TYPE)), allowNull: false },
      status: {
        type: DataTypes.ENUM(...Object.values(MODERATION_STATUS)),
        allowNull: false,
        defaultValue: MODERATION_STATUS.PENDING,
      },
      changes: { type: DataTypes.JSON },
      appliedFields: { type: DataTypes.JSON },
      reason: { type: DataTypes.TEXT },
      reviewedAt: { type: DataTypes.DATE },
    },
    {
      tableName: 'moderation_requests',
      underscored: true,
      indexes: [{ fields: ['status'] }, { fields: ['author_id'] }, { fields: ['created_at'] }],
    },
  );
}
