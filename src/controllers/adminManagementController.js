const {
  User,
  Batch,
  Subject,
  Chapter,
  Lecture,
  Note,
  Enrollment,
  WatchProgress,
  Announcement,
  AppUpdate,
  Feedback
} = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { computeExpiryDate } = require('../services/enrollmentService');

const getDashboard = asyncHandler(async (req, res) => {
  const [
    totalStudents,
    totalBatches,
    freeBatches,
    paidBatches,
    totalSubjects,
    totalChapters,
    totalLectures,
    totalNotes,
    activeEnrollments
  ] = await Promise.all([
    User.countDocuments(),
    Batch.countDocuments(),
    Batch.countDocuments({ type: 'free' }),
    Batch.countDocuments({ type: 'paid' }),
    Subject.countDocuments(),
    Chapter.countDocuments(),
    Lecture.countDocuments(),
    Note.countDocuments(),
    Enrollment.countDocuments({ paymentStatus: { $in: ['free', 'verified'] } })
  ]);

  res.json({
    success: true,
    data: {
      totalStudents,
      totalBatches,
      freeBatches,
      paidBatches,
      totalSubjects,
      totalChapters,
      totalLectures,
      totalNotes,
      activeEnrollments
    }
  });
});

const listStudents = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const filter = {};
  if (req.query.search && req.query.search.trim()) {
    const rx = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { email: rx }];
  }
  if (req.query.status === 'active' || req.query.status === 'blocked') {
    filter.status = req.query.status;
  }

  const [students, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter)
  ]);

  const userIds = students.map((s) => s._id);
  const [enrollments, completedCounts] = await Promise.all([
    Enrollment.find({ userId: { $in: userIds } }).populate('batchId', 'name slug type'),
    WatchProgress.aggregate([
      { $match: { userId: { $in: userIds }, completed: true } },
      { $group: { _id: '$userId', count: { $sum: 1 } } }
    ])
  ]);

  const enrollMap = new Map();
  for (const e of enrollments) {
    const key = e.userId.toString();
    if (!enrollMap.has(key)) enrollMap.set(key, []);
    enrollMap.get(key).push(e);
  }
  const compMap = new Map(completedCounts.map((c) => [c._id.toString(), c.count]));

  res.json({
    success: true,
    data: students.map((s) => ({
      ...s.toSafeJSON(),
      enrollments: enrollMap.get(s._id.toString()) || [],
      completedLectures: compMap.get(s._id.toString()) || 0
    })),
    pagination: buildPaginationMeta(total, page, limit)
  });
});

const updateStudentStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  const user = await User.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!user) throw new ApiError(404, 'Student not found');
  res.json({ success: true, data: user.toSafeJSON() });
});

const manageEnrollment = asyncHandler(async (req, res) => {
  const { userId, batchId, action = 'grant', enrollmentType = 'admin_grant', expiresAt } = req.body;
  const [user, batch] = await Promise.all([User.findById(userId), Batch.findById(batchId)]);
  if (!user || !batch) throw new ApiError(404, 'Student or batch not found');

  if (action === 'revoke') {
    const enrollment = await Enrollment.findOneAndUpdate(
      { userId, batchId },
      { paymentStatus: 'revoked' },
      { new: true }
    );
    if (!enrollment) throw new ApiError(404, 'Enrollment not found');
    return res.json({ success: true, data: enrollment });
  }

  const enrollment = await Enrollment.findOneAndUpdate(
    { userId, batchId },
    {
      enrollmentType,
      paymentStatus: batch.type === 'free' ? 'free' : 'verified',
      enrolledAt: new Date(),
      expiresAt: expiresAt ? new Date(expiresAt) : computeExpiryDate(batch.validity)
    },
    { upsert: true, new: true }
  );

  res.status(201).json({ success: true, data: enrollment });
});

// ANNOUNCEMENTS
const listAdminAnnouncements = asyncHandler(async (req, res) => {
  const items = await Announcement.find().populate('batchId', 'name slug').sort({ createdAt: -1 });
  res.json({ success: true, data: items });
});

const createAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.create({
    batchId: req.body.batchId || null,
    title: req.body.title,
    message: req.body.message,
    published: req.body.published !== undefined ? req.body.published : true
  });
  res.status(201).json({ success: true, data: announcement });
});

const updateAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true
  });
  if (!announcement) throw new ApiError(404, 'Announcement not found');
  res.json({ success: true, data: announcement });
});

const deleteAnnouncement = asyncHandler(async (req, res) => {
  const announcement = await Announcement.findByIdAndDelete(req.params.id);
  if (!announcement) throw new ApiError(404, 'Announcement not found');
  res.json({ success: true, message: 'Announcement deleted' });
});

const getAdminAppUpdate = asyncHandler(async (req, res) => {
  const appType = req.query.app === 'admin' ? 'admin' : 'student';
  const doc = await AppUpdate.findOne({ appType }).lean();
  res.json({
    success: true,
    data: doc || {
      appType,
      latestVersionCode: 1,
      latestVersionName: '1.0.0',
      minRequiredVersionCode: 1,
      forceUpdate: true,
      title: 'Update Available',
      releaseNotes: 'A new version of ApexPath is available. Please update the app to continue.',
      downloadUrl: ''
    }
  });
});

const upsertAdminAppUpdate = asyncHandler(async (req, res) => {
  const appType = req.body.appType === 'admin' ? 'admin' : 'student';
  const latestVersionCode = Number(req.body.latestVersionCode);
  const minRequiredVersionCode = req.body.forceUpdate
    ? latestVersionCode
    : Number(req.body.minRequiredVersionCode || 1);

  const updated = await AppUpdate.findOneAndUpdate(
    { appType },
    {
      $set: {
        appType,
        latestVersionCode,
        latestVersionName: req.body.latestVersionName,
        minRequiredVersionCode,
        forceUpdate: Boolean(req.body.forceUpdate),
        title: req.body.title || 'Update Available',
        releaseNotes: req.body.releaseNotes || 'A new version is available. Please update to continue.',
        downloadUrl: req.body.downloadUrl || '',
        updatedBy: req.admin ? req.admin._id : null
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  res.json({ success: true, data: updated });
});

const listAdminFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.find()
    .populate('userId', 'name email profileImage')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ success: true, data: items });
});

const deleteAdminFeedback = asyncHandler(async (req, res) => {
  const item = await Feedback.findByIdAndDelete(req.params.id);
  if (!item) throw new ApiError(404, 'Feedback not found');
  res.json({ success: true, message: 'Feedback deleted' });
});

module.exports = {
  getDashboard,
  listStudents,
  updateStudentStatus,
  manageEnrollment,
  listAdminAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  getAdminAppUpdate,
  upsertAdminAppUpdate,
  listAdminFeedback,
  deleteAdminFeedback
};
