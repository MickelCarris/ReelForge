import { ExportResolution, VideoClip, VideoProject, VisualEffect } from '../types/video';
import { getDimensions } from './demoMediaGenerator';
import { synthesizeMusicTrack } from './proceduralAudio';
import { getMediaBlob } from './storageService';

export function getCanvasFilter(effect: VisualEffect): string {
  switch (effect) {
    case 'cinematic':
      return 'contrast(1.16) saturate(1.18) brightness(0.96)';
    case 'neon':
      return 'contrast(1.25) saturate(1.75) hue-rotate(15deg)';
    case 'vintage':
      return 'sepia(0.5) contrast(0.95) brightness(1.04)';
    case 'bw':
      return 'grayscale(1) contrast(1.2)';
    case 'warm':
      return 'sepia(0.25) saturate(1.3) brightness(1.05)';
    case 'none':
    default:
      return 'none';
  }
}

export function getClipEffectiveDuration(clip: VideoClip): number {
  const rawSpan = Math.max(0.5, clip.trimEndSec - clip.trimStartSec);
  return rawSpan / Math.max(0.25, clip.speed);
}

export function getProjectTotalDuration(project: VideoProject): number {
  return project.clips.reduce((acc, c) => acc + getClipEffectiveDuration(c), 0);
}

export async function exportProjectVideo(params: {
  project: VideoProject;
  resolution: ExportResolution;
  onProgress: (pct: number, stage: string) => void;
}): Promise<{ blob: Blob; mimeType: string; extension: string }> {
  const { project, resolution, onProgress } = params;
  if (project.clips.length === 0) {
    throw new Error('Add at least one clip before exporting.');
  }

  onProgress(2, 'Loading project media...');
  const { width, height } = getDimensions(project.aspectRatio, resolution);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  const audioCtx = new AudioContext();
  const dest = audioCtx.createMediaStreamDestination();
  const activeAudioNodes: AudioBufferSourceNode[] = [];

  const totalDurationSec = getProjectTotalDuration(project);

  if (project.audio.musicPreset !== 'none') {
    onProgress(8, 'Preparing background music track...');
    let musicBlob: Blob | null = null;
    if (project.audio.musicPreset === 'custom' && project.audio.customMusicMediaId) {
      musicBlob = await getMediaBlob(project.audio.customMusicMediaId);
    } else if (project.audio.musicPreset !== 'custom') {
      musicBlob = await synthesizeMusicTrack(
        project.audio.musicPreset,
        Math.ceil(totalDurationSec) + 2
      );
    }

    if (musicBlob) {
      const arr = await musicBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arr);
      const src = audioCtx.createBufferSource();
      src.buffer = decoded;
      src.loop = true;
      const gain = audioCtx.createGain();
      gain.gain.value = project.audio.musicVolume;
      src.connect(gain);
      gain.connect(dest);
      src.start(0);
      activeAudioNodes.push(src);
    }
  }

  if (project.audio.voiceoverMediaId) {
    const voBlob = await getMediaBlob(project.audio.voiceoverMediaId);
    if (voBlob) {
      const arr = await voBlob.arrayBuffer();
      const decoded = await audioCtx.decodeAudioData(arr);
      const src = audioCtx.createBufferSource();
      src.buffer = decoded;
      const gain = audioCtx.createGain();
      gain.gain.value = project.audio.voiceoverVolume;
      src.connect(gain);
      gain.connect(dest);
      src.start(0);
      activeAudioNodes.push(src);
    }
  }

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const preferredMimes = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const extension = mimeType.includes('mp4') ? 'mp4' : 'webm';
  const bitrate = resolution === '1080p' ? 6_000_000 : 3_500_000;

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: bitrate,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  recorder.start(150);

  let timelineCursor = 0;

  try {
    for (let idx = 0; idx < project.clips.length; idx++) {
      const clip = project.clips[idx];
      const blob = await getMediaBlob(clip.mediaId);
      if (!blob) continue;

      const clipEffectiveDur = getClipEffectiveDuration(clip);
      const clipUrl = URL.createObjectURL(blob);

      try {
        if (clip.mediaKind === 'image') {
          const bmp = await createImageBitmap(blob);
          await renderTimedClipFrames({
            durationSec: clipEffectiveDur,
            onFrame: (localRatio) => {
              const globalTime = timelineCursor + localRatio * clipEffectiveDur;
              drawClipFrame(ctx, bmp, width, height, clip, localRatio);
              drawSubtitles(ctx, project, globalTime, width, height);
              onProgress(
                Math.min(98, Math.round(15 + (globalTime / totalDurationSec) * 83)),
                `Rendering clip ${idx + 1} of ${project.clips.length}...`
              );
            },
          });
          bmp.close();
        } else {
          const video = document.createElement('video');
          video.src = clipUrl;
          video.muted = true;
          video.playsInline = true;
          await new Promise<void>((res, rej) => {
            video.onloadedmetadata = () => res();
            video.onerror = () => rej(new Error(`Could not decode clip "${clip.title}"`));
          });

          video.currentTime = clip.trimStartSec;
          video.playbackRate = clip.speed;
          await new Promise<void>((res) => {
            video.onseeked = () => res();
          });
          await video.play();

          await renderTimedClipFrames({
            durationSec: clipEffectiveDur,
            onFrame: (localRatio) => {
              const globalTime = timelineCursor + localRatio * clipEffectiveDur;
              drawClipFrame(ctx, video, width, height, clip, localRatio);
              drawSubtitles(ctx, project, globalTime, width, height);
              onProgress(
                Math.min(98, Math.round(15 + (globalTime / totalDurationSec) * 83)),
                `Rendering clip ${idx + 1} of ${project.clips.length}...`
              );
            },
          });
          video.pause();
        }
      } finally {
        URL.revokeObjectURL(clipUrl);
      }

      timelineCursor += clipEffectiveDur;
    }
  } finally {
    activeAudioNodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        // ignore already stopped
      }
    });
  }

  onProgress(99, 'Finalizing exported video file...');

  const exportedBlob = await new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.stop();
  });

  await audioCtx.close();
  onProgress(100, 'Export complete!');

  return { blob: exportedBlob, mimeType, extension };
}

function renderTimedClipFrames(params: {
  durationSec: number;
  onFrame: (localRatio: number) => void;
}): Promise<void> {
  const durationMs = Math.max(300, params.durationSec * 1000);
  const start = performance.now();
  return new Promise((resolve) => {
    const step = (now: number) => {
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / durationMs);
      params.onFrame(ratio);
      if (elapsed < durationMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

function drawClipFrame(
  ctx: CanvasRenderingContext2D,
  source: HTMLVideoElement | ImageBitmap,
  width: number,
  height: number,
  clip: VideoClip,
  localRatio: number
) {
  ctx.save();
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, width, height);

  const srcW = source instanceof HTMLVideoElement ? source.videoWidth || width : source.width;
  const srcH = source instanceof HTMLVideoElement ? source.videoHeight || height : source.height;
  const scale = Math.max(width / srcW, height / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  let drawX = (width - drawW) / 2;
  const drawY = (height - drawH) / 2;

  const tPhase = Math.min(1, localRatio / 0.18);
  if (clip.transitionIn === 'fade') {
    ctx.globalAlpha = tPhase;
  } else if (clip.transitionIn === 'slide-left') {
    drawX += (1 - tPhase) * width * 0.35;
  } else if (clip.transitionIn === 'zoom') {
    const z = 0.85 + 0.15 * tPhase;
    ctx.translate(width / 2, height / 2);
    ctx.scale(z, z);
    ctx.translate(-width / 2, -height / 2);
  }

  ctx.filter = getCanvasFilter(clip.effect);
  ctx.drawImage(source, drawX, drawY, drawW, drawH);
  ctx.restore();
}

function drawSubtitles(
  ctx: CanvasRenderingContext2D,
  project: VideoProject,
  globalTime: number,
  width: number,
  height: number
) {
  const active = project.subtitles.filter(
    (s) => globalTime >= s.startSec && globalTime <= s.endSec && s.text.trim().length > 0
  );
  if (active.length === 0) return;

  const sub = active[active.length - 1];
  ctx.save();
  const fontSize = Math.round(width * 0.052);
  ctx.font = `bold ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const y =
    sub.position === 'top' ? height * 0.14 : sub.position === 'center' ? height * 0.5 : height * 0.82;

  const metrics = ctx.measureText(sub.text);
  const padX = 24;
  const boxW = Math.min(width - 40, metrics.width + padX * 2);
  const boxH = fontSize * 1.65;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.beginPath();
  ctx.roundRect(width / 2 - boxW / 2, y - boxH / 2, boxW, boxH, 14);
  ctx.fill();

  ctx.fillStyle = sub.color || '#ffffff';
  ctx.fillText(sub.text, width / 2, y, width - 64);
  ctx.restore();
}
