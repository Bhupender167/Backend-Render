const crypto = require('crypto');
const { User } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { hashPassword, verifyPassword, signStudentToken } = require('../services/authService');
const { revokeToken } = require('../middleware/auth');

const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role: 'student',
    status: 'active'
  });

  const token = signStudentToken(user);
  res.status(201).json({
    success: true,
    token,
    user: user.toSafeJSON()
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!user) throw new ApiError(401, 'Invalid email or password');
  if (user.status === 'blocked') {
    throw new ApiError(403, 'Account has been blocked by administrator');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) throw new ApiError(401, 'Invalid email or password');

  const token = signStudentToken(user);
  res.json({
    success: true,
    token,
    user: user.toSafeJSON()
  });
});

const logout = asyncHandler(async (req, res) => {
  revokeToken(req.token);
  res.json({ success: true, message: 'Logged out successfully' });
});

const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user.toSafeJSON() });
});

const updateProfile = asyncHandler(async (req, res) => {
  const { name, profileImage } = req.body;
  if (name !== undefined) req.user.name = name;
  if (profileImage !== undefined) req.user.profileImage = profileImage;
  await req.user.save();
  res.json({ success: true, user: req.user.toSafeJSON() });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) throw new ApiError(404, 'User not found');

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(400, 'Current password is incorrect');
  }

  user.passwordHash = await hashPassword(newPassword);
  await user.save();
  res.json({ success: true, message: 'Password changed successfully' });
});

const requestPasswordReset = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email: email.toLowerCase() });
  if (user) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    user.resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();
  }
  // Never leak whether email exists
  res.json({
    success: true,
    message: 'If an account exists for that email, password reset instructions have been initiated.'
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, newPassword } = req.body;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const user = await User.findOne({
    resetTokenHash: tokenHash,
    resetTokenExpiresAt: { $gt: new Date() }
  }).select('+resetTokenHash +resetTokenExpiresAt +passwordHash');

  if (!user) throw new ApiError(400, 'Invalid or expired reset token');

  user.passwordHash = await hashPassword(newPassword);
  user.resetTokenHash = null;
  user.resetTokenExpiresAt = null;
  await user.save();

  res.json({ success: true, message: 'Password updated successfully' });
});

module.exports = {
  register,
  login,
  logout,
  me,
  updateProfile,
  changePassword,
  requestPasswordReset,
  resetPassword
};
