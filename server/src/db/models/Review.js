import { DataTypes } from 'sequelize';
import { LIMITS } from '@registry/shared';

/**
 * Оцінка (1–5) та необов'язковий текстовий відгук користувача про бібліотеку.
 * Унікальний індекс (library_id, user_id) гарантує, що повторне оцінювання
 * замінює попередню оцінку, а не створює дублікат.
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineReview(sequelize) {
  return sequelize.define(
    'Review',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      rating: {
        type: DataTypes.SMALLINT,
        allowNull: false,
        validate: { min: LIMITS.RATING_MIN, max: LIMITS.RATING_MAX },
      },
      text: { type: DataTypes.TEXT },
    },
    {
      tableName: 'reviews',
      underscored: true,
      indexes: [{ unique: true, fields: ['library_id', 'user_id'] }, { fields: ['user_id'] }],
    },
  );
}
