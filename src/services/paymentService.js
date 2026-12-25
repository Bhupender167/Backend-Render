const crypto = require('crypto');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { Payment, Enrollment, Batch } = require('../models');
const { computeExpiryDate } = require('./enrollmentService');

/**
 * Payment verification architecture.
 * NEVER simulates successful payments.
 * Access to paid batches is granted ONLY after:
 *   1. Cryptographic signature verification from a configured payment gateway webhook/callback, OR
 *   2. Authorized admin enrollment via POST /api/admin/enrollments.
 */
async function createPaymentOrder(userId, batchId) {
  const batch = await Batch.findOne({ _id: batchId, published: true, archived: false });
  if (!batch) throw new ApiError(404, 'Batch not found');
  if (batch.type !== 'paid') {
    throw new ApiError(400, 'This batch is free. Use POST /api/enrollments directly.');
  }

  const providerOrderId = `order_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
  const payment = await Payment.create({
    userId,
    batchId: batch._id,
    amount: batch.price,
    provider: env.PAYMENT_PROVIDER,
    providerOrderId,
    status: 'pending'
  });

  return {
    payment,
    gatewayConfigured: Boolean(env.PAYMENT_WEBHOOK_SECRET),
    message: env.PAYMENT_WEBHOOK_SECRET
      ? 'Payment order created. Complete checkout via configured payment gateway.'
      : 'Payment order recorded as pending. Configure PAYMENT_WEBHOOK_SECRET for gateway verification or ask an administrator to grant access.'
  };
}

async function verifyGatewayPayment({ providerOrderId, providerPaymentId, signature }) {
  if (!env.PAYMENT_WEBHOOK_SECRET) {
    throw new ApiError(
      503,
      'Payment gateway verification secret is not configured on the server. Paid access cannot be self-verified.'
    );
  }

  const expectedSignature = crypto
    .createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET)
    .update(`${providerOrderId}|${providerPaymentId}`)
    .digest('hex');

  const sigBuf = Buffer.from(String(signature || ''), 'utf8');
  const expBuf = Buffer.from(expectedSignature, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new ApiError(400, 'Invalid payment signature');
  }

  const payment = await Payment.findOne({ providerOrderId });
  if (!payment) throw new ApiError(404, 'Payment order not found');

  payment.providerPaymentId = providerPaymentId;
  payment.status = 'verified';
  await payment.save();

  const batch = await Batch.findById(payment.batchId);
  const enrollment = await Enrollment.findOneAndUpdate(
    { userId: payment.userId, batchId: payment.batchId },
    {
      enrollmentType: 'paid',
      paymentStatus: 'verified',
      enrolledAt: new Date(),
      expiresAt: computeExpiryDate(batch?.validity)
    },
    { upsert: true, new: true }
  );

  return { payment, enrollment };
}

module.exports = { createPaymentOrder, verifyGatewayPayment };
