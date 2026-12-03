const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const JobMatch = sequelize.define('JobMatch', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: { type: DataTypes.UUID, allowNull: false },
  jobOfferId: { type: DataTypes.UUID, allowNull: false },
  score: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
  reasons: { type: DataTypes.JSON, allowNull: true },
  notifiedEmail: { type: DataTypes.BOOLEAN, defaultValue: false },
  notifiedWhatsapp: { type: DataTypes.BOOLEAN, defaultValue: false },
  notifiedInApp: { type: DataTypes.BOOLEAN, defaultValue: false },
  status: { type: DataTypes.STRING, defaultValue: 'new' }, // new | viewed | applied | dismissed
}, {
  timestamps: true,
  tableName: 'HireMeJobMatches',
  indexes: [
    { unique: true, fields: ['userId', 'jobOfferId'] },
  ],
});

module.exports = JobMatch;
