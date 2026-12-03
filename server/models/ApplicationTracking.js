const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ApplicationTracking = sequelize.define('ApplicationTracking', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: { type: DataTypes.UUID, allowNull: false },
  jobOfferId: { type: DataTypes.UUID, allowNull: false },
  status: {
    type: DataTypes.STRING,
    defaultValue: 'interested', // interested | applied | interview | offer | rejected
  },
  notes: { type: DataTypes.TEXT, allowNull: true },
  appliedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  timestamps: true,
  tableName: 'HireMeApplicationTracking',
  indexes: [
    { unique: true, fields: ['userId', 'jobOfferId'] },
  ],
});

module.exports = ApplicationTracking;
