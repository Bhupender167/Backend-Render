# EducationPlatform — Lightweight Metadata-Only Backend

Node.js + Express + MongoDB Atlas (Mongoose) REST API powering both **StudentApp** and **AdminStudio**.

## Architecture Guarantee
- **Zero Video Proxy**: Node.js never downloads, buffers, transcodes, or proxies video or PDF binaries.
- **Direct Delivery**: StudentApp connects directly to Abyss.to (embed player) or configured direct HLS/MP4 hosts, and directly to Google Drive / external PDF hosts.
- **Single Database**: MongoDB Atlas (`education_platform`) via Mongoose with serverless-safe connection caching.

## Quick Start
```bash
cp .env.example .env
# Edit .env with your MongoDB Atlas URI and strong JWT secrets
npm install
ADMIN_EMAIL=admin@yourdomain.com ADMIN_PASSWORD=StrongPassword123! npm run seed:admin
npm start
```

## Run Integration & Security Tests
```bash
npm test
```
