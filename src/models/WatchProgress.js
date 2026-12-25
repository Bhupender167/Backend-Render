const mongoose = require('mongoose');

const watchProgressSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    lectureId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', required: true, index: true },
    position: { type: Number, default: 0, min: 0 }, // seconds
    completed: { type: Boolean, default: false },
    updatedAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

watchProgressSchema.index({ userId: 1, lectureId: 1 }, { unique: true });

module.exports = mongoose.model('WatchProgress', watchProgressSchema, 'watchprogress');
