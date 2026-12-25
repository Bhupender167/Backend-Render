const {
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
const { hasValidEnrollment, computeExpiryDate } = require('../services/enrollmentService');
const { createPaymentOrder, verifyGatewayPayment } = require('../services/paymentService');
const { resolvePlaybackDescriptor } = require('../providers/videoProviderAdapter');
const { normalizeExternalPdfUrl } = require('../providers/pdfHostAdapter');

async function attachBatchStats(batches, userId) {
  const batchIds = batches.map((b) => b._id);
  const [subjectCounts, lectureCounts, noteCounts, enrollments] = await Promise.all([
    Subject.aggregate([
      { $match: { batchId: { $in: batchIds } } },
      { $group: { _id: '$batchId', count: { $sum: 1 } } }
    ]),
    Lecture.aggregate([
      { $match: { batchId: { $in: batchIds }, published: true } },
      { $group: { _id: '$batchId', count: { $sum: 1 } } }
    ]),
    Note.aggregate([
      { $match: { batchId: { $in: batchIds }, published: true } },
      { $group: { _id: '$batchId', count: { $sum: 1 } } }
    ]),
    userId
      ? Enrollment.find({
          userId,
          batchId: { $in: batchIds },
          paymentStatus: { $in: ['free', 'verified'] }
        })
      : Promise.resolve([])
  ]);

  const subjMap = new Map(subjectCounts.map((s) => [s._id.toString(), s.count]));
  const lecMap = new Map(lectureCounts.map((l) => [l._id.toString(), l.count]));
  const noteMap = new Map(noteCounts.map((n) => [n._id.toString(), n.count]));
  const enrolledSet = new Set(
    enrollments
      .filter((e) => !e.expiresAt || e.expiresAt > new Date())
      .map((e) => e.batchId.toString())
  );

  return batches.map((b) => {
    const obj = b.toObject ? b.toObject() : b;
    const idStr = obj._id.toString();
    return {
      ...obj,
      subjectCount: subjMap.get(idStr) || 0,
      lectureCount: lecMap.get(idStr) || 0,
      noteCount: noteMap.get(idStr) || 0,
      isEnrolled: enrolledSet.has(idStr)
    };
  });
}

const listBatches = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query);
  const { type, category, search, upcoming, sort } = req.query;

  const filter = { published: true, archived: false };
  if (type === 'free' || type === 'paid') filter.type = type;
  if (category) filter.category = category;
  if (upcoming === 'true') filter.startDate = { $gt: new Date() };
  if (search && search.trim()) {
    const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { description: rx }, { instructor: rx }, { category: rx }];
  }

  let sortObj = { createdAt: -1 };
  if (sort === 'popular') sortObj = { popularScore: -1, createdAt: -1 };

  const [items, total] = await Promise.all([
    Batch.find(filter).sort(sortObj).skip(skip).limit(limit),
    Batch.countDocuments(filter)
  ]);

  const enriched = await attachBatchStats(items, req.user?._id);
  res.json({
    success: true,
    data: enriched,
    pagination: buildPaginationMeta(total, page, limit)
  });
});

const getBatchBySlug = asyncHandler(async (req, res) => {
  const batch = await Batch.findOne({ slug: req.params.slug.toLowerCase(), published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  const [enriched] = await attachBatchStats([batch], req.user?._id);
  const subjects = await Subject.find({ batchId: batch._id }).sort({ order: 1, name: 1 });

  res.json({
    success: true,
    data: {
      ...enriched,
      subjects
    }
  });
});

const getBatchSubjects = asyncHandler(async (req, res) => {
  const batch = await Batch.findOne({ _id: req.params.id, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  const subjects = await Subject.find({ batchId: batch._id }).sort({ order: 1, name: 1 });
  res.json({ success: true, data: subjects });
});

const getSubjectChapters = asyncHandler(async (req, res) => {
  const subject = await Subject.findById(req.params.id);
  if (!subject) throw new ApiError(404, 'Subject not found');

  const batch = await Batch.findOne({ _id: subject.batchId, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  const chapters = await Chapter.find({ subjectId: subject._id }).sort({ order: 1, title: 1 });
  res.json({ success: true, data: chapters });
});

const getChapterLectures = asyncHandler(async (req, res) => {
  const chapter = await Chapter.findById(req.params.id);
  if (!chapter) throw new ApiError(404, 'Chapter not found');

  const subject = await Subject.findById(chapter.subjectId);
  if (!subject) throw new ApiError(404, 'Subject not found');

  const batch = await Batch.findOne({ _id: subject.batchId, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  // Verify enrollment on backend before returning protected playback URLs
  const { enrolled } = await hasValidEnrollment(req.user._id, batch._id);

  const lectures = await Lecture.find({ chapterId: chapter._id, published: true }).sort({ order: 1, createdAt: 1 });
  const lectureIds = lectures.map((l) => l._id);
  const progresses = await WatchProgress.find({ userId: req.user._id, lectureId: { $in: lectureIds } });
  const progressMap = new Map(progresses.map((p) => [p.lectureId.toString(), p]));

  const data = lectures.map((lec) => {
    const obj = lec.toObject();
    const prog = progressMap.get(obj._id.toString());
    const unlocked = enrolled || obj.isFreePreview;

    if (!unlocked) {
      // Strip playback metadata for unenrolled students
      return {
        _id: obj._id,
        batchId: obj.batchId,
        subjectId: obj.subjectId,
        chapterId: obj.chapterId,
        title: obj.title,
        description: obj.description,
        thumbnail: obj.thumbnail,
        duration: obj.duration,
        order: obj.order,
        published: obj.published,
        locked: true,
        playback: null,
        progress: { position: 0, completed: false }
      };
    }

    return {
      ...obj,
      locked: false,
      playback: resolvePlaybackDescriptor(obj),
      ...(obj.pdfUrl ? { pdfViewUrl: normalizeExternalPdfUrl(obj.pdfUrl).viewUrl, pdfDownloadUrl: normalizeExternalPdfUrl(obj.pdfUrl).downloadUrl } : {}),
      progress: prog
        ? { position: prog.position, completed: prog.completed, updatedAt: prog.updatedAt }
        : { position: 0, completed: false }
    };
  });

  if (!enrolled && batch.type === 'paid' && data.every((l) => l.locked)) {
    throw new ApiError(403, 'Valid paid batch enrollment is required to access these lectures');
  }

  res.json({ success: true, enrolled, data });
});

const getBatchNotes = asyncHandler(async (req, res) => {
  const batch = await Batch.findOne({ _id: req.params.id, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  const { enrolled } = await hasValidEnrollment(req.user._id, batch._id);
  if (!enrolled) {
    throw new ApiError(403, 'Enroll in this batch to access PDF notes');
  }

  const filter = { batchId: batch._id, published: true };
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.chapterId) filter.chapterId = req.query.chapterId;

  const notes = await Note.find(filter)
    .populate('subjectId', 'name')
    .populate('chapterId', 'title')
    .sort({ createdAt: -1 });

  const data = notes.map((n) => {
    const obj = n.toObject();
    const pdfLinks = normalizeExternalPdfUrl(obj.pdfUrl);
    return {
      ...obj,
      directDownloadUrl: pdfLinks.downloadUrl,
      directViewUrl: pdfLinks.viewUrl,
      hostType: pdfLinks.hostType
    };
  });

  res.json({ success: true, data });
});

const getMyBatches = asyncHandler(async (req, res) => {
  const enrollments = await Enrollment.find({
    userId: req.user._id,
    paymentStatus: { $in: ['free', 'verified'] }
  }).sort({ enrolledAt: -1 });

  const activeEnrollments = enrollments.filter((e) => !e.expiresAt || e.expiresAt > new Date());
  const batchIds = activeEnrollments.map((e) => e.batchId);
  const batches = await Batch.find({ _id: { $in: batchIds }, published: true, archived: false });
  const enriched = await attachBatchStats(batches, req.user._id);

  const enrollMap = new Map(activeEnrollments.map((e) => [e.batchId.toString(), e]));
  const data = enriched.map((b) => ({
    ...b,
    enrollment: enrollMap.get(b._id.toString())
  }));

  res.json({ success: true, data });
});

const enrollInBatch = asyncHandler(async (req, res) => {
  const { batchId } = req.body;
  const batch = await Batch.findOne({ _id: batchId, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');

  if (batch.type === 'paid') {
    throw new ApiError(
      402,
      'Paid batch enrollment requires verified payment via /api/payments/orders or authorized administrator grant.'
    );
  }

  const enrollment = await Enrollment.findOneAndUpdate(
    { userId: req.user._id, batchId: batch._id },
    {
      enrollmentType: 'free',
      paymentStatus: 'free',
      enrolledAt: new Date(),
      expiresAt: computeExpiryDate(batch.validity)
    },
    { upsert: true, new: true }
  );

  res.status(201).json({ success: true, data: enrollment });
});

const createPaymentOrderHandler = asyncHandler(async (req, res) => {
  const result = await createPaymentOrder(req.user._id, req.body.batchId);
  res.status(201).json({ success: true, ...result });
});

const verifyPaymentHandler = asyncHandler(async (req, res) => {
  const { providerOrderId, providerPaymentId, signature } = req.body;
  const result = await verifyGatewayPayment({ providerOrderId, providerPaymentId, signature });
  res.json({ success: true, ...result });
});

const getProgress = asyncHandler(async (req, res) => {
  const filter = { userId: req.user._id };
  if (req.query.lectureId) filter.lectureId = req.query.lectureId;

  const items = await WatchProgress.find(filter)
    .populate({
      path: 'lectureId',
      select: 'title duration thumbnail batchId subjectId chapterId provider videoUrl videoSlug embedUrl published'
    })
    .sort({ updatedAt: -1 })
    .limit(50);

  const data = items
    .filter((p) => p.lectureId && p.lectureId.published)
    .map((p) => {
      const obj = p.toObject();
      return {
        ...obj,
        playback: resolvePlaybackDescriptor(obj.lectureId)
      };
    });

  res.json({ success: true, data });
});

const saveProgress = asyncHandler(async (req, res) => {
  const { lectureId, position, completed } = req.body;
  const lecture = await Lecture.findOne({ _id: lectureId, published: true });
  if (!lecture) throw new ApiError(404, 'Lecture not found');

  const { enrolled } = await hasValidEnrollment(req.user._id, lecture.batchId);
  if (!enrolled && !lecture.isFreePreview) {
    throw new ApiError(403, 'Enrollment required to record lecture progress');
  }

  const progress = await WatchProgress.findOneAndUpdate(
    { userId: req.user._id, lectureId: lecture._id },
    {
      position: Math.max(0, Number(position) || 0),
      completed: Boolean(completed),
      updatedAt: new Date()
    },
    { upsert: true, new: true }
  );

  res.json({ success: true, data: progress });
});

const listAnnouncements = asyncHandler(async (req, res) => {
  const filter = { published: true };
  if (req.query.batchId) {
    filter.$or = [{ batchId: null }, { batchId: req.query.batchId }];
  } else if (req.user) {
    const myEnrollments = await Enrollment.find({
      userId: req.user._id,
      paymentStatus: { $in: ['free', 'verified'] }
    }).select('batchId');
    const batchIds = myEnrollments.map((e) => e.batchId);
    filter.$or = [{ batchId: null }, { batchId: { $in: batchIds } }];
  } else {
    filter.batchId = null;
  }

  const items = await Announcement.find(filter).sort({ createdAt: -1 }).limit(30).lean();
  res.set('Cache-Control', 'public, max-age=20');
  res.json({ success: true, data: items });
});

const submitFeedback = asyncHandler(async (req, res) => {
  const feedback = await Feedback.create({
    userId: req.user._id,
    rating: Number(req.body.rating || 5),
    category: req.body.category || 'General',
    message: req.body.message
  });
  res.status(201).json({ success: true, data: feedback });
});

const listMyFeedback = asyncHandler(async (req, res) => {
  const items = await Feedback.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(20).lean();
  res.json({ success: true, data: items });
});

const getAppUpdate = asyncHandler(async (req, res) => {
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

module.exports = {
  listBatches,
  getBatchBySlug,
  getBatchSubjects,
  getSubjectChapters,
  getChapterLectures,
  getBatchNotes,
  getMyBatches,
  enrollInBatch,
  createPaymentOrderHandler,
  verifyPaymentHandler,
  getProgress,
  saveProgress,
  listAnnouncements,
  getAppUpdate,
  submitFeedback,
  listMyFeedback
};
