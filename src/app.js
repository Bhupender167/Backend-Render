const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const env = require('./config/env');
const { connectDB } = require('./config/db');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const adminRoutes = require('./routes/adminRoutes');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',') }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiLimiter);

// Health check (metadata-only confirmation)
app.get('/health', (req, res) => {
  res.json({
    success: true,
    service: 'education-platform-backend',
    mode: 'metadata-only',
    videoProxyEnabled: false,
    timestamp: new Date().toISOString()
  });
});

// Lazy DB connection middleware for serverless environments
app.use('/api', async (req, res, next) => {
  try {
    if (process.env.SKIP_AUTO_DB_CONNECT !== 'true') {
      await connectDB();
    }
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api', studentRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
