import { ApiCapabilities, AspectRatio, VideoStylePreset } from '../types/video';

export class ApiClientError extends Error {
  code?: string;
  status?: number;
  constructor(message: string, status?: number, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.trim().replace(/\/+$/, '');
}

export async function fetchCapabilities(baseUrl: string): Promise<ApiCapabilities> {
  const base = normalizeBaseUrl(baseUrl);
  try {
    const res = await fetch(`${base}/api/capabilities`);
    if (!res.ok) {
      return { reachable: false, liveVideoGeneration: false, videoProviders: [], ttsEnabled: false };
    }
    const data = (await res.json()) as Omit<ApiCapabilities, 'reachable'>;
    return { reachable: true, ...data };
  } catch {
    return { reachable: false, liveVideoGeneration: false, videoProviders: [], ttsEnabled: false };
  }
}

export async function generateTextToVideo(params: {
  baseUrl: string;
  prompt: string;
  style: VideoStylePreset;
  aspectRatio: AspectRatio;
  durationSec: number;
  provider?: 'runway' | 'replicate';
  mode?: 'standard' | 'background';
  onStatus?: (message: string, progress?: number) => void;
}): Promise<Blob> {
  const base = normalizeBaseUrl(params.baseUrl);
  params.onStatus?.('Submitting job to AI video server...', 10);

  const startRes = await fetch(`${base}/api/ai/text-to-video`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: params.prompt,
      style: params.style,
      aspectRatio: params.aspectRatio,
      durationSec: params.durationSec,
      provider: params.provider,
      mode: params.mode,
    }),
  });

  const startData = (await startRes.json()) as {
    provider?: 'runway' | 'replicate';
    jobId?: string;
    error?: string;
    code?: string;
  };

  if (!startRes.ok || !startData.jobId || !startData.provider) {
    throw new ApiClientError(
      startData.error || 'Failed to start AI video generation.',
      startRes.status,
      startData.code
    );
  }

  return pollAndDownloadVideo(base, startData.provider, startData.jobId, params.onStatus);
}

export async function generateImageToVideo(params: {
  baseUrl: string;
  imageDataUrl: string;
  prompt: string;
  motionPreset: string;
  aspectRatio: AspectRatio;
  durationSec: number;
  provider?: 'runway' | 'replicate';
  onStatus?: (message: string, progress?: number) => void;
}): Promise<Blob> {
  const base = normalizeBaseUrl(params.baseUrl);
  params.onStatus?.('Uploading frame and starting AI animation...', 10);

  const startRes = await fetch(`${base}/api/ai/image-to-video`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageDataUrl: params.imageDataUrl,
      prompt: params.prompt,
      motionPreset: params.motionPreset,
      aspectRatio: params.aspectRatio,
      durationSec: params.durationSec,
      provider: params.provider,
    }),
  });

  const startData = (await startRes.json()) as {
    provider?: 'runway' | 'replicate';
    jobId?: string;
    error?: string;
    code?: string;
  };

  if (!startRes.ok || !startData.jobId || !startData.provider) {
    throw new ApiClientError(
      startData.error || 'Failed to start AI image-to-video job.',
      startRes.status,
      startData.code
    );
  }

  return pollAndDownloadVideo(base, startData.provider, startData.jobId, params.onStatus);
}

async function pollAndDownloadVideo(
  base: string,
  provider: 'runway' | 'replicate',
  jobId: string,
  onStatus?: (message: string, progress?: number) => void
): Promise<Blob> {
  const maxAttempts = 90;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    await new Promise((r) => setTimeout(r, 3000));
    const pollRes = await fetch(`${base}/api/ai/jobs/${provider}/${jobId}`);
    const pollData = (await pollRes.json()) as {
      status?: 'processing' | 'succeeded' | 'failed';
      progress?: number;
      videoUrl?: string | null;
      error?: string | null;
    };

    if (!pollRes.ok) {
      throw new ApiClientError(pollData.error || 'Failed to check job status.', pollRes.status);
    }

    if (pollData.status === 'failed') {
      throw new ApiClientError(pollData.error || 'AI provider failed to generate the video.');
    }

    if (pollData.status === 'succeeded' && pollData.videoUrl) {
      onStatus?.('Downloading generated video via secure proxy...', 95);
      const mediaRes = await fetch(
        `${base}/api/media-proxy?url=${encodeURIComponent(pollData.videoUrl)}`
      );
      if (!mediaRes.ok) {
        throw new ApiClientError('Video finished but could not be downloaded.');
      }
      return await mediaRes.blob();
    }

    const fallbackProgress = Math.min(90, 15 + attempt * 2);
    onStatus?.(
      `Rendering on ${provider === 'runway' ? 'Runway' : 'Replicate'}...`,
      pollData.progress ?? fallbackProgress
    );
  }

  throw new ApiClientError('Video generation timed out. Check your provider dashboard.');
}

export async function generateAiTtsVoiceover(
  baseUrl: string,
  text: string,
  voice = 'alloy'
): Promise<Blob> {
  const base = normalizeBaseUrl(baseUrl);
  const res = await fetch(`${base}/api/ai/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });

  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
    throw new ApiClientError(err.error || 'AI TTS request failed.', res.status, err.code);
  }

  return await res.blob();
}
