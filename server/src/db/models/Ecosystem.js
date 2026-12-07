import { DataTypes } from 'sequelize';

/**
 * Мова програмування / екосистема з менеджером пакетів.
 * installTemplate містить шаблон команди встановлення з плейсхолдером {package},
 * наприклад «npm install {package}» або «pip install {package}».
 * @param {import('sequelize').Sequelize} sequelize
 */
export default function defineEcosystem(sequelize) {
  return sequelize.define(
    'Ecosystem',
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      packageManager: { type: DataTypes.STRING(30), allowNull: false },
      installTemplate: { type: DataTypes.STRING(200), allowNull: false },
    },
    { tableName: 'ecosystems', underscored: true },
  );
}
