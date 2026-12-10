import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Sparkles, Wand2 } from 'lucide-react';
import { ApiClientError, generateTextToVideo } from '../services/apiClient';
import { renderDemoSampleClip } from '../services/demoMediaGenerator';
import { saveMediaBlob } from '../services/storageService';
import {
  ApiCapabilities,
  AppSettings,
  AspectRatio,
  VideoClip,
  VideoStylePreset,
} from '../types/video';

interface AIGeneratorViewProps {
  capabilities: ApiCapabilities;
  settings: AppSettings;
  onAddClipToProject: (clip: VideoClip) => Promise<void>;
  onOpenEditor: () => void;
}

const STYLE_PRESETS: VideoStylePreset[] = [
  'Cinematic',
  'Realistic',
  '3D Animation',
  'Cartoon',
  'Anime',
  'Fantasy',
  'Professional',
];

export const AIGeneratorView: React.FC<AIGeneratorViewProps> = ({
  capabilities,
  settings,
  onAddClipToProject,
  onOpenEditor,
}) => {
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState<VideoStylePreset>('Cinematic');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(settings.defaultAspectRatio);
  const [durationSec, setDurationSec] = useState<number>(5);
  const [mode, setMode] = useState<'standard' | 'background'>('standard');
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const validatePrompt = (): string | null => {
    const clean = prompt.trim();
    if (clean.length < 3) return 'Please enter a descriptive prompt (at least 3 characters).';
    if (clean.length > 1000) return 'Prompt must be 1000 characters or fewer.';
    return null;
  };

  const handleGenerateLiveAI = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const validationError = validatePrompt();
    if (validationError) {
      setError(validationError);
      return;
    }

    if (!capabilities.liveVideoGeneration) {
      setError(
        'Real AI video generation requires a configured RUNWAYML_API_SECRET or REPLICATE_API_TOKEN on the backend server. Use "Generate Demo Sample" below to test the editor locally.'
      );
      return;
    }

    setLoading(true);
    setProgress(5);
    setStatusMsg('Connecting to AI video backend...');

    try {
      const provider =
        settings.preferredProvider === 'auto' ? undefined : settings.preferredProvider;
      const blob = await generateTextToVideo({
        baseUrl: settings.apiBaseUrl,
        prompt: prompt.trim(),
        style,
        aspectRatio,
        durationSec,
        provider,
        mode,
        onStatus: (msg, pct) => {
          setStatusMsg(msg);
          if (typeof pct === 'number') setProgress(pct);
        },
      });

      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaBlob(mediaId, blob);

      const newClip: VideoClip = {
        id: `clip_${Date.now()}`,
        title: `${mode === 'background' ? 'AI BG' : 'AI'}: ${prompt.trim().slice(0, 24)}`,
        sourceType: 'ai-live',
        mediaKind: 'video',
        mediaId,
        durationSec,
        trimStartSec: 0,
        trimEndSec: durationSec,
        speed: 1,
        effect: 'none',
        transitionIn: 'fade',
        prompt: prompt.trim(),
        style,
      };

      await onAddClipToProject(newClip);
      setSuccessMsg('AI video generated and added to your active project!');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Unexpected error generating video.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateDemoSample = async () => {
    setError(null);
    setSuccessMsg(null);

    const validationError = validatePrompt();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setProgress(0);
    setStatusMsg('Synthesizing local procedural DEMO sample (not AI)...');

    try {
      const blob = await renderDemoSampleClip({
        prompt: prompt.trim(),
        style,
        aspectRatio,
        durationSec,
        onProgress: (pct) => setProgress(pct),
      });

      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaBlob(mediaId, blob);

      const demoClip: VideoClip = {
        id: `clip_${Date.now()}`,
        title: `[DEMO] ${prompt.trim().slice(0, 22)}`,
        sourceType: 'demo-sample',
        mediaKind: 'video',
        mediaId,
        durationSec,
        trimStartSec: 0,
        trimEndSec: durationSec,
        speed: 1,
        effect: 'none',
        transitionIn: 'fade',
        prompt: prompt.trim(),
        style,
      };

      await onAddClipToProject(demoClip);
      setSuccessMsg(
        'Demo sample clip created locally and added to your project timeline. (Labeled DEMO — connect an API key in Settings for real AI video.)'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not render demo clip.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold">AI Video Generator</h2>
        <p className="text-sm text-slate-400 mt-1">
          Generate short scenes or looping AI backgrounds using style presets.
        </p>
      </div>

      <form
        onSubmit={handleGenerateLiveAI}
        className="space-y-5 rounded-2xl border border-white/10 bg-surface-900 p-5 md:p-6"
      >
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-950 border border-white/10">
          <button
            type="button"
            onClick={() => setMode('standard')}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              mode === 'standard' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Text-to-Video Scene
          </button>
          <button
            type="button"
            onClick={() => setMode('background')}
            className={`py-2 rounded-lg text-xs font-semibold transition ${
              mode === 'background' ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            AI Generated Background
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">
            Video Prompt <span className="text-slate-500">({prompt.length}/1000)</span>
          </label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            maxLength={1000}
            placeholder={
              mode === 'background'
                ? 'e.g., Soft glowing aurora particles drifting over dark obsidian waves...'
                : 'e.g., Cinematic slow-motion tracking shot of a neon-lit Tokyo street in the rain...'
            }
            className="w-full rounded-xl bg-surface-950 border border-white/10 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-brand-500"
          />
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-slate-200">Style Preset</label>
          <div className="flex flex-wrap gap-2">
            {STYLE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setStyle(preset)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition ${
                  style === preset
                    ? 'bg-brand-500/20 border-brand-400 text-brand-200'
                    : 'bg-surface-950 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-200">Aspect Ratio</label>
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
              Clip Duration: {durationSec}s
            </label>
            <input
              type="range"
              min={4}
              max={10}
              step={1}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full accent-brand-500 mt-2"
            />
          </div>
        </div>

        {loading && (
          <div className="rounded-xl bg-surface-950 border border-brand-500/30 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 text-brand-300 font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                {statusMsg}
              </span>
              <span className="text-slate-400">{progress}%</span>
            </div>
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-brand-500 to-fuchsia-500 transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 text-xs text-rose-200 flex items-start gap-2.5">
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
              className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 font-semibold text-emerald-100"
            >
              Open Editor
            </button>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-1">
          <button
            type="submit"
            disabled={loading}
            className={`flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold transition ${
              capabilities.liveVideoGeneration
                ? 'bg-gradient-to-r from-brand-500 to-fuchsia-500 text-white hover:opacity-95'
                : 'bg-white/10 text-slate-300 border border-white/10 hover:bg-white/15'
            } disabled:opacity-50`}
          >
            <Sparkles className="w-4 h-4" />
            {capabilities.liveVideoGeneration
              ? 'Generate Real AI Video'
              : 'Generate Real AI Video (Requires API Key)'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleGenerateDemoSample}
            className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-sm font-semibold bg-amber-500/15 border border-amber-500/35 text-amber-200 hover:bg-amber-500/25 transition disabled:opacity-50"
          >
            <Wand2 className="w-4 h-4" />
            Generate Demo Sample (Local)
          </button>
        </div>
      </form>
    </div>
  );
};
