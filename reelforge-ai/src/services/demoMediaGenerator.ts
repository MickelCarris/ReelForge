import { AspectRatio, PhotoMotionPreset, VideoStylePreset } from '../types/video';

export function getDimensions(aspectRatio: AspectRatio, scale: 'preview' | '720p' | '1080p') {
  const base = scale === '1080p' ? 1080 : scale === '720p' ? 720 : 540;
  if (aspectRatio === '9:16') return { width: base, height: Math.round((base * 16) / 9) };
  if (aspectRatio === '16:9') return { width: Math.round((base * 16) / 9), height: base };
  return { width: base, height: base };
}

function getStylePalette(style: VideoStylePreset): [string, string, string] {
  switch (style) {
    case 'Anime':
      return ['#1a0b2e', '#7b2cbf', '#ff6d00'];
    case 'Fantasy':
      return ['#0f172a', '#0ea5e9', '#a855f7'];
    case 'Cartoon':
      return ['#1d3557', '#e63946', '#ffb703'];
    case '3D Animation':
      return ['#10002b', '#3c096c', '#00f5d4'];
    case 'Realistic':
    case 'Professional':
      return ['#090d16', '#1e293b', '#38bdf8'];
    case 'Cinematic':
    default:
      return ['#09090b', '#7c2d12', '#f59e0b'];
  }
}

export async function renderDemoSampleClip(params: {
  prompt: string;
  style: VideoStylePreset;
  aspectRatio: AspectRatio;
  durationSec: number;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const { width, height } = getDimensions(params.aspectRatio, 'preview');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable.');

  const palette = getStylePalette(params.style);
  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalMs = Math.max(2000, params.durationSec * 1000);
  const startedAt = performance.now();

  return new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Failed to record demo sample clip.'));
    recorder.start(100);

    const drawFrame = (now: number) => {
      const elapsed = now - startedAt;
      const t = Math.min(1, elapsed / totalMs);
      params.onProgress?.(Math.round(t * 100));

      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, palette[0]);
      grad.addColorStop(0.5 + 0.2 * Math.sin(t * Math.PI * 2), palette[1]);
      grad.addColorStop(1, palette[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 6; i++) {
        const angle = t * Math.PI * 2 + i * 1.1;
        const x = width * (0.5 + 0.32 * Math.cos(angle));
        const y = height * (0.5 + 0.32 * Math.sin(angle * 0.8));
        const radius = width * (0.14 + 0.04 * Math.sin(t * 6 + i));
        const orb = ctx.createRadialGradient(x, y, 4, x, y, radius);
        orb.addColorStop(0, 'rgba(255,255,255,0.28)');
        orb.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(20, 20, width - 40, 56);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`DEMO SAMPLE (${params.style}) • LOCAL RENDER`, 34, 54);

      ctx.fillStyle = '#ffffff';
      ctx.font = '600 22px sans-serif';
      const snippet = params.prompt.slice(0, 44) + (params.prompt.length > 44 ? '...' : '');
      ctx.fillText(snippet, 28, height - 48);

      if (elapsed < totalMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(drawFrame);
  });
}

export async function renderAnimatedPhotoClip(params: {
  imageFile: Blob;
  motionPreset: PhotoMotionPreset;
  aspectRatio: AspectRatio;
  durationSec: number;
  onProgress?: (pct: number) => void;
}): Promise<Blob> {
  const { width, height } = getDimensions(params.aspectRatio, '720p');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is unavailable.');

  const bitmap = await createImageBitmap(params.imageFile);
  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const totalMs = Math.max(2000, params.durationSec * 1000);
  const startedAt = performance.now();

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      bitmap.close();
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      bitmap.close();
      reject(new Error('Failed to render animated photo clip.'));
    };

    recorder.start(100);

    const renderFrame = (now: number) => {
      const elapsed = now - startedAt;
      const t = Math.min(1, elapsed / totalMs);
      params.onProgress?.(Math.round(t * 100));

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, height);

      const baseScale = Math.max(width / bitmap.width, height / bitmap.height);
      let zoom = 1;
      let panX = 0;
      let panY = 0;

      switch (params.motionPreset) {
        case 'zoom-in':
          zoom = 1 + 0.18 * t;
          break;
        case 'zoom-out':
          zoom = 1.18 - 0.18 * t;
          break;
        case 'pan-left':
          zoom = 1.15;
          panX = (0.5 - t) * width * 0.12;
          break;
        case 'pan-right':
          zoom = 1.15;
          panX = (t - 0.5) * width * 0.12;
          break;
      }

      const drawW = bitmap.width * baseScale * zoom;
      const drawH = bitmap.height * baseScale * zoom;
      const drawX = (width - drawW) / 2 + panX;
      const drawY = (height - drawH) / 2 + panY;

      ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);

      if (elapsed < totalMs) {
        requestAnimationFrame(renderFrame);
      } else {
        recorder.stop();
      }
    };

    requestAnimationFrame(renderFrame);
  });
}
