const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    chapterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Chapter', default: null, index: true },
    lectureId: { type: mongoose.Schema.Types.ObjectId, ref: 'Lecture', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: '', maxlength: 2000 },
    pdfUrl: { type: String, required: true, trim: true },
    thumbnail: { type: String, default: '' },
    published: { type: Boolean, default: false, index: true }
  },
  { versionKey: false, timestamps: true }
);

module.exports = mongoose.model('Note', noteSchema, 'notes');
