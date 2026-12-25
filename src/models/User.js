const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['student'], default: 'student' },
    status: { type: String, enum: ['active', 'blocked'], default: 'active', index: true },
    profileImage: { type: String, default: '' },
    resetTokenHash: { type: String, default: null, select: false },
    resetTokenExpiresAt: { type: Date, default: null, select: false },
    createdAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    profileImage: this.profileImage,
    createdAt: this.createdAt
  };
};

module.exports = mongoose.model('User', userSchema, 'users');
