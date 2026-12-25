const { Batch, Subject, Chapter, Lecture, Note } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { resolvePlaybackDescriptor } = require('../providers/videoProviderAdapter');
const { normalizeExternalPdfUrl } = require('../providers/pdfHostAdapter');
const abyssApi = require('../providers/abyssApiClient');

// SUBJECTS
const listSubjects = asyncHandler(async (req, res) => {
  const filter = req.query.batchId ? { batchId: req.query.batchId } : {};
  const subjects = await Subject.find(filter).sort({ order: 1, name: 1 });
  res.json({ success: true, data: subjects });
});

const createSubject = asyncHandler(async (req, res) => {
  const batch = await Batch.findById(req.body.batchId);
  if (!batch) throw new ApiError(404, 'Parent batch not found');
  const subject = await Subject.create({ ...req.body, slug: req.body.slug.toLowerCase().trim() });
  res.status(201).json({ success: true, data: subject });
});

const updateSubject = asyncHandler(async (req, res) => {
  const subject = await Subject.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!subject) throw new ApiError(404, 'Subject not found');
  res.json({ success: true, data: subject });
});

const deleteSubject = asyncHandler(async (req, res) => {
  const subject = await Subject.findByIdAndDelete(req.params.id);
  if (!subject) throw new ApiError(404, 'Subject not found');
  await Promise.all([
    Chapter.deleteMany({ subjectId: subject._id }),
    Lecture.deleteMany({ subjectId: subject._id }),
    Note.deleteMany({ subjectId: subject._id })
  ]);
  res.json({ success: true, message: 'Subject deleted' });
});

// CHAPTERS
const listChapters = asyncHandler(async (req, res) => {
  const filter = req.query.subjectId ? { subjectId: req.query.subjectId } : {};
  const chapters = await Chapter.find(filter).sort({ order: 1, title: 1 });
  res.json({ success: true, data: chapters });
});

const createChapter = asyncHandler(async (req, res) => {
  const subject = await Subject.findById(req.body.subjectId);
  if (!subject) throw new ApiError(404, 'Parent subject not found');
  const chapter = await Chapter.create(req.body);
  res.status(201).json({ success: true, data: chapter });
});

const updateChapter = asyncHandler(async (req, res) => {
  const chapter = await Chapter.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!chapter) throw new ApiError(404, 'Chapter not found');
  if (req.body.subjectId) {
    await Lecture.updateMany({ chapterId: chapter._id }, { subjectId: req.body.subjectId });
  }
  res.json({ success: true, data: chapter });
});

const deleteChapter = asyncHandler(async (req, res) => {
  const chapter = await Chapter.findByIdAndDelete(req.params.id);
  if (!chapter) throw new ApiError(404, 'Chapter not found');
  await Promise.all([
    Lecture.deleteMany({ chapterId: chapter._id }),
    Note.deleteMany({ chapterId: chapter._id })
  ]);
  res.json({ success: true, message: 'Chapter deleted' });
});

// LECTURES (Method 1: Individual + Method 2: Folder Metadata / Bulk JSON Import)
const listLectures = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.batchId) filter.batchId = req.query.batchId;
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.chapterId) filter.chapterId = req.query.chapterId;

  const lectures = await Lecture.find(filter).sort({ order: 1, createdAt: 1 });
  res.json({
    success: true,
    data: lectures.map((l) => ({ ...l.toObject(), playback: resolvePlaybackDescriptor(l) }))
  });
});

const createLecture = asyncHandler(async (req, res) => {
  const [batch, subject, chapter] = await Promise.all([
    Batch.findById(req.body.batchId),
    Subject.findById(req.body.subjectId),
    Chapter.findById(req.body.chapterId)
  ]);
  if (!batch || !subject || !chapter) {
    throw new ApiError(404, 'Batch, subject, or chapter not found');
  }

  const lecture = await Lecture.create(req.body);
  res.status(201).json({
    success: true,
    data: { ...lecture.toObject(), playback: resolvePlaybackDescriptor(lecture) }
  });
});

const bulkImportLectures = asyncHandler(async (req, res) => {
  const { batchId, subjectId, chapterId, folderName, folderSlug, lectures } = req.body;
  const [batch, subject, chapter] = await Promise.all([
    Batch.findById(batchId),
    Subject.findById(subjectId),
    Chapter.findById(chapterId)
  ]);
  if (!batch || !subject || !chapter) {
    throw new ApiError(404, 'Batch, subject, or chapter not found');
  }

  const docs = lectures.map((item, idx) => ({
    batchId,
    subjectId,
    chapterId,
    title: item.title,
    description: item.description || '',
    provider: item.provider || 'abyss',
    videoUrl: item.videoUrl || '',
    videoSlug: item.videoSlug || '',
    folderSlug: item.folderSlug || folderSlug || '',
    folderName: item.folderName || folderName || '',
    embedUrl: item.embedUrl || '',
    thumbnail: item.thumbnail || '',
    duration: Number(item.duration || 0),
    order: item.order !== undefined ? Number(item.order) : idx + 1,
    published: item.published !== undefined ? Boolean(item.published) : true
  }));

  const inserted = await Lecture.insertMany(docs);
  res.status(201).json({
    success: true,
    count: inserted.length,
    folderListingSupportedByProvider: false,
    note: 'Abyss.to does not expose a documented public folder-listing API; lectures were imported from provided metadata.',
    data: inserted.map((l) => ({ ...l.toObject(), playback: resolvePlaybackDescriptor(l) }))
  });
});

const updateLecture = asyncHandler(async (req, res) => {
  const lecture = await Lecture.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!lecture) throw new ApiError(404, 'Lecture not found');
  res.json({
    success: true,
    data: { ...lecture.toObject(), playback: resolvePlaybackDescriptor(lecture) }
  });
});

const deleteLecture = asyncHandler(async (req, res) => {
  const lecture = await Lecture.findByIdAndDelete(req.params.id);
  if (!lecture) throw new ApiError(404, 'Lecture not found');
  res.json({ success: true, message: 'Lecture deleted' });
});

// NOTES (PDFs)
const listNotes = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.batchId) filter.batchId = req.query.batchId;
  if (req.query.subjectId) filter.subjectId = req.query.subjectId;
  if (req.query.chapterId) filter.chapterId = req.query.chapterId;

  const notes = await Note.find(filter).sort({ createdAt: -1 });
  res.json({
    success: true,
    data: notes.map((n) => ({ ...n.toObject(), ...normalizeExternalPdfUrl(n.pdfUrl) }))
  });
});

const createNote = asyncHandler(async (req, res) => {
  const [batch, subject] = await Promise.all([
    Batch.findById(req.body.batchId),
    Subject.findById(req.body.subjectId)
  ]);
  if (!batch || !subject) throw new ApiError(404, 'Batch or subject not found');

  const note = await Note.create(req.body);
  res.status(201).json({
    success: true,
    data: { ...note.toObject(), ...normalizeExternalPdfUrl(note.pdfUrl) }
  });
});

const updateNote = asyncHandler(async (req, res) => {
  const note = await Note.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
  if (!note) throw new ApiError(404, 'PDF note not found');
  res.json({
    success: true,
    data: { ...note.toObject(), ...normalizeExternalPdfUrl(note.pdfUrl) }
  });
});

const deleteNote = asyncHandler(async (req, res) => {
  const note = await Note.findByIdAndDelete(req.params.id);
  if (!note) throw new ApiError(404, 'PDF note not found');
  res.json({ success: true, message: 'PDF note deleted' });
});


// ABYSS.TO LIVE METADATA INTEGRATION (Admin only; zero video proxying)
const getAbyssAbout = asyncHandler(async (req, res) => {
  const data = await abyssApi.getAbout();
  res.json({ success: true, data });
});

const listAbyssResources = asyncHandler(async (req, res) => {
  const { folderId, q, type, pageToken, orderBy } = req.query;
  const data = await abyssApi.listResources({ folderId, q, type, pageToken, orderBy });
  res.json({ success: true, data });
});

const getAbyssFile = asyncHandler(async (req, res) => {
  const [file, subtitles] = await Promise.all([
    abyssApi.getFileInfo(req.params.id),
    abyssApi.listSubtitles(req.params.id).catch(() => ({ items: [] }))
  ]);
  res.json({
    success: true,
    data: {
      ...file,
      embedUrl: abyssApi.buildEmbedUrl('', file.id),
      subtitles: subtitles.items || []
    }
  });
});

const importAbyssFolder = asyncHandler(async (req, res) => {
  const { batchId, subjectId, chapterId, folderId, onlyReady = true, published = true } = req.body;
  const [batch, subject, chapter] = await Promise.all([
    Batch.findById(batchId),
    Subject.findById(subjectId),
    Chapter.findById(chapterId)
  ]);
  if (!batch || !subject || !chapter) {
    throw new ApiError(404, 'Batch, subject, or chapter not found');
  }

  const folderResult = await abyssApi.listAllFolderVideos(folderId);
  const filtered = onlyReady
    ? folderResult.files.filter((f) => f.status === 'ready')
    : folderResult.files;

  if (filtered.length === 0) {
    return res.status(200).json({
      success: true,
      importedCount: 0,
      folderName: folderResult.folderName,
      message: 'No matching video files found in this Abyss.to folder.'
    });
  }

  const existingCount = await Lecture.countDocuments({ chapterId });
  const docs = filtered.map((file, idx) => ({
    batchId,
    subjectId,
    chapterId,
    title: file.name.replace(/\.[^/.]+$/, ''),
    description: `Imported from Abyss.to folder: ${folderResult.folderName || folderId}`,
    provider: 'abyss',
    videoUrl: file.embedUrl,
    videoSlug: file.id,
    folderSlug: folderId,
    folderName: folderResult.folderName || '',
    embedUrl: file.embedUrl,
    order: existingCount + idx + 1,
    published
  }));

  const inserted = await Lecture.insertMany(docs);
  res.status(201).json({
    success: true,
    importedCount: inserted.length,
    folderName: folderResult.folderName,
    domainEmbed: folderResult.domainEmbed,
    data: inserted.map((l) => ({ ...l.toObject(), playback: resolvePlaybackDescriptor(l) }))
  });
});

module.exports = {
  listSubjects,
  createSubject,
  updateSubject,
  deleteSubject,
  listChapters,
  createChapter,
  updateChapter,
  deleteChapter,
  listLectures,
  createLecture,
  bulkImportLectures,
  updateLecture,
  deleteLecture,
  listNotes,
  createNote,
  updateNote,
  deleteNote,
  getAbyssAbout,
  listAbyssResources,
  getAbyssFile,
  importAbyssFolder
};
