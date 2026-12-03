const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const HireMeNotification = sequelize.define('HireMeNotification', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: { type: DataTypes.UUID, allowNull: false },
  jobOfferId: { type: DataTypes.UUID, allowNull: true },
  matchId: { type: DataTypes.UUID, allowNull: true },
  channel: { type: DataTypes.STRING, allowNull: false }, // email | whatsapp | in_app
  title: { type: DataTypes.STRING, allowNull: false },
  body: { type: DataTypes.TEXT, allowNull: true },
  payload: { type: DataTypes.JSON, allowNull: true },
  read: { type: DataTypes.BOOLEAN, defaultValue: false },
  sentAt: { type: DataTypes.DATE, allowNull: true },
  status: { type: DataTypes.STRING, defaultValue: 'pending' }, // pending | sent | failed
}, {
  timestamps: true,
  tableName: 'HireMeNotifications',
});

module.exports = HireMeNotification;
