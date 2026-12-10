const YOUTUBE_URL_PATTERN = /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i;
const VIDEO_MARKER_PATTERN = /<!--\s*KORA_VIDEO:(https?:\/\/[^\s]+)\s*-->/i;

export const extractYouTubeId = (videoUrl: string): string | null => {
  const match = videoUrl.match(YOUTUBE_URL_PATTERN);
  return match?.[1] || null;
};

export const extractArticleVideoUrl = (content: string, explicitVideoUrl = ''): string => {
  const markerMatch = content.match(VIDEO_MARKER_PATTERN);
  return explicitVideoUrl.trim() || markerMatch?.[1] || '';
};

export const getYouTubeEmbedUrl = (videoUrl: string): string | null => {
  const videoId = extractYouTubeId(videoUrl);
  return videoId ? `https://www.youtube.com/embed/${videoId}?rel=0` : null;
};

export const withArticleVideoMarker = (content: string, videoUrl: string): string => {
  const withoutExistingMarker = content.replace(VIDEO_MARKER_PATTERN, '').trim();
  const normalizedVideoUrl = videoUrl.trim();
  return normalizedVideoUrl
    ? `${withoutExistingMarker}\n\n<!-- KORA_VIDEO:${normalizedVideoUrl} -->`
    : withoutExistingMarker;
};
