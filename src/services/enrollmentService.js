const { Enrollment } = require('../models');

async function hasValidEnrollment(userId, batchId) {
  const enrollment = await Enrollment.findOne({ userId, batchId });
  if (!enrollment) return { enrolled: false, enrollment: null };
  if (enrollment.paymentStatus === 'revoked' || enrollment.paymentStatus === 'pending') {
    return { enrolled: false, enrollment };
  }
  if (enrollment.expiresAt && enrollment.expiresAt < new Date()) {
    return { enrolled: false, enrollment };
  }
  return { enrolled: true, enrollment };
}

function computeExpiryDate(validityStr = '365 days') {
  const match = String(validityStr).match(/(\d+)/);
  const days = match ? parseInt(match[1], 10) : 365;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

module.exports = { hasValidEnrollment, computeExpiryDate };
