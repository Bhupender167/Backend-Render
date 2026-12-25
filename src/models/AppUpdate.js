const mongoose = require('mongoose');

const appUpdateSchema = new mongoose.Schema(
  {
    appType: {
      type: String,
      enum: ['student', 'admin'],
      required: true,
      unique: true,
      default: 'student'
    },
    latestVersionCode: { type: Number, required: true, min: 1, default: 1 },
    latestVersionName: { type: String, required: true, trim: true, default: '1.0.0' },
    minRequiredVersionCode: { type: Number, required: true, min: 1, default: 1 },
    forceUpdate: { type: Boolean, default: true },
    title: { type: String, trim: true, default: 'Update Available' },
    releaseNotes: {
      type: String,
      trim: true,
      default: 'A new version of ApexPath is available. Please update the app to continue.'
    },
    downloadUrl: { type: String, trim: true, default: '' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null }
  },
  { timestamps: true }
);

module.exports = mongoose.model('AppUpdate', appUpdateSchema);
