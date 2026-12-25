require('dotenv').config();

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '5000', 10),
  MONGODB_URI: process.env.MONGODB_URI || '',
  DB_NAME: process.env.DB_NAME || 'education_platform',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_jwt_secret_change_me',
  ADMIN_JWT_SECRET: process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || 'dev_admin_jwt_secret_change_me',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  ABYSS_API_BASE_URL: (process.env.ABYSS_API_BASE_URL || 'https://api.abyss.to').replace(/\/+$/, ''),
  ABYSS_API_KEY: process.env.ABYSS_API_KEY || '',
  ABYSS_EMBED_BASE_URL: (process.env.ABYSS_EMBED_BASE_URL || 'https://player.abyssplayer.com').replace(/\/+$/, ''),
  PAYMENT_PROVIDER: process.env.PAYMENT_PROVIDER || 'razorpay',
  PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET || ''
};

module.exports = env;
