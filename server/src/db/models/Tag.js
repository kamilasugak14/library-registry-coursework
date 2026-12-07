import { DataTypes } from 'sequelize';
import { LIMITS } from '@registry/shared';

/**
 * Тег із переліку дозволених (керується адміністратором) та
 * проміжна таблиця зв'язку «бібліотека – тег» (багато-до-багатьох).
 * @param {import('sequelize').Sequelize} sequelize
 */
export function defineTag(sequelize) {
  return sequelize.define(
    'Tag',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(LIMITS.TAG_MAX), allowNull: false, unique: true },
    },
    { tableName: 'tags', underscored: true, timestamps: false },
  );
}

/** @param {import('sequelize').Sequelize} sequelize */
export function defineLibraryTag(sequelize) {
  return sequelize.define(
    'LibraryTag',
    {
      libraryId: { type: DataTypes.INTEGER, primaryKey: true },
      tagId: { type: DataTypes.INTEGER, primaryKey: true },
    },
    { tableName: 'library_tags', underscored: true, timestamps: false },
  );
}
