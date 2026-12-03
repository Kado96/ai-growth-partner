const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const JobSource = sequelize.define('JobSource', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: { type: DataTypes.STRING, allowNull: false },
  url: { type: DataTypes.STRING, allowNull: true },
  type: { type: DataTypes.STRING, allowNull: true }, // api | scrape | facebook | manual
  collectMethod: { type: DataTypes.STRING, allowNull: true },
  isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  lastCollectedAt: { type: DataTypes.DATE, allowNull: true },
  healthStatus: { type: DataTypes.STRING, defaultValue: 'unknown' }, // ok | error | unknown
  lastError: { type: DataTypes.TEXT, allowNull: true },
}, {
  timestamps: true,
  tableName: 'HireMeJobSources',
});

module.exports = JobSource;
