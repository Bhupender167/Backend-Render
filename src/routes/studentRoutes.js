const express = require('express');
const { z } = require('zod');
const ctrl = require('../controllers/studentController');
const { authenticateStudent, optionalStudentAuth } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const enrollSchema = z.object({ batchId: z.string().min(12) });
const progressSchema = z.object({
  lectureId: z.string().min(12),
  position: z.number().min(0),
  completed: z.boolean().optional()
});
const paymentOrderSchema = z.object({ batchId: z.string().min(12) });
const paymentVerifySchema = z.object({
  providerOrderId: z.string().min(4),
  providerPaymentId: z.string().min(4),
  signature: z.string().min(8)
});

router.get('/batches', optionalStudentAuth, ctrl.listBatches);
router.get('/batches/:slug', optionalStudentAuth, ctrl.getBatchBySlug);
router.get('/batches/:id/subjects', optionalStudentAuth, ctrl.getBatchSubjects);
router.get('/subjects/:id/chapters', optionalStudentAuth, ctrl.getSubjectChapters);
router.get('/chapters/:id/lectures', authenticateStudent, ctrl.getChapterLectures);
router.get('/batches/:id/notes', authenticateStudent, ctrl.getBatchNotes);
router.get('/my-batches', authenticateStudent, ctrl.getMyBatches);
router.post('/enrollments', authenticateStudent, validateBody(enrollSchema), ctrl.enrollInBatch);
router.post('/payments/orders', authenticateStudent, validateBody(paymentOrderSchema), ctrl.createPaymentOrderHandler);
router.post('/payments/verify', authenticateStudent, validateBody(paymentVerifySchema), ctrl.verifyPaymentHandler);
router.get('/progress', authenticateStudent, ctrl.getProgress);
router.post('/progress', authenticateStudent, validateBody(progressSchema), ctrl.saveProgress);
router.get('/announcements', optionalStudentAuth, ctrl.listAnnouncements);
router.get('/app-update', ctrl.getAppUpdate);

const feedbackSchema = z.object({
  rating: z.number().int().min(1).max(5).optional().default(5),
  category: z.enum(['General', 'Video Player', 'Course Content', 'Bug Report', 'Feature Request']).optional().default('General'),
  message: z.string().min(3).max(1500)
});
router.post('/feedback', authenticateStudent, validateBody(feedbackSchema), ctrl.submitFeedback);
router.get('/feedback/me', authenticateStudent, ctrl.listMyFeedback);

module.exports = router;
