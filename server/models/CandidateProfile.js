const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const CandidateProfile = sequelize.define('CandidateProfile', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    unique: true,
  },
  province: { type: DataTypes.STRING, allowNull: true },
  commune: { type: DataTypes.STRING, allowNull: true },
  education: { type: DataTypes.JSON, allowNull: true },
  experience: { type: DataTypes.JSON, allowNull: true },
  skills: { type: DataTypes.JSON, allowNull: true },
  languages: { type: DataTypes.JSON, allowNull: true },
  preferences: { type: DataTypes.JSON, allowNull: true },
  summary: { type: DataTypes.TEXT, allowNull: true },
  candidateStatus: { type: DataTypes.STRING, defaultValue: 'unemployed' }, // 'student' | 'employed' | 'unemployed'
  statusReason: { type: DataTypes.TEXT, allowNull: true },
  freeTargetOfferId: { type: DataTypes.UUID, allowNull: true },
  freeGeneratedCv: { type: DataTypes.TEXT, allowNull: true },
  freeGeneratedCoverLetter: { type: DataTypes.TEXT, allowNull: true },
  freeApplicationMonthKey: { type: DataTypes.STRING, allowNull: true }, // format YYYY-MM
  profileValidated: { type: DataTypes.BOOLEAN, defaultValue: false },
  aiExtractedAt: { type: DataTypes.DATE, allowNull: true },
}, {
  timestamps: true,
  tableName: 'HireMeCandidateProfiles',
});

module.exports = CandidateProfile;
