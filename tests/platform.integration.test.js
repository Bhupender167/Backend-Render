const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.SKIP_AUTO_DB_CONNECT = 'true';
process.env.JWT_SECRET = 'test_student_secret_12345';
process.env.ADMIN_JWT_SECRET = 'test_admin_secret_67890';
process.env.ABYSS_EMBED_BASE_URL = 'https://short.ink';

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { Admin } = require('../src/models');
const { hashPassword } = require('../src/services/authService');

let mongod;
let studentToken;
let studentId;
let adminToken;
let freeBatchId;
let paidBatchId;
let freeSubjectId;
let paidSubjectId;
let freeChapterId;
let paidChapterId;
let abyssLectureId;
let directLectureId;

describe('Education Platform — Full Integration & Security Test Suite', () => {
  before(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDB(mongod.getUri());
    await Admin.create({
      name: 'Platform Admin',
      email: 'admin@edupw.test',
      passwordHash: await hashPassword('AdminPass!234'),
      role: 'superadmin',
      status: 'active'
    });
  });

  after(async () => {
    await disconnectDB();
    if (mongod) await mongod.stop();
  });

  it('0. Health endpoint confirms metadata-only mode with zero video proxy', async () => {
    const res = await request(app).get('/health').expect(200);
    assert.equal(res.body.mode, 'metadata-only');
    assert.equal(res.body.videoProxyEnabled, false);
  });

  it('1. Student registration hashes password and returns JWT', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Aarav Sharma', email: 'aarav@student.test', password: 'Password!123' })
      .expect(201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'aarav@student.test');
    assert.equal(res.body.user.passwordHash, undefined);
    studentId = res.body.user.id;
  });

  it('2. Student login and /api/auth/me', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'aarav@student.test', password: 'Password!123' })
      .expect(200);
    studentToken = res.body.token;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(meRes.body.user.name, 'Aarav Sharma');
  });

  it('3. Admin login & student token rejected on admin API', async () => {
    await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(401);

    const res = await request(app)
      .post('/api/admin/auth/login')
      .send({ email: 'admin@edupw.test', password: 'AdminPass!234' })
      .expect(200);
    adminToken = res.body.token;
    assert.equal(res.body.admin.role, 'superadmin');
  });

  it('4. Admin creates Free Batch & Paid Batch (unpublished hidden from students)', async () => {
    const freeRes = await request(app)
      .post('/api/admin/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Lakshya JEE Physics Free',
        slug: 'lakshya-jee-physics-free',
        description: 'Complete NCERT + JEE Physics foundation',
        instructor: 'Alakh Sir',
        type: 'free',
        price: 0,
        validity: '365 days',
        published: true
      })
      .expect(201);
    freeBatchId = freeRes.body.data._id;

    const paidRes = await request(app)
      .post('/api/admin/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Arjuna JEE 2027 Pro',
        slug: 'arjuna-jee-2027-pro',
        description: 'Full JEE Main + Advanced batch',
        instructor: 'Rajwant Sir',
        type: 'paid',
        price: 4999,
        validity: '365 days',
        published: true
      })
      .expect(201);
    paidBatchId = paidRes.body.data._id;

    // Unpublished batch must not appear in student catalogue
    await request(app)
      .post('/api/admin/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Secret Draft Batch',
        slug: 'secret-draft-batch',
        instructor: 'Draft Teacher',
        type: 'free',
        published: false
      })
      .expect(201);

    const listRes = await request(app).get('/api/batches').expect(200);
    assert.equal(listRes.body.data.length, 2);
  });

  it('5. Free batch direct enrollment succeeds; Paid batch direct enrollment blocked (402)', async () => {
    await request(app)
      .post('/api/enrollments')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ batchId: freeBatchId })
      .expect(201);

    await request(app)
      .post('/api/enrollments')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ batchId: paidBatchId })
      .expect(402);
  });

  it('6. Admin creates Subjects, Chapters, Individual Abyss.to Lecture & Folder Bulk Import', async () => {
    const subFree = await request(app)
      .post('/api/admin/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId: freeBatchId, name: 'Physics', slug: 'physics', order: 1 })
      .expect(201);
    freeSubjectId = subFree.body.data._id;

    const subPaid = await request(app)
      .post('/api/admin/subjects')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ batchId: paidBatchId, name: 'Chemistry', slug: 'chemistry', order: 1 })
      .expect(201);
    paidSubjectId = subPaid.body.data._id;

    const chFree = await request(app)
      .post('/api/admin/chapters')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ subjectId: freeSubjectId, title: 'Electrostatics', order: 1 })
      .expect(201);
    freeChapterId = chFree.body.data._id;

    const chPaid = await request(app)
      .post('/api/admin/chapters')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ subjectId: paidSubjectId, title: 'Organic Reactions', order: 1 })
      .expect(201);
    paidChapterId = chPaid.body.data._id;

    // Method 1: Individual Abyss.to video
    const lecRes = await request(app)
      .post('/api/admin/lectures')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        batchId: freeBatchId,
        subjectId: freeSubjectId,
        chapterId: freeChapterId,
        title: 'Lecture 01: Coulomb Law',
        provider: 'abyss',
        videoSlug: 'K8R6OOjS7',
        duration: 3600,
        order: 1,
        published: true
      })
      .expect(201);
    abyssLectureId = lecRes.body.data._id;
    assert.equal(lecRes.body.data.playback.playbackMode, 'webview_embed');
    assert.equal(lecRes.body.data.playback.embedUrl, 'https://short.ink/K8R6OOjS7');

    // Method 2: Folder metadata + bulk import (direct_hls ad-free example)
    const bulkRes = await request(app)
      .post('/api/admin/lectures/bulk-import')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        batchId: freeBatchId,
        subjectId: freeSubjectId,
        chapterId: freeChapterId,
        folderName: 'Electrostatics Folder',
        folderSlug: 'elec-folder-01',
        lectures: [
          {
            title: 'Lecture 02: Electric Field (Ad-Free HLS)',
            provider: 'direct_hls',
            videoUrl: 'https://cdn.example.com/lectures/elec-02/master.m3u8',
            duration: 3200,
            order: 2,
            published: true
          }
        ]
      })
      .expect(201);
    directLectureId = bulkRes.body.data[0]._id;
    assert.equal(bulkRes.body.folderListingSupportedByProvider, false);
    assert.equal(bulkRes.body.data[0].playback.playbackMode, 'media3_exoplayer');

    // Paid lecture
    await request(app)
      .post('/api/admin/lectures')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        batchId: paidBatchId,
        subjectId: paidSubjectId,
        chapterId: paidChapterId,
        title: 'Paid Lecture 01: GOC',
        provider: 'abyss',
        videoSlug: 'PAIDSLUG01',
        duration: 4200,
        order: 1,
        published: true
      })
      .expect(201);
  });

  it('7. Enrolled student receives direct Abyss.to playback metadata; Unenrolled student blocked from Paid lectures', async () => {
    const freeLecs = await request(app)
      .get(`/api/chapters/${freeChapterId}/lectures`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(freeLecs.body.data.length, 2);
    assert.equal(freeLecs.body.data[0].playback.directFromProvider, true);
    assert.equal(freeLecs.body.data[0].playback.embedUrl, 'https://short.ink/K8R6OOjS7');

    await request(app)
      .get(`/api/chapters/${paidChapterId}/lectures`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });

  it('8. Admin grants Paid batch access -> student unlocks Paid lectures', async () => {
    await request(app)
      .post('/api/admin/enrollments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userId: studentId, batchId: paidBatchId, action: 'grant', enrollmentType: 'admin_grant' })
      .expect(201);

    const paidLecs = await request(app)
      .get(`/api/chapters/${paidChapterId}/lectures`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(paidLecs.body.data[0].playback.embedUrl, 'https://short.ink/PAIDSLUG01');
  });

  it('9. Watch progress save and resume playback retrieval', async () => {
    await request(app)
      .post('/api/progress')
      .set('Authorization', `Bearer ${studentToken}`)
      .send({ lectureId: abyssLectureId, position: 1245, completed: false })
      .expect(200);

    const progRes = await request(app)
      .get('/api/progress')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(progRes.body.data[0].position, 1245);
  });

  it('10. PDF Notes with Google Drive direct download URL normalization', async () => {
    await request(app)
      .post('/api/admin/notes')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        batchId: freeBatchId,
        subjectId: freeSubjectId,
        chapterId: freeChapterId,
        title: 'Electrostatics Formula Sheet',
        pdfUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing',
        published: true
      })
      .expect(201);

    const notesRes = await request(app)
      .get(`/api/batches/${freeBatchId}/notes`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(
      notesRes.body.data[0].directDownloadUrl,
      'https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUvWxYz'
    );
  });

  it('11. Announcement publishing & Admin dashboard metrics', async () => {
    await request(app)
      .post('/api/admin/announcements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Live Doubt Session', message: 'Sunday 6 PM IST', published: true })
      .expect(201);

    const annRes = await request(app)
      .get('/api/announcements')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    assert.equal(annRes.body.data.length, 1);

    const dashRes = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    assert.equal(dashRes.body.data.totalStudents, 1);
    assert.equal(dashRes.body.data.totalLectures, 3);
    assert.equal(dashRes.body.data.activeEnrollments, 2);
  });

  it('12. Blocking student immediately revokes API access', async () => {
    await request(app)
      .patch(`/api/admin/students/${studentId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'blocked' })
      .expect(200);

    await request(app)
      .get('/api/my-batches')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);
  });
});
