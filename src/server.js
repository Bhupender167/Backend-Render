const app = require('./app');
const env = require('./config/env');
const { connectDB } = require('./config/db');

if (require.main === module) {
  connectDB()
    .then(() => {
      app.listen(env.PORT, () => {
        console.log(`[Backend] Metadata-only API listening on port ${env.PORT} (${env.NODE_ENV})`);
      });
    })
    .catch((err) => {
      console.error('[Backend] Failed to connect to MongoDB Atlas:', err.message);
      process.exit(1);
    });
}

module.exports = app;
