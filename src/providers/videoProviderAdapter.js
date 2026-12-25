const env = require('../config/env');

function extractAbyssSlug(videoUrl = '', videoSlug = '') {
  if (videoSlug && videoSlug.trim()) return videoSlug.trim();
  if (!videoUrl) return '';
  try {
    const parsed = new URL(videoUrl);
    if (parsed.searchParams.get('v')) return parsed.searchParams.get('v').trim();
    const parts = parsed.pathname.split('/').filter(Boolean);
    return parts.length ? parts[parts.length - 1] : '';
  } catch {
    return '';
  }
}

function isUsableUrl(u = '') {
  if (!u || typeof u !== 'string') return false;
  try {
    const parsed = new URL(u.trim());
    return parsed.hostname.includes('.') && parsed.hostname !== 'domain-iframe';
  } catch {
    return false;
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
      fallbackEmbedUrls: [],
      supportsNativeSpeedControl: true,
      supportsNativeQualityControl: provider === 'direct_hls',
      adFreeCapable: true,
      directFromProvider: true
    };
  }

  if (provider === 'custom_embed') {
    const url = lecture.embedUrl || lecture.videoUrl || '';
    return {
      provider,
      playbackMode: 'webview_embed',
      directMediaUrl: null,
      embedUrl: url,
      fallbackEmbedUrls: url ? [url] : [],
      supportsNativeSpeedControl: false,
      supportsNativeQualityControl: false,
      adFreeCapable: false,
      directFromProvider: true
    };
  }

  // Always prioritize https://player.abyssplayer.com/<slug> for Abyss.to iframe playback
  const slug = extractAbyssSlug(lecture.videoUrl, lecture.videoSlug);
  const candidates = [];
  if (slug) {
    candidates.push(`${env.ABYSS_EMBED_BASE_URL}/${slug}`);
    candidates.push(`https://player.abyssplayer.com/${slug}`);
  }
  if (isUsableUrl(lecture.embedUrl) && !lecture.embedUrl.includes('abysscdn.com')) {
    candidates.push(lecture.embedUrl.trim());
  }
  if (slug) {
    candidates.push(`https://short.ink/${slug}`);
  }
  const uniqueUrls = [...new Set(candidates)];

  return {
    provider: 'abyss',
    playbackMode: 'webview_embed',
    directMediaUrl: null,
    embedUrl: uniqueUrls[0] || '',
    fallbackEmbedUrls: uniqueUrls,
    videoSlug: slug,
    folderSlug: lecture.folderSlug || '',
    supportsNativeSpeedControl: false,
    supportsNativeQualityControl: false,
    adFreeCapable: false,
    directFromProvider: true
  };
}

module.exports = { extractAbyssSlug, resolvePlaybackDescriptor };
