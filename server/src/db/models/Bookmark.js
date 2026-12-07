import { DataTypes } from 'sequelize';

/**
 * Закладка: бібліотека у персональному списку «Збережені».
 * Складений первинний ключ (user_id, library_id) виключає дублікати.
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineBookmark(sequelize) {
  return sequelize.define(
    'Bookmark',
    {
      userId: { type: DataTypes.INTEGER, primaryKey: true },
      libraryId: { type: DataTypes.INTEGER, primaryKey: true },
    },
    { tableName: 'bookmarks', underscored: true, updatedAt: false },
  );
}
