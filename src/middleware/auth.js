const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { User, Admin } = require('../models');

// In-memory token revocation set for logout (for multi-instance prod, swap to MongoDB TTL collection)
const revokedTokens = new Set();

function revokeToken(token) {
  if (token) revokedTokens.add(token);
}

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

async function authenticateStudent(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token || revokedTokens.has(token)) {
      return next(new ApiError(401, 'Authentication required'));
    }

    const payload = jwt.verify(token, env.JWT_SECRET);
    if (payload.type !== 'student') {
      return next(new ApiError(403, 'Student token required'));
    }

    const user = await User.findById(payload.sub);
    if (!user) return next(new ApiError(401, 'Account not found'));
    if (user.status === 'blocked') {
      return next(new ApiError(403, 'Account has been blocked by administrator'));
    }

    req.user = user;
    req.token = token;
    next();
  } catch (err) {
    next(new ApiError(401, 'Invalid or expired authentication token'));
  }
}

async function optionalStudentAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token || revokedTokens.has(token)) return next();
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (payload.type === 'student') {
      const user = await User.findById(payload.sub);
      if (user && user.status === 'active') {
        req.user = user;
      }
    }
  } catch (_) {
    // Ignore invalid optional token
  }
  next();
}

async function authenticateAdmin(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token || revokedTokens.has(token)) {
      return next(new ApiError(401, 'Admin authentication required'));
    }

    const payload = jwt.verify(token, env.ADMIN_JWT_SECRET);
    if (payload.type !== 'admin') {
      return next(new ApiError(403, 'Administrator access required'));
    }

    const admin = await Admin.findById(payload.sub);
    if (!admin || admin.status !== 'active') {
      return next(new ApiError(403, 'Administrator account is inactive or not found'));
    }

    req.admin = admin;
    req.token = token;
    next();
  } catch (err) {
    next(new ApiError(401, 'Invalid or expired admin token'));
  }
}

module.exports = {
  authenticateStudent,
  optionalStudentAuth,
  authenticateAdmin,
  revokeToken
};
