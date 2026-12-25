const mongoose = require('mongoose');

const chapterSchema = new mongoose.Schema(
  {
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    order: { type: Number, default: 0, index: true }
  },
  { versionKey: false }
);

chapterSchema.index({ subjectId: 1, order: 1 });

module.exports = mongoose.model('Chapter', chapterSchema, 'chapters');
