const { Batch, Subject, Chapter, Lecture, Note, Enrollment } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');

const listAllBatches = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const [items, total] = await Promise.all([
    Batch.find().sort({ createdAt: -1 }).skip(skip).limit(limit),
    Batch.countDocuments()
  ]);
  res.json({ success: true, data: items, pagination: buildPaginationMeta(total, page, limit) });
});

const createBatch = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    slug: req.body.slug.toLowerCase().trim(),
    price: req.body.type === 'free' ? 0 : Number(req.body.price || 0)
  };
  const batch = await Batch.create(payload);
  res.status(201).json({ success: true, data: batch });
});

const updateBatch = asyncHandler(async (req, res) => {
  const updates = { ...req.body };
  if (updates.slug) updates.slug = updates.slug.toLowerCase().trim();
  if (updates.type === 'free') updates.price = 0;

  const batch = await Batch.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
  if (!batch) throw new ApiError(404, 'Batch not found');
  res.json({ success: true, data: batch });
});

const deleteBatch = asyncHandler(async (req, res) => {
  const batch = await Batch.findByIdAndDelete(req.params.id);
  if (!batch) throw new ApiError(404, 'Batch not found');

  // Cascade delete child metadata
  const subjects = await Subject.find({ batchId: batch._id }).select('_id');
  const subjectIds = subjects.map((s) => s._id);
  await Promise.all([
    Subject.deleteMany({ batchId: batch._id }),
    Chapter.deleteMany({ subjectId: { $in: subjectIds } }),
    Lecture.deleteMany({ batchId: batch._id }),
    Note.deleteMany({ batchId: batch._id }),
    Enrollment.deleteMany({ batchId: batch._id })
  ]);

  res.json({ success: true, message: 'Batch and associated metadata deleted' });
});

const getBatchEnrolledStudents = asyncHandler(async (req, res) => {
  const enrollments = await Enrollment.find({ batchId: req.params.id })
    .populate('userId', 'name email status profileImage createdAt')
    .sort({ enrolledAt: -1 });
  res.json({ success: true, data: enrollments });
});

module.exports = {
  listAllBatches,
  createBatch,
  updateBatch,
  deleteBatch,
  getBatchEnrolledStudents
};
