/** Long edge of the captured cover frame, in pixels. */
const MAX_EDGE = 1280;
const TIMEOUT_MS = 10_000;

/** The browser can't decode this video, so posting it would leave others with a dead player. */
export class UnplayableVideoError extends Error {}

/**
 * Captures a frame from the start of a video as a JPEG cover. Returns null when
 * the browser plays the file but won't hand over a frame in time; throws
 * `UnplayableVideoError` when it can't play the file at all.
 */
export async function createVideoPoster(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    const hasFrame = await new Promise<boolean>((resolve, reject) => {
      const timer = setTimeout(() => resolve(false), TIMEOUT_MS);
      video.onerror = () => {
        clearTimeout(timer);
        reject(new UnplayableVideoError());
      };
      video.onloadeddata = () => {
        // The very first frame is often black.
        video.currentTime = Math.min(0.5, (video.duration || 0) / 2);
      };
      video.onseeked = () => {
        clearTimeout(timer);
        resolve(true);
      };
      video.src = url;
      video.load();
    });
    // No picture size means only the sound could be decoded (e.g. HEVC in a browser without it).
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA && !video.videoWidth) throw new UnplayableVideoError();
    if (!hasFrame) return null;

    const scale = Math.min(1, MAX_EDGE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    return blob && new File([blob], 'poster.jpg', { type: 'image/jpeg' });
  } finally {
    video.onerror = null;
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
