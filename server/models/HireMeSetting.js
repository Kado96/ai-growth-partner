const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const HireMeSetting = sequelize.define('HireMeSetting', {
  key: {
    type: DataTypes.STRING,
    primaryKey: true,
    allowNull: false,
  },
  value: {
    type: DataTypes.STRING,
    allowNull: false,
  },
}, {
  timestamps: true,
  tableName: 'HireMeSettings',
});

module.exports = HireMeSetting;
