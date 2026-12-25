const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, default: '', maxlength: 4000 },
    thumbnail: { type: String, default: '' },
    banner: { type: String, default: '' },
    category: { type: String, default: 'General', index: true },
    instructor: { type: String, required: true, trim: true },
    type: { type: String, enum: ['free', 'paid'], default: 'free', index: true },
    price: { type: Number, default: 0, min: 0 },
    validity: { type: String, default: '365 days' },
    duration: { type: String, default: '' },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    published: { type: Boolean, default: false, index: true },
    archived: { type: Boolean, default: false, index: true },
    popularScore: { type: Number, default: 0 },
    abyssFolderId: { type: String, default: '', index: true },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

batchSchema.index({ name: 'text', description: 'text', instructor: 'text', category: 'text' });

module.exports = mongoose.model('Batch', batchSchema, 'batches');
