const env = require('../config/env');
const ApiError = require('../utils/ApiError');

/**
 * Official Abyss.to Metadata API Client (https://api.abyss.to)
 * - Strictly metadata-only (quota, folders, file listings, file info, subtitles).
 * - NEVER proxies, buffers, or streams video traffic through Node.js.
 * - Global Abyss.to rate limit: 1,200 requests per 5-minute window per account (HTTP 429 if exceeded).
 *   Only AdminStudio triggers these calls during import; StudentApp reads cached metadata from MongoDB.
 */

function requireApiKey() {
  if (!env.ABYSS_API_KEY) {
    throw new ApiError(503, 'ABYSS_API_KEY is not configured in Backend/.env');
  }
  return env.ABYSS_API_KEY;
}

function buildEmbedUrl(domainEmbed, fileId) {
  if (!fileId) return '';
  if (domainEmbed && domainEmbed.trim()) {
    const clean = domainEmbed.trim().replace(/\/+$/, '');
    const base = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    return `${base}/${fileId}`;
  }
  return `${env.ABYSS_EMBED_BASE_URL}/${fileId}`;
}

async function abyssGet(path, params = {}, fetchImpl = global.fetch) {
  const apiKey = requireApiKey();
  const url = new URL(`${env.ABYSS_API_BASE_URL}${path}`);
  url.searchParams.set('key', apiKey);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const res = await fetchImpl(url.toString(), {
    method: 'GET',
    headers: { Accept: 'application/json' }
  });

  if (res.status === 429) {
    throw new ApiError(
      429,
      'Abyss.to API rate limit exceeded (1,200 requests / 5 minutes). Please wait 5 minutes before retrying.'
    );
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new ApiError(res.status, `Abyss.to API error (${res.status}): ${text || res.statusText}`);
  }
  return res.json();
}

async function getAbout(fetchImpl) {
  return abyssGet('/v1/about', {}, fetchImpl);
}

async function listResources(
  { folderId = '', q = '', searchType = 'any', type = '', maxResults = 100, orderBy = 'createdAt:asc', pageToken = '' } = {},
  fetchImpl
) {
  return abyssGet(
    '/v1/resources',
    { folderId, q, searchType, type, maxResults: Math.min(100, maxResults), orderBy, pageToken },
    fetchImpl
  );
}

async function getFileInfo(fileId, fetchImpl) {
  return abyssGet(`/v1/files/${encodeURIComponent(fileId)}`, {}, fetchImpl);
}

async function getFolderInfo(folderId, fetchImpl) {
  return abyssGet(`/v1/folders/${encodeURIComponent(folderId)}`, {}, fetchImpl);
}

async function listSubtitles(fileId, fetchImpl) {
  return abyssGet(`/v1/subtitles/${encodeURIComponent(fileId)}/list`, {}, fetchImpl);
}

/**
 * Fetches all video files inside an Abyss.to folder across pagination tokens (capped at 10 pages / 1,000 files).
 */
async function listAllFolderVideos(folderId, fetchImpl) {
  const allFiles = [];
  let pageToken = '';
  let folderName = '';
  let domainEmbed = '';
  let pages = 0;

  do {
    const page = await listResources(
      { folderId, type: 'files', maxResults: 100, orderBy: 'createdAt:asc', pageToken },
      fetchImpl
    );
    if (!folderName && page.name) folderName = page.name;
    if (!domainEmbed && page.domainEmbed) domainEmbed = page.domainEmbed;

    const items = Array.isArray(page.items) ? page.items : [];
    for (const item of items) {
      if (!item.isDir && item.id) {
        allFiles.push({
          id: item.id,
          name: item.name || item.id,
          size: item.size || 0,
          status: item.status || 'unknown',
          resolutions: Array.isArray(item.resolutions) ? item.resolutions : [],
          embedUrl: buildEmbedUrl(domainEmbed, item.id),
          createdAt: item.createdAt
        });
      }
    }
    pageToken = page.pageToken || '';
    pages++;
  } while (pageToken && pages < 10);

  return { folderId, folderName, domainEmbed, files: allFiles };
}

module.exports = {
  buildEmbedUrl,
  getAbout,
  listResources,
  getFileInfo,
  getFolderInfo,
  listSubtitles,
  listAllFolderVideos
};
