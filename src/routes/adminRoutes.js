const express = require('express');
const { z } = require('zod');
const adminAuth = require('../controllers/adminAuthController');
const batchCtrl = require('../controllers/adminBatchController');
const contentCtrl = require('../controllers/adminContentController');
const mgmtCtrl = require('../controllers/adminManagementController');
const { authenticateAdmin } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const adminLoginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });
const batchCreateSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().min(2).max(160),
  description: z.string().max(4000).optional(),
  thumbnail: z.string().optional(),
  banner: z.string().optional(),
  category: z.string().optional(),
  instructor: z.string().min(2),
  type: z.enum(['free', 'paid']).default('free'),
  price: z.number().min(0).optional(),
  validity: z.string().optional(),
  duration: z.string().optional(),
  startDate: z.string().datetime().nullable().optional(),
  endDate: z.string().datetime().nullable().optional(),
  published: z.boolean().optional(),
  archived: z.boolean().optional()
});
const subjectCreateSchema = z.object({
  batchId: z.string().min(12),
  name: z.string().min(1).max(120),
  slug: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  instructor: z.string().optional(),
  order: z.number().int().optional()
});
const chapterCreateSchema = z.object({
  subjectId: z.string().min(12),
  title: z.string().min(1).max(160),
  order: z.number().int().optional()
});
const lectureCreateSchema = z.object({
  batchId: z.string().min(12),
  subjectId: z.string().min(12),
  chapterId: z.string().min(12),
  title: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  provider: z.enum(['abyss', 'direct_hls', 'direct_mp4', 'custom_embed']).default('abyss'),
  videoUrl: z.string().optional(),
  videoSlug: z.string().optional(),
  folderSlug: z.string().optional(),
  folderName: z.string().optional(),
  embedUrl: z.string().optional(),
  thumbnail: z.string().optional(),
  duration: z.number().min(0).optional(),
  order: z.number().int().optional(),
  isFreePreview: z.boolean().optional(),
  published: z.boolean().optional()
});
const bulkImportSchema = z.object({
  batchId: z.string().min(12),
  subjectId: z.string().min(12),
  chapterId: z.string().min(12),
  folderName: z.string().optional(),
  folderSlug: z.string().optional(),
  lectures: z.array(
    z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      provider: z.enum(['abyss', 'direct_hls', 'direct_mp4', 'custom_embed']).optional(),
      videoUrl: z.string().optional(),
      videoSlug: z.string().optional(),
      embedUrl: z.string().optional(),
      thumbnail: z.string().optional(),
      duration: z.number().min(0).optional(),
      order: z.number().int().optional(),
      published: z.boolean().optional()
    })
  ).min(1)
});
const noteCreateSchema = z.object({
  batchId: z.string().min(12),
  subjectId: z.string().min(12),
  chapterId: z.string().min(12).nullable().optional(),
  lectureId: z.string().min(12).nullable().optional(),
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  pdfUrl: z.string().url(),
  thumbnail: z.string().optional(),
  published: z.boolean().optional()
});
const adminEnrollSchema = z.object({
  userId: z.string().min(12),
  batchId: z.string().min(12),
  action: z.enum(['grant', 'revoke']).default('grant'),
  enrollmentType: z.enum(['free', 'paid', 'admin_grant']).default('admin_grant'),
  expiresAt: z.string().datetime().optional()
});
const studentStatusSchema = z.object({ status: z.enum(['active', 'blocked']) });
const announcementSchema = z.object({
  batchId: z.string().min(12).nullable().optional(),
  title: z.string().min(2).max(180),
  message: z.string().min(2).max(4000),
  published: z.boolean().optional()
});


const importAbyssFolderSchema = z.object({
  batchId: z.string().min(12),
  subjectId: z.string().min(12),
  chapterId: z.string().min(12),
  folderId: z.string().min(1),
  onlyReady: z.boolean().optional(),
  published: z.boolean().optional()
});


const syncFolderAsBatchSchema = z.object({
  folderId: z.string().min(1),
  name: z.string().min(1).max(160).optional(),
  instructor: z.string().optional(),
  category: z.string().optional(),
  description: z.string().max(4000).optional(),
  thumbnail: z.string().optional(),
  banner: z.string().optional(),
  type: z.enum(['free', 'paid']).optional(),
  price: z.number().min(0).optional(),
  validity: z.string().optional(),
  published: z.boolean().optional(),
  onlyReady: z.boolean().optional()
});

// Admin Auth
router.post('/auth/login', authLimiter, validateBody(adminLoginSchema), adminAuth.adminLogin);
router.post('/auth/logout', authenticateAdmin, adminAuth.adminLogout);
router.get('/auth/me', authenticateAdmin, adminAuth.adminMe);

// All routes below require valid Admin JWT
router.use(authenticateAdmin);

router.get('/dashboard', mgmtCtrl.getDashboard);

// Batches
router.get('/batches', batchCtrl.listAllBatches);
router.post('/batches', validateBody(batchCreateSchema), batchCtrl.createBatch);
router.patch('/batches/:id', batchCtrl.updateBatch);
router.delete('/batches/:id', batchCtrl.deleteBatch);
router.get('/batches/:id/students', batchCtrl.getBatchEnrolledStudents);

// Subjects
router.get('/subjects', contentCtrl.listSubjects);
router.post('/subjects', validateBody(subjectCreateSchema), contentCtrl.createSubject);
router.patch('/subjects/:id', contentCtrl.updateSubject);
router.delete('/subjects/:id', contentCtrl.deleteSubject);

// Chapters
router.get('/chapters', contentCtrl.listChapters);
router.post('/chapters', validateBody(chapterCreateSchema), contentCtrl.createChapter);
router.patch('/chapters/:id', contentCtrl.updateChapter);
router.delete('/chapters/:id', contentCtrl.deleteChapter);

// Lectures
router.get('/lectures', contentCtrl.listLectures);
router.post('/lectures', validateBody(lectureCreateSchema), contentCtrl.createLecture);
router.post('/lectures/bulk-import', validateBody(bulkImportSchema), contentCtrl.bulkImportLectures);

// Abyss.to Live Folder & File Metadata Integration
router.get('/abyss/about', contentCtrl.getAbyssAbout);
router.get('/abyss/resources', contentCtrl.listAbyssResources);
router.get('/abyss/files/:id', contentCtrl.getAbyssFile);
router.post('/lectures/import-abyss-folder', validateBody(importAbyssFolderSchema), contentCtrl.importAbyssFolder);
router.post('/abyss/sync-folder-as-batch', validateBody(syncFolderAsBatchSchema), contentCtrl.syncAbyssFolderAsBatch);

router.patch('/lectures/:id', contentCtrl.updateLecture);
router.delete('/lectures/:id', contentCtrl.deleteLecture);

// Notes
router.get('/notes', contentCtrl.listNotes);
router.post('/notes', validateBody(noteCreateSchema), contentCtrl.createNote);
router.patch('/notes/:id', contentCtrl.updateNote);
router.delete('/notes/:id', contentCtrl.deleteNote);

// Students & Enrollments
router.get('/students', mgmtCtrl.listStudents);
router.patch('/students/:id/status', validateBody(studentStatusSchema), mgmtCtrl.updateStudentStatus);
router.post('/enrollments', validateBody(adminEnrollSchema), mgmtCtrl.manageEnrollment);

// Announcements
router.get('/announcements', mgmtCtrl.listAdminAnnouncements);
router.post('/announcements', validateBody(announcementSchema), mgmtCtrl.createAnnouncement);
router.patch('/announcements/:id', mgmtCtrl.updateAnnouncement);
router.delete('/announcements/:id', mgmtCtrl.deleteAnnouncement);

// App Update Pipeline
const appUpdateSchema = z.object({
  appType: z.enum(['student', 'admin']).optional().default('student'),
  latestVersionCode: z.number().int().min(1),
  latestVersionName: z.string().min(1).max(40),
  minRequiredVersionCode: z.number().int().min(1).optional(),
  forceUpdate: z.boolean().optional().default(true),
  title: z.string().max(120).optional().default('Update Available'),
  releaseNotes: z.string().max(1000).optional().default(''),
  downloadUrl: z.string().refine(
    (v) => v === '' || /^https?:\/\//i.test(v),
    { message: 'downloadUrl must be a valid http/https URL or empty' }
  )
});
router.get('/app-update', mgmtCtrl.getAdminAppUpdate);
router.put('/app-update', validateBody(appUpdateSchema), mgmtCtrl.upsertAdminAppUpdate);

// Student Feedback
router.get('/feedback', mgmtCtrl.listAdminFeedback);
router.delete('/feedback/:id', mgmtCtrl.deleteAdminFeedback);

module.exports = router;
