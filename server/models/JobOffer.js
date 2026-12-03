const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const JobOffer = sequelize.define('JobOffer', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  externalId: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  sourceId: {
    type: DataTypes.UUID,
    allowNull: true,
  },
  sourceName: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  organization: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  location: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  country: {
    type: DataTypes.STRING,
    defaultValue: 'Burundi',
  },
  contractType: {
    type: DataTypes.STRING,
    allowNull: true, // CDI, CDD, stage, bourse, formation, consultance...
  },
  category: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  qualifications: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  experienceRequired: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  publishedAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  deadlineAt: {
    type: DataTypes.DATE,
    allowNull: true,
  },
  applyUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
  dedupeHash: {
    type: DataTypes.STRING,
    allowNull: true,
    unique: true,
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
  },
  rawPayload: {
    type: DataTypes.JSON,
    allowNull: true,
  },
}, {
  timestamps: true,
  tableName: 'HireMeJobOffers',
});

module.exports = JobOffer;
