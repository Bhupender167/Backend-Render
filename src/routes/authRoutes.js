const express = require('express');
const { z } = require('zod');
const ctrl = require('../controllers/authController');
const { authenticateStudent } = require('../middleware/auth');
const { validateBody } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128)
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

const profileSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  profileImage: z.string().url().or(z.literal('')).optional()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6).max(128)
});
const forgotSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string().min(10), newPassword: z.string().min(8).max(128) });

router.post('/register', authLimiter, validateBody(registerSchema), ctrl.register);
router.post('/login', authLimiter, validateBody(loginSchema), ctrl.login);
router.post('/logout', authenticateStudent, ctrl.logout);
router.get('/me', authenticateStudent, ctrl.me);
router.patch('/me', authenticateStudent, validateBody(profileSchema), ctrl.updateProfile);
router.post('/change-password', authenticateStudent, validateBody(changePasswordSchema), ctrl.changePassword);
router.post('/forgot-password', authLimiter, validateBody(forgotSchema), ctrl.requestPasswordReset);
router.post('/reset-password', authLimiter, validateBody(resetSchema), ctrl.resetPassword);

module.exports = router;
