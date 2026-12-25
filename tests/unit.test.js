const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.SKIP_AUTO_DB_CONNECT = 'true';
process.env.JWT_SECRET = 'unit_student_secret';
process.env.ADMIN_JWT_SECRET = 'unit_admin_secret';
process.env.ABYSS_EMBED_BASE_URL = 'https://short.ink';

const app = require('../src/app');
const models = require('../src/models');
const { extractAbyssSlug, resolvePlaybackDescriptor } = require('../src/providers/videoProviderAdapter');
const abyssApi = require('../src/providers/abyssApiClient');
const { normalizeExternalPdfUrl } = require('../src/providers/pdfHostAdapter');
const { hashPassword, verifyPassword, signStudentToken, signAdminToken } = require('../src/services/authService');
const { computeExpiryDate } = require('../src/services/enrollmentService');
const jwt = require('jsonwebtoken');

describe('Backend Unit, Provider Adapter & Security Contract Tests', () => {
  it('1. Health endpoint confirms metadata-only mode and zero video proxy', async () => {
    const res = await request(app).get('/health').expect(200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.mode, 'metadata-only');
    assert.equal(res.body.videoProxyEnabled, false);
  });

  it('2. All 11 required MongoDB Atlas Mongoose models are registered', () => {
    const expected = [
      'User', 'Admin', 'Batch', 'Subject', 'Chapter',
      'Lecture', 'Note', 'Enrollment', 'WatchProgress', 'Announcement', 'Payment'
    ];
    for (const name of expected) {
      assert.ok(models[name], `Missing Mongoose model: ${name}`);
    }
  });

  it('3. Abyss.to VideoProviderAdapter resolves slugs and routes to WebView embed without proxying', () => {
    assert.equal(extractAbyssSlug('https://abysscdn.com/?v=K8R6OOjS7', ''), 'K8R6OOjS7');
    assert.equal(extractAbyssSlug('https://short.ink/odPRndVrt', ''), 'odPRndVrt');

    const abyssDesc = resolvePlaybackDescriptor({ provider: 'abyss', videoSlug: 'K8R6OOjS7' });
    assert.equal(abyssDesc.playbackMode, 'webview_embed');
    assert.equal(abyssDesc.embedUrl, 'https://short.ink/K8R6OOjS7');
    assert.equal(abyssDesc.directFromProvider, true);
    assert.equal(abyssDesc.adFreeCapable, false);

    const hlsDesc = resolvePlaybackDescriptor({
      provider: 'direct_hls',
      videoUrl: 'https://cdn.example.com/course/master.m3u8'
    });
    assert.equal(hlsDesc.playbackMode, 'media3_exoplayer');
    assert.equal(hlsDesc.directMediaUrl, 'https://cdn.example.com/course/master.m3u8');
    assert.equal(hlsDesc.adFreeCapable, true);
  });

  it('4. PdfHostAdapter converts Google Drive share links to direct download URLs', () => {
    const res = normalizeExternalPdfUrl('https://drive.google.com/file/d/1XyZ_98765/view?usp=sharing');
    assert.equal(res.hostType, 'google_drive');
    assert.equal(res.downloadUrl, 'https://drive.google.com/uc?export=download&id=1XyZ_98765');
    assert.equal(res.viewUrl, 'https://drive.google.com/file/d/1XyZ_98765/preview');
  });

  it('5. Password hashing & Student/Admin JWT token isolation', async () => {
    const hash = await hashPassword('MySecurePass!9');
    assert.notEqual(hash, 'MySecurePass!9');
    assert.equal(await verifyPassword('MySecurePass!9', hash), true);
    assert.equal(await verifyPassword('wrong', hash), false);

    const stuToken = signStudentToken({ _id: '507f1f77bcf86cd799439011', email: 's@test.com', role: 'student' });
    const admToken = signAdminToken({ _id: '507f1f77bcf86cd799439012', email: 'a@test.com', role: 'superadmin' });

    assert.equal(jwt.verify(stuToken, process.env.JWT_SECRET).type, 'student');
    assert.equal(jwt.verify(admToken, process.env.ADMIN_JWT_SECRET).type, 'admin');
    assert.throws(() => jwt.verify(stuToken, process.env.ADMIN_JWT_SECRET));
  });

  it('6. Validation middleware rejects malformed registration payloads', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: '123' })
      .expect(400);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, 'Validation failed');
  });

  it('7. Protected Student & Admin endpoints enforce JWT auth', async () => {
    await request(app).get('/api/my-batches').expect(401);
    await request(app).get('/api/admin/dashboard').expect(401);
    await request(app).get('/api/unknown-route').expect(404);
  });

  it('8. Validity string computes proper enrollment expiry date', () => {
    const exp = computeExpiryDate('180 days');
    const diffDays = Math.round((exp.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
    assert.ok(diffDays >= 179 && diffDays <= 181);
  });

  it('9. Abyss.to API client builds domainEmbed URLs and paginates folder videos', async () => {
    process.env.ABYSS_API_KEY = 'test_key_123';
    // Re-read env property dynamically via buildEmbedUrl & mocked fetch
    assert.equal(abyssApi.buildEmbedUrl('short.ink', 'ltJEfKQxR'), 'https://short.ink/ltJEfKQxR');
    assert.equal(abyssApi.buildEmbedUrl('https://custom.embed.io/', 'abc123'), 'https://custom.embed.io/abc123');

    const envCfg = require('../src/config/env');
    envCfg.ABYSS_API_KEY = 'test_key_123';
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        name: 'Physics Chapter 1',
        domainEmbed: 'short.ink',
        items: [
          { isDir: false, id: 'ltJEfKQxR', name: 'Lecture01.mp4', size: 81347747, status: 'ready', resolutions: ['SD', 'HD'] },
          { isDir: true, id: 'subFolder1', name: 'Nested' }
        ],
        pageToken: ''
      })
    });

    const folder = await abyssApi.listAllFolderVideos('folder-xyz', mockFetch);
    assert.equal(folder.folderName, 'Physics Chapter 1');
    assert.equal(folder.files.length, 1);
    assert.equal(folder.files[0].id, 'ltJEfKQxR');
    assert.equal(folder.files[0].embedUrl, 'https://short.ink/ltJEfKQxR');
  });
});
