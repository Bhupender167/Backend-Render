const { Admin } = require('../models');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyPassword, signAdminToken } = require('../services/authService');
const { revokeToken } = require('../middleware/auth');

const adminLogin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const admin = await Admin.findOne({ email: email.toLowerCase() }).select('+passwordHash');
  if (!admin || admin.status !== 'active') {
    throw new ApiError(401, 'Invalid admin credentials');
  }

  const valid = await verifyPassword(password, admin.passwordHash);
  if (!valid) throw new ApiError(401, 'Invalid admin credentials');

  const token = signAdminToken(admin);
  res.json({
    success: true,
    token,
    admin: admin.toSafeJSON()
  });
});

const adminLogout = asyncHandler(async (req, res) => {
  revokeToken(req.token);
  res.json({ success: true, message: 'Admin logged out successfully' });
});

const adminMe = asyncHandler(async (req, res) => {
  res.json({ success: true, admin: req.admin.toSafeJSON() });
});

module.exports = { adminLogin, adminLogout, adminMe };
