import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';

const app = express();
const PORT = Number(process.env.PORT || 8787);

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,capacitor://localhost,https://localhost')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
        callback(null, true);
      } else {
        callback(new Error('CORS origin not allowed'));
      }
    },
  })
);

app.use(express.json({ limit: '15mb' }));

type ProviderName = 'runway' | 'replicate';

interface TextToVideoBody {
  prompt?: string;
  style?: string;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  durationSec?: number;
  provider?: ProviderName;
  mode?: 'standard' | 'background';
}

interface ImageToVideoBody {
  imageDataUrl?: string;
  prompt?: string;
  motionPreset?: string;
  aspectRatio?: '9:16' | '16:9' | '1:1';
  durationSec?: number;
  provider?: ProviderName;
}

const VALID_ASPECT_RATIOS = new Set(['9:16', '16:9', '1:1']);
const VALID_STYLES = new Set([
  'Cinematic',
  'Realistic',
  '3D Animation',
  'Cartoon',
  'Anime',
  'Fantasy',
  'Professional',
]);

const TRUSTED_MEDIA_HOSTS = [
  'replicate.delivery',
  'pbxt.replicate.delivery',
  'cloudfront.net',
  'runwayml.com',
  'storage.googleapis.com',
];

function getConfiguredProviders(): ProviderName[] {
  const providers: ProviderName[] = [];
  if (process.env.RUNWAYML_API_SECRET?.trim()) providers.push('runway');
  if (process.env.REPLICATE_API_TOKEN?.trim()) providers.push('replicate');
  return providers;
}

function pickProvider(requested?: ProviderName): ProviderName | null {
  const configured = getConfiguredProviders();
  if (configured.length === 0) return null;
  if (requested && configured.includes(requested)) return requested;
  return configured[0];
}

function mapRunwayRatio(aspectRatio: '9:16' | '16:9' | '1:1'): string {
  switch (aspectRatio) {
    case '9:16':
      return '720:1280';
    case '1:1':
      return '960:960';
    case '16:9':
    default:
      return '1280:720';
  }
}

function buildStyledPrompt(prompt: string, style: string, mode?: 'standard' | 'background'): string {
  const clean = prompt.trim();
  if (mode === 'background') {
    return `${clean}. Seamless looping atmospheric background video, ${style} visual style, clean composition without text overlays.`;
  }
  return `${clean}. ${style} visual style, crisp lighting, smooth cinematic motion, high detail.`;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/capabilities', (_req: Request, res: Response) => {
  const videoProviders = getConfiguredProviders();
  res.json({
    liveVideoGeneration: videoProviders.length > 0,
    videoProviders,
    ttsEnabled: Boolean(process.env.OPENAI_API_KEY?.trim()),
    models: {
      runwayT2V: process.env.RUNWAY_T2V_MODEL || 'gen4_turbo',
      runwayI2V: process.env.RUNWAY_I2V_MODEL || 'gen4_turbo',
      replicateT2V: process.env.REPLICATE_T2V_MODEL || 'google/veo-3.1-fast',
      replicateI2V: process.env.REPLICATE_I2V_MODEL || 'wan-video/wan-2.7-i2v',
    },
  });
});

app.post('/api/ai/text-to-video', async (req: Request, res: Response) => {
  try {
    const body = req.body as TextToVideoBody;
    const prompt = body.prompt?.trim() || '';
    const style = body.style && VALID_STYLES.has(body.style) ? body.style : 'Cinematic';
    const aspectRatio =
      body.aspectRatio && VALID_ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16';
    const durationSec = Math.min(10, Math.max(4, Number(body.durationSec || 5)));

    if (prompt.length < 3 || prompt.length > 1000) {
      res.status(400).json({ error: 'Prompt must be between 3 and 1000 characters.' });
      return;
    }

    const provider = pickProvider(body.provider);
    if (!provider) {
      res.status(503).json({
        code: 'PROVIDER_NOT_CONFIGURED',
        error:
          'No AI video provider API key is configured on the server. Add RUNWAYML_API_SECRET or REPLICATE_API_TOKEN to .env.',
      });
      return;
    }

    const enhancedPrompt = buildStyledPrompt(prompt, style, body.mode);

    if (provider === 'runway') {
      const response = await fetch('https://api.dev.runwayml.com/v1/text_to_video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RUNWAYML_API_SECRET}`,
          'Content-Type': 'application/json',
          'X-Runway-Version': '2024-11-06',
        },
        body: JSON.stringify({
          model: process.env.RUNWAY_T2V_MODEL || 'gen4_turbo',
          promptText: enhancedPrompt,
          ratio: mapRunwayRatio(aspectRatio),
          duration: durationSec >= 8 ? 10 : 5,
        }),
      });

      const data = (await response.json()) as { id?: string; error?: string; message?: string };
      if (!response.ok || !data.id) {
        res.status(response.status || 502).json({
          error: data.error || data.message || 'Runway API rejected the text-to-video request.',
        });
        return;
      }

      res.status(202).json({ provider: 'runway', jobId: data.id, status: 'queued' });
      return;
    }

    const replicateModel = process.env.REPLICATE_T2V_MODEL || 'google/veo-3.1-fast';
    const response = await fetch(
      `https://api.replicate.com/v1/models/${replicateModel}/predictions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input: {
            prompt: enhancedPrompt,
            aspect_ratio: aspectRatio,
            duration: durationSec,
          },
        }),
      }
    );

    const data = (await response.json()) as { id?: string; detail?: string; error?: string };
    if (!response.ok || !data.id) {
      res.status(response.status || 502).json({
        error: data.detail || data.error || 'Replicate API rejected the text-to-video request.',
      });
      return;
    }

    res.status(202).json({ provider: 'replicate', jobId: data.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unexpected server error during video generation.',
    });
  }
});

app.post('/api/ai/image-to-video', async (req: Request, res: Response) => {
  try {
    const body = req.body as ImageToVideoBody;
    const imageDataUrl = body.imageDataUrl?.trim() || '';
    const prompt = (body.prompt?.trim() || 'Smooth natural camera movement').slice(0, 800);
    const motionPreset = body.motionPreset?.trim() || 'Subtle cinematic pan';
    const aspectRatio =
      body.aspectRatio && VALID_ASPECT_RATIOS.has(body.aspectRatio) ? body.aspectRatio : '9:16';
    const durationSec = Math.min(10, Math.max(4, Number(body.durationSec || 5)));

    if (!imageDataUrl.startsWith('data:image/') && !imageDataUrl.startsWith('https://')) {
      res.status(400).json({ error: 'A valid image upload (data URI) or HTTPS URL is required.' });
      return;
    }

    const provider = pickProvider(body.provider);
    if (!provider) {
      res.status(503).json({
        code: 'PROVIDER_NOT_CONFIGURED',
        error:
          'No AI video provider API key is configured on the server. Add RUNWAYML_API_SECRET or REPLICATE_API_TOKEN to .env, or use Local Photo Animation.',
      });
      return;
    }

    const combinedPrompt = `${prompt}. Camera motion: ${motionPreset}. Smooth, coherent frames.`;

    if (provider === 'runway') {
      const response = await fetch('https://api.dev.runwayml.com/v1/image_to_video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RUNWAYML_API_SECRET}`,
          'Content-Type': 'application/json',
          'X-Runway-Version': '2024-11-06',
        },
        body: JSON.stringify({
          model: process.env.RUNWAY_I2V_MODEL || 'gen4_turbo',
          promptImage: imageDataUrl,
          promptText: combinedPrompt,
          ratio: mapRunwayRatio(aspectRatio),
          duration: durationSec >= 8 ? 10 : 5,
        }),
      });

      const data = (await response.json()) as { id?: string; error?: string; message?: string };
      if (!response.ok || !data.id) {
        res.status(response.status || 502).json({
          error: data.error || data.message || 'Runway API rejected the image-to-video request.',
        });
        return;
      }

      res.status(202).json({ provider: 'runway', jobId: data.id, status: 'queued' });
      return;
    }

    const replicateModel = process.env.REPLICATE_I2V_MODEL || 'wan-video/wan-2.7-i2v';
    const response = await fetch(
      `https://api.replicate.com/v1/models/${replicateModel}/predictions`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input: {
            image: imageDataUrl,
            prompt: combinedPrompt,
            aspect_ratio: aspectRatio,
          },
        }),
      }
    );

    const data = (await response.json()) as { id?: string; detail?: string; error?: string };
    if (!response.ok || !data.id) {
      res.status(response.status || 502).json({
        error: data.detail || data.error || 'Replicate API rejected the image-to-video request.',
      });
      return;
    }

    res.status(202).json({ provider: 'replicate', jobId: data.id, status: 'queued' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unexpected server error during image animation.',
    });
  }
});

app.get('/api/ai/jobs/:provider/:jobId', async (req: Request, res: Response) => {
  try {
    const provider = req.params.provider as ProviderName;
    const jobId = req.params.jobId;

    if (!jobId || !/^[a-zA-Z0-9_-]+$/.test(jobId)) {
      res.status(400).json({ error: 'Invalid job ID.' });
      return;
    }

    if (provider === 'runway') {
      if (!process.env.RUNWAYML_API_SECRET) {
        res.status(503).json({ error: 'Runway API key not configured.' });
        return;
      }

      const response = await fetch(`https://api.dev.runwayml.com/v1/tasks/${jobId}`, {
        headers: {
          Authorization: `Bearer ${process.env.RUNWAYML_API_SECRET}`,
          'X-Runway-Version': '2024-11-06',
        },
      });

      const task = (await response.json()) as {
        status?: string;
        progress?: number;
        output?: string[];
        failure?: string;
      };

      if (!response.ok) {
        res.status(response.status).json({ error: task.failure || 'Failed to poll Runway task.' });
        return;
      }

      const normalizedStatus =
        task.status === 'SUCCEEDED'
          ? 'succeeded'
          : task.status === 'FAILED' || task.status === 'CANCELLED'
            ? 'failed'
            : 'processing';

      res.json({
        status: normalizedStatus,
        progress: typeof task.progress === 'number' ? Math.round(task.progress * 100) : undefined,
        videoUrl: task.output?.[0] || null,
        error: task.failure || null,
      });
      return;
    }

    if (provider === 'replicate') {
      if (!process.env.REPLICATE_API_TOKEN) {
        res.status(503).json({ error: 'Replicate API key not configured.' });
        return;
      }

      const response = await fetch(`https://api.replicate.com/v1/predictions/${jobId}`, {
        headers: {
          Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
        },
      });

      const pred = (await response.json()) as {
        status?: string;
        output?: string | string[];
        error?: string;
      };

      if (!response.ok) {
        res.status(response.status).json({ error: pred.error || 'Failed to poll Replicate prediction.' });
        return;
      }

      const outputUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
      const normalizedStatus =
        pred.status === 'succeeded'
          ? 'succeeded'
          : pred.status === 'failed' || pred.status === 'canceled'
            ? 'failed'
            : 'processing';

      res.json({
        status: normalizedStatus,
        videoUrl: outputUrl || null,
        error: pred.error || null,
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported provider.' });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to check job status.',
    });
  }
});

app.post('/api/ai/tts', async (req: Request, res: Response) => {
  try {
    if (!process.env.OPENAI_API_KEY?.trim()) {
      res.status(503).json({
        code: 'TTS_NOT_CONFIGURED',
        error: 'OPENAI_API_KEY is not configured. Use the built-in Microphone Voiceover Recorder.',
      });
      return;
    }

    const { text, voice } = req.body as { text?: string; voice?: string };
    const cleanText = text?.trim() || '';
    if (cleanText.length < 2 || cleanText.length > 1000) {
      res.status(400).json({ error: 'Voiceover text must be between 2 and 1000 characters.' });
      return;
    }

    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini-tts',
        voice: voice || 'alloy',
        input: cleanText,
        response_format: 'mp3',
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(response.status).json({ error: errText || 'TTS generation failed.' });
      return;
    }

    const arrayBuffer = await response.arrayBuffer();
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'TTS server error.',
    });
  }
});

app.get('/api/media-proxy', async (req: Request, res: Response) => {
  try {
    const rawUrl = String(req.query.url || '');
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      res.status(400).json({ error: 'Only HTTPS URLs are permitted.' });
      return;
    }

    const isTrusted = TRUSTED_MEDIA_HOSTS.some(
      (host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`)
    );
    if (!isTrusted) {
      res.status(403).json({ error: 'Media host is not on the trusted CDN allowlist.' });
      return;
    }

    const upstream = await fetch(parsed.toString());
    if (!upstream.ok) {
      res.status(upstream.status).json({ error: 'Failed to fetch upstream media.' });
      return;
    }

    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    const buf = Buffer.from(await upstream.arrayBuffer());
    res.send(buf);
  } catch {
    res.status(400).json({ error: 'Invalid media proxy request.' });
  }
});

app.listen(PORT, () => {
  console.log(`ReelForge AI backend running on http://localhost:${PORT}`);
});
