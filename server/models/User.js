const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true,
    validate: { isEmail: true },
  },
  passwordHash: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  firstName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  lastName: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  role: {
    type: DataTypes.STRING,
    defaultValue: 'candidate', // candidate | admin
  },
  planCode: {
    type: DataTypes.STRING,
    defaultValue: 'FREE', // FREE | PREMIUM
  },
  planEndsAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  planGraceEndsAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  matchedOffersUsedMonth: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
  },
  matchedOffersMonthKey: {
    type: DataTypes.STRING,
    allowNull: true, // YYYY-MM Africa/Bujumbura
  },
  emailNotifConsent: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  whatsappNotifConsent: {
    type: DataTypes.BOOLEAN,
    defaultValue: false,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
}, {
  timestamps: true,
  tableName: 'HireMeUsers',
});

module.exports = User;
