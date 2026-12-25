/**
 * PdfHostAdapter — Converts external PDF host links (e.g. Google Drive share URLs)
 * into direct-downloadable URLs for Android DownloadManager.
 * PDFs are NEVER proxied through Node.js.
 */
function normalizeExternalPdfUrl(rawUrl = '') {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { viewUrl: '', downloadUrl: '', hostType: 'external' };

  // Google Drive file link: https://drive.google.com/file/d/<FILE_ID>/view...
  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch) {
    const fileId = driveFileMatch[1];
    return {
      hostType: 'google_drive',
      viewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`
    };
  }

  // Google Drive open?id=<FILE_ID>
  const driveOpenMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (driveOpenMatch) {
    const fileId = driveOpenMatch[1];
    return {
      hostType: 'google_drive',
      viewUrl: `https://drive.google.com/file/d/${fileId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`
    };
  }

  return {
    hostType: 'external',
    viewUrl: trimmed,
    downloadUrl: trimmed
  };
}

module.exports = { normalizeExternalPdfUrl };
