const mongoose = require('mongoose');

function buildDefaultAvatar(seed) {
  const safeSeed = encodeURIComponent(String(seed || 'student').trim().toLowerCase());
  return `https://api.dicebear.com/9.x/adventurer/png?seed=${safeSeed}&size=160&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`;
}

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

userSchema.pre('save', function (next) {
  if (!this.profileImage) {
    this.profileImage = buildDefaultAvatar(this.email || this.name);
  }
  next();
});

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id,
    name: this.name,
    email: this.email,
    role: this.role,
    status: this.status,
    profileImage: this.profileImage || buildDefaultAvatar(this.email || this.name),
    createdAt: this.createdAt
  };
};

userSchema.statics.buildDefaultAvatar = buildDefaultAvatar;

module.exports = mongoose.model('User', userSchema, 'users');
