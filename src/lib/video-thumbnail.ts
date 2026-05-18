/**
 * Extracts a video thumbnail (JPEG frame) and duration from a video Blob.
 * Uses the HTML5 <video> + <canvas> approach — no FFmpeg needed.
 */

export async function extractThumbnail(
  blob: Blob,
  seekTime = 1,
): Promise<{ thumbnail: string; duration: number }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(blob);
    video.src = objectUrl;
    video.muted = true; // avoid audio feedback
    video.preload = 'metadata';

    video.addEventListener('loadedmetadata', () => {
      const duration = video.duration;
      // Seek to the target time to capture a frame
      video.currentTime = Math.min(seekTime, duration);
    });

    video.addEventListener('seeked', () => {
      // Capture the frame at the seeked position
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = Math.round((320 / video.videoWidth) * video.videoHeight);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Canvas 2D context not available'));
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const thumbnail = canvas.toDataURL('image/jpeg', 0.72);
      URL.revokeObjectURL(objectUrl);
      resolve({ thumbnail, duration: video.duration });
    });

    video.addEventListener('error', () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Failed to load video: ${video.error?.message ?? 'unknown'}`));
    });
  });
}

/**
 * Format seconds as mm:ss string.
 */
export function formatDuration(secs: number): string {
  if (!isFinite(secs)) return '--:--';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
