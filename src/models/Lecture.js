const mongoose = require('mongoose');

const lectureSchema = new mongoose.Schema(
  {
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 4000 },
    provider: {
      type: String,
      enum: ['abyss', 'direct_hls', 'direct_mp4', 'custom_embed'],
      default: 'abyss'
    },
    videoUrl: { type: String, default: '' },
    videoSlug: { type: String, default: '', trim: true },
    folderSlug: { type: String, default: '', trim: true },
    folderName: { type: String, default: '', trim: true },
    embedUrl: { type: String, default: '' },
    pdfUrl: { type: String, default: '', trim: true },
    pdfTitle: { type: String, default: '', trim: true },
    thumbnail: { type: String, default: '' },
    duration: { type: Number, default: 0, min: 0 }, // seconds
    order: { type: Number, default: 0, index: true },
    isFreePreview: { type: Boolean, default: false },
    published: { type: Boolean, default: false, index: true }
  },
  { versionKey: false, timestamps: true }
);

lectureSchema.index({ chapterId: 1, order: 1 });

module.exports = mongoose.model('Lecture', lectureSchema, 'lectures');
