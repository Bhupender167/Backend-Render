const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Batch', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    provider: { type: String, required: true, default: 'razorpay' },
    providerOrderId: { type: String, required: true, unique: true },
    providerPaymentId: { type: String, default: '' },
    status: { type: String, enum: ['created', 'pending', 'verified', 'failed', 'refunded'], default: 'created' },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

module.exports = mongoose.model('Payment', paymentSchema, 'payments');
