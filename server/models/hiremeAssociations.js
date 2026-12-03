const User = require('./User');
const CandidateProfile = require('./CandidateProfile');
const CvDocument = require('./CvDocument');
const JobOffer = require('./JobOffer');
const JobSource = require('./JobSource');
const JobMatch = require('./JobMatch');
const HireMeNotification = require('./HireMeNotification');
const ApplicationTracking = require('./ApplicationTracking');

User.hasOne(CandidateProfile, { foreignKey: 'userId', as: 'profile' });
CandidateProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(CvDocument, { foreignKey: 'userId', as: 'cvs' });
CvDocument.belongsTo(User, { foreignKey: 'userId', as: 'user' });

JobSource.hasMany(JobOffer, { foreignKey: 'sourceId', as: 'offers' });
JobOffer.belongsTo(JobSource, { foreignKey: 'sourceId', as: 'source' });

User.hasMany(JobMatch, { foreignKey: 'userId', as: 'matches' });
JobMatch.belongsTo(User, { foreignKey: 'userId', as: 'user' });
JobOffer.hasMany(JobMatch, { foreignKey: 'jobOfferId', as: 'matches' });
JobMatch.belongsTo(JobOffer, { foreignKey: 'jobOfferId', as: 'offer' });

User.hasMany(HireMeNotification, { foreignKey: 'userId', as: 'notifications' });
HireMeNotification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ApplicationTracking, { foreignKey: 'userId', as: 'applications' });
ApplicationTracking.belongsTo(User, { foreignKey: 'userId', as: 'user' });
JobOffer.hasMany(ApplicationTracking, { foreignKey: 'jobOfferId', as: 'applications' });
ApplicationTracking.belongsTo(JobOffer, { foreignKey: 'jobOfferId', as: 'offer' });

module.exports = {
  User,
  CandidateProfile,
  CvDocument,
  JobOffer,
  JobSource,
  JobMatch,
  HireMeNotification,
  ApplicationTracking,
};
