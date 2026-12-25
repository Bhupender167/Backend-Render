const env = require('../config/env');

/**
 * VideoProviderAdapter — Metadata-only resolver.
 * NEVER proxies, downloads, buffers, or streams video traffic through Node.js.
 * Returns playback descriptor consumed directly by StudentApp on the student's Android device.
 *
 * Verified Abyss.to behavior:
 * - Abyss.to (formerly HydraX) delivers video via an authorized embed player (e.g. https://short.ink/<slug>
 *   or https://abysscdn.com/?v=<slug>), NOT via a documented public direct MP4/HLS API.
 * - Playback of Abyss.to lectures therefore uses playbackMode: 'webview_embed' so StudentApp loads the
 *   authorized embed player directly from Abyss.to without bypassing provider ads or restrictions.
 * - Direct ad-free sources (Bunny Stream, Cloudflare R2, Backblaze B2, signed HLS/MP4) use
 *   playbackMode: 'media3_exoplayer' for native Android Media3 ExoPlayer playback.
 */

function extractAbyssSlug(videoUrl = '', videoSlug = '') {
  if (videoSlug && videoSlug.trim()) return videoSlug.trim();
  if (!videoUrl) return '';
  try {
    const parsed = new URL(videoUrl);
    if (parsed.searchParams.get('v')) {
      return parsed.searchParams.get('v').trim();
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  } catch {
    return '';
  }
}

function resolvePlaybackDescriptor(lecture) {
  const provider = lecture.provider || 'abyss';

  if (provider === 'direct_hls' || provider === 'direct_mp4') {
    return {
      provider,
      playbackMode: 'media3_exoplayer',
      directMediaUrl: lecture.videoUrl || '',
      embedUrl: null,
      supportsNativeSpeedControl: true,
      supportsNativeQualityControl: provider === 'direct_hls',
      adFreeCapable: true,
      directFromProvider: true
    };
  }

  if (provider === 'custom_embed') {
    return {
      provider,
      playbackMode: 'webview_embed',
      directMediaUrl: null,
      embedUrl: lecture.embedUrl || lecture.videoUrl || '',
      supportsNativeSpeedControl: false,
      supportsNativeQualityControl: false,
      adFreeCapable: false,
      directFromProvider: true
    };
  }

  // Default: Abyss.to authorized embed player
  const slug = extractAbyssSlug(lecture.videoUrl, lecture.videoSlug);
  const resolvedEmbedUrl =
    (lecture.embedUrl && lecture.embedUrl.trim()) ||
    (slug ? `${env.ABYSS_EMBED_BASE_URL}/${slug}` : lecture.videoUrl || '');

  return {
    provider: 'abyss',
    playbackMode: 'webview_embed',
    directMediaUrl: null,
    embedUrl: resolvedEmbedUrl,
    videoSlug: slug,
    folderSlug: lecture.folderSlug || '',
    supportsNativeSpeedControl: false,
    supportsNativeQualityControl: false,
    adFreeCapable: false,
    providerNotice:
      'Abyss.to serves playback through its embedded player and may display provider advertisements. For guaranteed ad-free native Media3 playback, configure a direct_hls or direct_mp4 source.',
    directFromProvider: true
  };
}

module.exports = {
  extractAbyssSlug,
  resolvePlaybackDescriptor
};
