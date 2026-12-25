const mongoose = require('mongoose');

const subjectSchema = new mongoose.Schema(
  {
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 2000 },
    instructor: { type: String, default: '' },
    order: { type: Number, default: 0, index: true }
  },
  { versionKey: false }
);

subjectSchema.index({ batchId: 1, slug: 1 }, { unique: true });

module.exports = mongoose.model('Subject', subjectSchema, 'subjects');
