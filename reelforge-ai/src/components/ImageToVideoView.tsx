import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Loader2, Play, Sparkles } from 'lucide-react';
import { ApiClientError, generateImageToVideo } from '../services/apiClient';
import { renderAnimatedPhotoClip } from '../services/demoMediaGenerator';
import { saveMediaBlob } from '../services/storageService';
import {
  ApiCapabilities,
  AppSettings,
  AspectRatio,
  PhotoMotionPreset,
  VideoClip,
} from '../types/video';

interface ImageToVideoViewProps {
  capabilities: ApiCapabilities;
  settings: AppSettings;
  onAddClipToProject: (clip: VideoClip) => Promise<void>;
  onOpenEditor: () => void;
}

const MOTION_PRESETS: Array<{ id: PhotoMotionPreset; label: string }> = [
  { id: 'zoom-in', label: 'Slow Zoom In' },
  { id: 'zoom-out', label: 'Dolly Zoom Out' },
  { id: 'pan-left', label: 'Cinematic Pan Left' },
  { id: 'pan-right', label: 'Cinematic Pan Right' },
];

export const ImageToVideoView: React.FC<ImageToVideoViewProps> = ({
  capabilities,
  settings,
  onAddClipToProject,
  onOpenEditor,
}) => {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('Gentle atmospheric motion, subtle camera glide');
  const [motionPreset, setMotionPreset] = useState<PhotoMotionPreset>('zoom-in');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(settings.defaultAspectRatio);
  const [durationSec, setDurationSec] = useState<number>(5);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('Image size must be 10 MB or smaller.');
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    });

  const handleLocalAnimate = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!imageFile) {
      setError('Please upload an image first.');
      return;
    }

    setLoading(true);
    setProgress(0);
    setStatusMsg('Rendering Ken Burns photo animation locally...');
    try {
      const blob = await renderAnimatedPhotoClip({
        imageFile,
        motionPreset,
        aspectRatio,
        durationSec,
        onProgress: setProgress,
      });

      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaBlob(mediaId, blob);

      await onAddClipToProject({
        id: `clip_${Date.now()}`,
        title: `Photo: ${imageFile.name.slice(0, 20)}`,
        sourceType: 'photo-animated',
        mediaKind: 'video',
        mediaId,
        durationSec,
        trimStartSec: 0,
        trimEndSec: durationSec,
        speed: 1,
        effect: 'none',
        transitionIn: 'fade',
        motionPreset,
      });

      setSuccessMsg('Photo animated into a video clip and added to your Editor!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to animate photo.');
    } finally {
      setLoading(false);
    }
  };

  const handleAiAnimate = async () => {
    setError(null);
    setSuccessMsg(null);
    if (!imageFile) {
      setError('Please upload an image first.');
      return;
    }
    if (!capabilities.liveVideoGeneration) {
      setError(
        'Live AI Image-to-Video requires RUNWAYML_API_SECRET or REPLICATE_API_TOKEN on the server. Use "Animate Locally (Ken Burns)" right now with zero API key!'
      );
      return;
    }

    setLoading(true);
    setProgress(5);
    setStatusMsg('Sending photo to AI video engine...');
    try {
      const imageDataUrl = await fileToDataUrl(imageFile);
      const blob = await generateImageToVideo({
        baseUrl: settings.apiBaseUrl,
        imageDataUrl,
        prompt,
        motionPreset,
        aspectRatio,
        durationSec,
        provider: settings.preferredProvider === 'auto' ? undefined : settings.preferredProvider,
        onStatus: (msg, pct) => {
          setStatusMsg(msg);
          if (typeof pct === 'number') setProgress(pct);
        },
      });

      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaBlob(mediaId, blob);

      await onAddClipToProject({
        id: `clip_${Date.now()}`,
        title: `AI Photo: ${imageFile.name.slice(0, 18)}`,
        sourceType: 'ai-live',
        mediaKind: 'video',
        mediaId,
        durationSec,
        trimStartSec: 0,
        trimEndSec: durationSec,
        speed: 1,
        effect: 'none',
        transitionIn: 'fade',
        motionPreset,
        prompt,
      });

      setSuccessMsg('AI Image-to-Video clip generated and added to your project!');
    } catch (err) {
      if (err instanceof ApiClientError) setError(err.message);
      else setError(err instanceof Error ? err.message : 'AI image animation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold">Image to Video & Photo Animation</h2>
        <p className="text-sm text-slate-400 mt-1">
          Upload a photo to animate it with AI (when connected) or instant local Ken Burns camera motion.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-surface-900 p-5 md:p-6 space-y-5">
        <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-white/15 hover:border-brand-400/60 bg-surface-950 p-6 text-center transition">
          <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
          {previewUrl ? (
            <div className="space-y-3">
              <img
                src={previewUrl}
                alt="Uploaded preview"
                className="max-h-64 mx-auto rounded-xl object-contain"
              />
              <p className="text-xs text-slate-400">Tap to replace image ({imageFile?.name})</p>
            </div>
          ) : (
            <div className="space-y-2 py-4">
              <ImagePlus className="w-10 h-10 text-brand-400 mx-auto" />
              <p className="text-sm font-medium">Tap to upload a photo (PNG, JPG, WebP)</p>
              <p className="text-xs text-slate-500">Max 10 MB</p>
            </div>
          )}
        </label>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Camera Motion Preset</label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {MOTION_PRESETS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMotionPreset(m.id)}
                className={`px-3 py-2 rounded-xl text-xs font-medium border transition ${
                  motionPreset === m.id
                    ? 'bg-brand-500/20 border-brand-400 text-white'
                    : 'bg-surface-950 border-white/10 text-slate-300'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">
            AI Motion Description <span className="text-slate-500">(used in Live AI mode)</span>
          </label>
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={500}
            className="w-full rounded-xl bg-surface-950 border border-white/10 px-4 py-2.5 text-sm text-white focus:outline-none focus:border-brand-500"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">Output Ratio</label>
            <div className="grid grid-cols-3 gap-2">
              {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => setAspectRatio(ar)}
                  className={`py-2 rounded-xl text-xs font-semibold border transition ${
                    aspectRatio === ar
                      ? 'bg-brand-500/20 border-brand-400 text-white'
                      : 'bg-surface-950 border-white/10 text-slate-400'
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">
              Duration: {durationSec}s
            </label>
            <input
              type="range"
              min={3}
              max={10}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full accent-brand-500 mt-2"
            />
          </div>
        </div>

        {loading && (
          <div className="rounded-xl bg-surface-950 border border-brand-500/30 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-brand-300">
                <Loader2 className="w-4 h-4 animate-spin" />
                {statusMsg}
              </span>
              <span>{progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brand-500 to-cyan-400 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 text-xs text-emerald-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              {successMsg}
            </span>
            <button
              type="button"
              onClick={onOpenEditor}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500/20 font-semibold"
            >
              Open Editor
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleLocalAnimate}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-sm font-semibold hover:opacity-95 transition disabled:opacity-50"
          >
            <Play className="w-4 h-4" />
            Animate Locally (Ken Burns)
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={handleAiAnimate}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-white/10 border border-white/10 hover:bg-white/15 text-sm font-semibold transition disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {capabilities.liveVideoGeneration ? 'AI Animate Image' : 'AI Animate (Needs API Key)'}
          </button>
        </div>
      </div>
    </div>
  );
};
