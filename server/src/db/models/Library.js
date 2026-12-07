import { DataTypes } from 'sequelize';
import { LIBRARY_STATUS, LIMITS } from '@registry/shared';

/**
 * Запис про програмну бібліотеку в реєстрі.
 * Видалення логічне (paranoid): заповнюється deleted_at, що дозволяє адміністратору
 * відновити запис. Поля ratingAvg і reviewsCount денормалізовані для швидкого
 * сортування каталогу та перераховуються під час зміни відгуків.
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineLibrary(sequelize) {
  return sequelize.define(
    'Library',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(LIMITS.LIBRARY_NAME_MAX), allowNull: false },
      packageName: { type: DataTypes.STRING(LIMITS.PACKAGE_NAME_MAX), allowNull: false },
      version: { type: DataTypes.STRING(LIMITS.VERSION_MAX), allowNull: false },
      description: { type: DataTypes.TEXT, allowNull: false },
      repositoryUrl: { type: DataTypes.STRING(LIMITS.URL_MAX), allowNull: false },
      license: { type: DataTypes.STRING(30), allowNull: false },
      status: {
        type: DataTypes.ENUM(...Object.values(LIBRARY_STATUS)),
        allowNull: false,
        defaultValue: LIBRARY_STATUS.PENDING,
      },
      isVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      rejectionReason: { type: DataTypes.TEXT },
      ratingAvg: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
      reviewsCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      publishedAt: { type: DataTypes.DATE },
      // Нормалізований текст для повнотекстового пошуку (назва, пакет, опис у нижньому регістрі)
      searchText: { type: DataTypes.TEXT },
    },
    {
      tableName: 'libraries',
      underscored: true,
      paranoid: true,
      hooks: {
        beforeSave(library) {
          if (library.changed('name') || library.changed('packageName') || library.changed('description')) {
            library.set(
              'searchText',
              [library.name, library.packageName, library.description]
                .filter(Boolean)
                .join(' ')
                .toLowerCase(),
            );
          }
        },
      },
      indexes: [
        { fields: ['status'] },
        { fields: ['ecosystem_id'] },
        { fields: ['owner_id'] },
        { fields: ['license'] },
        { fields: ['rating_avg'] },
        { fields: ['updated_at'] },
        { fields: ['name'] },
      ],
    },
  );
}
