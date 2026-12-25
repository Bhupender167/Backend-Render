const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    enrollmentType: { type: String, enum: ['free', 'paid', 'admin_grant'], required: true },
    paymentStatus: { type: String, enum: ['free', 'pending', 'verified', 'revoked'], default: 'free' },
    enrolledAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null }
  },
  { versionKey: false }
);

enrollmentSchema.index({ userId: 1, batchId: 1 }, { unique: true });

module.exports = mongoose.model('Enrollment', enrollmentSchema, 'enrollments');
