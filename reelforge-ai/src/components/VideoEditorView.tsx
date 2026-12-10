import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Share2,
  Square,
  Trash2,
  Type,
  Upload,
  Wand2,
} from 'lucide-react';
import { generateAiTtsVoiceover } from '../services/apiClient';
import { synthesizeMusicTrack } from '../services/proceduralAudio';
import { getMediaBlob, saveMediaBlob } from '../services/storageService';
import {
  exportProjectVideo,
  getCanvasFilter,
  getClipEffectiveDuration,
  getProjectTotalDuration,
} from '../services/videoExporter';
import {
  ApiCapabilities,
  AppSettings,
  AspectRatio,
  ExportResolution,
  SubtitleItem,
  TransitionType,
  VideoClip,
  VideoProject,
  VisualEffect,
} from '../types/video';

interface VideoEditorViewProps {
  project: VideoProject;
  settings: AppSettings;
  capabilities: ApiCapabilities;
  onUpdateProject: (updated: VideoProject) => Promise<void>;
}

export const VideoEditorView: React.FC<VideoEditorViewProps> = ({
  project,
  settings,
  capabilities,
  onUpdateProject,
}) => {
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.clips[0]?.id || null
  );
  const [activeTab, setActiveTab] = useState<'clips' | 'text' | 'audio'>('clips');
  const [isPlaying, setIsPlaying] = useState(false);
  const [playClipIdx, setPlayClipIdx] = useState(0);
  const [previewTime, setPreviewTime] = useState(0);
  const [clipMediaUrls, setClipMediaUrls] = useState<Record<string, string>>({});

  const [isRecordingVo, setIsRecordingVo] = useState(false);
  const [ttsPrompt, setTtsPrompt] = useState('');
  const [ttsLoading, setTtsLoading] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<BlobPart[]>([]);

  const [newSubText, setNewSubText] = useState('');
  const [newSubStart, setNewSubStart] = useState(0);
  const [newSubEnd, setNewSubEnd] = useState(3);
  const [newSubPos, setNewSubPos] = useState<'top' | 'center' | 'bottom'>('bottom');
  const [newSubColor, setNewSubColor] = useState('#ffffff');

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportResolution, setExportResolution] = useState<ExportResolution>(
    settings.defaultResolution
  );
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStage, setExportStage] = useState('');
  const [exportedResult, setExportedResult] = useState<{
    url: string;
    blob: Blob;
    filename: string;
  } | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVoRef = useRef<HTMLAudioElement | null>(null);

  const totalDuration = useMemo(() => getProjectTotalDuration(project), [project]);

  useEffect(() => {
    if (project.clips.length === 0) {
      setSelectedClipId(null);
      return;
    }
    if (!selectedClipId || !project.clips.some((c) => c.id === selectedClipId)) {
      setSelectedClipId(project.clips[0].id);
    }
  }, [project.clips, selectedClipId]);

  useEffect(() => {
    let cancelled = false;
    const urls: Record<string, string> = {};

    (async () => {
      for (const clip of project.clips) {
        const blob = await getMediaBlob(clip.mediaId);
        if (blob && !cancelled) {
          urls[clip.id] = URL.createObjectURL(blob);
        }
      }
      if (!cancelled) {
        setClipMediaUrls((prev) => {
          Object.values(prev).forEach((u) => URL.revokeObjectURL(u));
          return urls;
        });
      } else {
        Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [project.clips]);

  useEffect(() => {
    let musicUrl = '';
    let voUrl = '';
    let active = true;

    (async () => {
      if (project.audio.musicPreset !== 'none') {
        let blob: Blob | null = null;
        if (project.audio.musicPreset === 'custom' && project.audio.customMusicMediaId) {
          blob = await getMediaBlob(project.audio.customMusicMediaId);
        } else if (project.audio.musicPreset !== 'custom') {
          blob = await synthesizeMusicTrack(project.audio.musicPreset, 16);
        }
        if (blob && active && previewAudioRef.current) {
          musicUrl = URL.createObjectURL(blob);
          previewAudioRef.current.src = musicUrl;
          previewAudioRef.current.volume = project.audio.musicVolume;
        }
      } else if (previewAudioRef.current) {
        previewAudioRef.current.removeAttribute('src');
      }

      if (project.audio.voiceoverMediaId) {
        const voBlob = await getMediaBlob(project.audio.voiceoverMediaId);
        if (voBlob && active && previewVoRef.current) {
          voUrl = URL.createObjectURL(voBlob);
          previewVoRef.current.src = voUrl;
          previewVoRef.current.volume = project.audio.voiceoverVolume;
        }
      } else if (previewVoRef.current) {
        previewVoRef.current.removeAttribute('src');
      }
    })();

    return () => {
      active = false;
      if (musicUrl) URL.revokeObjectURL(musicUrl);
      if (voUrl) URL.revokeObjectURL(voUrl);
    };
  }, [project.audio]);

  const activeClip = project.clips[playClipIdx] || project.clips[0];
  const selectedClip = project.clips.find((c) => c.id === selectedClipId) || null;

  const clipStartOffsets = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const c of project.clips) {
      offsets.push(acc);
      acc += getClipEffectiveDuration(c);
    }
    return offsets;
  }, [project.clips]);

  const activeSubtitles = useMemo(
    () =>
      project.subtitles.filter(
        (s) => previewTime >= s.startSec && previewTime <= s.endSec && s.text.trim()
      ),
    [project.subtitles, previewTime]
  );

  const togglePlay = async () => {
    if (project.clips.length === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      previewVideoRef.current?.pause();
      previewAudioRef.current?.pause();
      previewVoRef.current?.pause();
      return;
    }

    setPlayClipIdx(0);
    setPreviewTime(0);
    setIsPlaying(true);

    if (previewAudioRef.current?.src) {
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current.play().catch(() => undefined);
    }
    if (previewVoRef.current?.src) {
      previewVoRef.current.currentTime = 0;
      previewVoRef.current.play().catch(() => undefined);
    }
  };

  useEffect(() => {
    if (!isPlaying || !activeClip) return;
    const videoEl = previewVideoRef.current;
    if (!videoEl) return;

    videoEl.currentTime = activeClip.trimStartSec;
    videoEl.playbackRate = activeClip.speed;
    videoEl.play().catch(() => undefined);
  }, [isPlaying, playClipIdx, activeClip]);

  const handleVideoTimeUpdate = () => {
    if (!isPlaying || !activeClip || !previewVideoRef.current) return;
    const vid = previewVideoRef.current;
    const offset = clipStartOffsets[playClipIdx] || 0;
    const localElapsed = Math.max(0, vid.currentTime - activeClip.trimStartSec) / activeClip.speed;
    setPreviewTime(offset + localElapsed);

    if (vid.currentTime >= activeClip.trimEndSec - 0.05) {
      if (playClipIdx + 1 < project.clips.length) {
        setPlayClipIdx((i) => i + 1);
      } else {
        setIsPlaying(false);
        vid.pause();
        previewAudioRef.current?.pause();
        previewVoRef.current?.pause();
        setPlayClipIdx(0);
        setPreviewTime(0);
      }
    }
  };

  const updateClip = async (clipId: string, patch: Partial<VideoClip>) => {
    const nextClips = project.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c));
    await onUpdateProject({ ...project, clips: nextClips });
  };

  const moveClip = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= project.clips.length) return;
    const copy = [...project.clips];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed);
    await onUpdateProject({ ...project, clips: copy });
  };

  const deleteClip = async (clipId: string) => {
    const copy = project.clips.filter((c) => c.id !== clipId);
    await onUpdateProject({ ...project, clips: copy });
  };

  const handleUploadLocalVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditorError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      setEditorError('Please upload a valid video file (MP4, WebM, MOV).');
      return;
    }

    const url = URL.createObjectURL(file);
    try {
      const vid = document.createElement('video');
      vid.src = url;
      await new Promise<void>((res, rej) => {
        vid.onloadedmetadata = () => res();
        vid.onerror = () => rej(new Error('Could not read video metadata.'));
      });
      const dur = Math.max(1, Math.round(vid.duration * 10) / 10);
      const mediaId = `media_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await saveMediaBlob(mediaId, file);

      const clip: VideoClip = {
        id: `clip_${Date.now()}`,
        title: file.name.slice(0, 22),
        sourceType: 'local-upload',
        mediaKind: 'video',
        mediaId,
        durationSec: dur,
        trimStartSec: 0,
        trimEndSec: dur,
        speed: 1,
        effect: 'none',
        transitionIn: 'fade',
      };

      await onUpdateProject({ ...project, clips: [...project.clips, clip] });
      setSelectedClipId(clip.id);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Failed to import video.');
    } finally {
      URL.revokeObjectURL(url);
      e.target.value = '';
    }
  };

  const handleUploadCustomMusic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setEditorError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setEditorError('Please upload a valid audio file (MP3, WAV, M4A).');
      return;
    }
    const mediaId = `music_${Date.now()}`;
    await saveMediaBlob(mediaId, file);
    await onUpdateProject({
      ...project,
      audio: {
        ...project.audio,
        musicPreset: 'custom',
        customMusicMediaId: mediaId,
        customMusicName: file.name,
      },
    });
    e.target.value = '';
  };

  const toggleRecordVoiceover = async () => {
    setEditorError(null);
    if (isRecordingVo) {
      mediaRecorderRef.current?.stop();
      setIsRecordingVo(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      voChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const mediaId = `vo_${Date.now()}`;
        await saveMediaBlob(mediaId, blob);
        await onUpdateProject({
          ...project,
          audio: {
            ...project.audio,
            voiceoverMediaId: mediaId,
            voiceoverName: `Mic Voiceover (${new Date().toLocaleTimeString()})`,
          },
        });
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingVo(true);
    } catch {
      setEditorError('Microphone permission denied or unavailable on this device.');
    }
  };

  const handleGenerateAiVoiceover = async () => {
    setEditorError(null);
    if (ttsPrompt.trim().length < 2) {
      setEditorError('Enter voiceover script text first.');
      return;
    }
    setTtsLoading(true);
    try {
      const blob = await generateAiTtsVoiceover(settings.apiBaseUrl, ttsPrompt.trim());
      const mediaId = `vo_ai_${Date.now()}`;
      await saveMediaBlob(mediaId, blob);
      await onUpdateProject({
        ...project,
        audio: {
          ...project.audio,
          voiceoverMediaId: mediaId,
          voiceoverName: `AI VO: ${ttsPrompt.trim().slice(0, 18)}`,
        },
      });
      setTtsPrompt('');
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'AI TTS failed.');
    } finally {
      setTtsLoading(false);
    }
  };

  const handleAddSubtitle = async () => {
    if (!newSubText.trim()) return;
    const item: SubtitleItem = {
      id: `sub_${Date.now()}`,
      text: newSubText.trim(),
      startSec: Math.max(0, newSubStart),
      endSec: Math.max(newSubStart + 0.5, newSubEnd),
      position: newSubPos,
      color: newSubColor,
    };
    await onUpdateProject({ ...project, subtitles: [...project.subtitles, item] });
    setNewSubText('');
  };

  const handleExport = async () => {
    setEditorError(null);
    if (exportedResult?.url) URL.revokeObjectURL(exportedResult.url);
    setExportedResult(null);
    setExporting(true);
    setExportProgress(0);
    setExportStage('Initializing renderer...');

    try {
      const result = await exportProjectVideo({
        project,
        resolution: exportResolution,
        onProgress: (pct, stage) => {
          setExportProgress(pct);
          setExportStage(stage);
        },
      });

      const url = URL.createObjectURL(result.blob);
      const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      setExportedResult({
        url,
        blob: result.blob,
        filename: `${safeName}-${exportResolution}.${result.extension}`,
      });
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'Video export failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleShareExport = async () => {
    if (!exportedResult) return;
    const file = new File([exportedResult.blob], exportedResult.filename, {
      type: exportedResult.blob.type,
    });

    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        title: project.name,
        text: 'Created with ReelForge AI',
        files: [file],
      });
    } else {
      const a = document.createElement('a');
      a.href = exportedResult.url;
      a.download = exportedResult.filename;
      a.click();
    }
  };

  const previewAspectClass =
    project.aspectRatio === '9:16'
      ? 'aspect-[9/16] max-h-[420px]'
      : project.aspectRatio === '1:1'
        ? 'aspect-square max-h-[380px]'
        : 'aspect-video max-h-[320px]';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={project.name}
            onChange={(e) => onUpdateProject({ ...project, name: e.target.value })}
            className="bg-surface-900 border border-white/10 rounded-xl px-3 py-1.5 text-sm font-semibold focus:outline-none focus:border-brand-500"
          />
          <select
            value={project.aspectRatio}
            onChange={(e) =>
              onUpdateProject({ ...project, aspectRatio: e.target.value as AspectRatio })
            }
            className="bg-surface-900 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="9:16">9:16 Reels</option>
            <option value="16:9">16:9 YouTube</option>
            <option value="1:1">1:1 Square</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold transition">
            <Upload className="w-3.5 h-3.5" />
            Import Clip
            <input type="file" accept="video/*" onChange={handleUploadLocalVideo} className="hidden" />
          </label>
          <button
            type="button"
            disabled={project.clips.length === 0}
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-brand-500 to-fuchsia-500 text-white text-xs font-semibold shadow-lg shadow-brand-500/20 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            Export Video
          </button>
        </div>
      </div>

      {editorError && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
          {editorError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-surface-900 p-4 flex flex-col items-center justify-center space-y-3">
          <div
            className={`relative w-full ${previewAspectClass} mx-auto bg-black rounded-xl overflow-hidden border border-white/10 flex items-center justify-center`}
          >
            {activeClip && clipMediaUrls[activeClip.id] ? (
              <>
                <video
                  ref={previewVideoRef}
                  src={clipMediaUrls[activeClip.id]}
                  onTimeUpdate={handleVideoTimeUpdate}
                  playsInline
                  muted
                  style={{ filter: getCanvasFilter(activeClip.effect) }}
                  className="w-full h-full object-cover"
                />
                {activeSubtitles.map((sub) => (
                  <div
                    key={sub.id}
                    style={{ color: sub.color }}
                    className={`absolute inset-x-4 text-center px-3 py-1.5 rounded-lg bg-black/65 font-bold text-sm pointer-events-none ${
                      sub.position === 'top'
                        ? 'top-5'
                        : sub.position === 'center'
                          ? 'top-1/2 -translate-y-1/2'
                          : 'bottom-5'
                    }`}
                  >
                    {sub.text}
                  </div>
                ))}
              </>
            ) : (
              <div className="text-center p-6 space-y-2 text-slate-500">
                <Film className="w-10 h-10 mx-auto opacity-50" />
                <p className="text-xs">No clips in timeline yet. Import or generate a clip.</p>
              </div>
            )}
          </div>

          <audio ref={previewAudioRef} loop className="hidden" />
          <audio ref={previewVoRef} className="hidden" />

          <div className="w-full flex items-center justify-between text-xs text-slate-400">
            <button
              type="button"
              disabled={project.clips.length === 0}
              onClick={togglePlay}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold disabled:opacity-40"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isPlaying ? 'Pause' : 'Play Preview'}
            </button>
            <span>
              {previewTime.toFixed(1)}s / {totalDuration.toFixed(1)}s
            </span>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-surface-900 p-4 space-y-4">
          <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-950 border border-white/10">
            {[
              { id: 'clips' as const, label: 'Clips & FX', icon: Wand2 },
              { id: 'text' as const, label: 'Subtitles', icon: Type },
              { id: 'audio' as const, label: 'Music & VO', icon: Music },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition ${
                    activeTab === t.id ? 'bg-brand-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {activeTab === 'clips' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-400">
                  Timeline Clips ({project.clips.length}) — Merged Sequentially
                </p>
                {project.clips.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center border border-dashed border-white/10 rounded-xl">
                    Timeline is empty.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {project.clips.map((clip, idx) => (
                      <div
                        key={clip.id}
                        onClick={() => {
                          setSelectedClipId(clip.id);
                          setPlayClipIdx(idx);
                        }}
                        className={`flex items-center justify-between p-2.5 rounded-xl border cursor-pointer transition ${
                          selectedClipId === clip.id
                            ? 'bg-brand-500/15 border-brand-400'
                            : 'bg-surface-950 border-white/10 hover:border-white/25'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">
                            {idx + 1}. {clip.title}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {getClipEffectiveDuration(clip).toFixed(1)}s • {clip.speed}x •{' '}
                            {clip.effect} • {clip.transitionIn}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveClip(idx, -1);
                            }}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              moveClip(idx, 1);
                            }}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteClip(clip.id);
                            }}
                            className="p-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400"
                            title="Remove Clip"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selectedClip && (
                <div className="rounded-xl bg-surface-950 border border-white/10 p-3.5 space-y-3">
                  <p className="text-xs font-semibold text-brand-300">
                    Editing: {selectedClip.title}
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Trim Start: {selectedClip.trimStartSec.toFixed(1)}s
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, selectedClip.trimEndSec - 0.5)}
                        step={0.1}
                        value={selectedClip.trimStartSec}
                        onChange={(e) =>
                          updateClip(selectedClip.id, { trimStartSec: Number(e.target.value) })
                        }
                        className="w-full accent-brand-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Trim End: {selectedClip.trimEndSec.toFixed(1)}s
                      </label>
                      <input
                        type="range"
                        min={Math.min(selectedClip.durationSec, selectedClip.trimStartSec + 0.5)}
                        max={selectedClip.durationSec}
                        step={0.1}
                        value={selectedClip.trimEndSec}
                        onChange={(e) =>
                          updateClip(selectedClip.id, { trimEndSec: Number(e.target.value) })
                        }
                        className="w-full accent-brand-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Speed</label>
                      <select
                        value={selectedClip.speed}
                        onChange={(e) =>
                          updateClip(selectedClip.id, { speed: Number(e.target.value) })
                        }
                        className="w-full bg-surface-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value={0.5}>0.5x Slow-Mo</option>
                        <option value={1}>1.0x Normal</option>
                        <option value={1.5}>1.5x Fast</option>
                        <option value={2}>2.0x Hyper</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">AI Effect</label>
                      <select
                        value={selectedClip.effect}
                        onChange={(e) =>
                          updateClip(selectedClip.id, { effect: e.target.value as VisualEffect })
                        }
                        className="w-full bg-surface-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="none">None</option>
                        <option value="cinematic">Cinematic Glow</option>
                        <option value="neon">Neon Cyberpunk</option>
                        <option value="vintage">Vintage Film</option>
                        <option value="bw">Noir B&W</option>
                        <option value="warm">Golden Warm</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Transition In</label>
                      <select
                        value={selectedClip.transitionIn}
                        onChange={(e) =>
                          updateClip(selectedClip.id, {
                            transitionIn: e.target.value as TransitionType,
                          })
                        }
                        className="w-full bg-surface-900 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs"
                      >
                        <option value="none">Hard Cut</option>
                        <option value="fade">Crossfade</option>
                        <option value="slide-left">Slide Left</option>
                        <option value="zoom">Zoom Punch</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'text' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-surface-950 border border-white/10 p-3.5 space-y-3">
                <input
                  type="text"
                  value={newSubText}
                  onChange={(e) => setNewSubText(e.target.value)}
                  placeholder="Enter caption or headline text..."
                  className="w-full bg-surface-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Start (s)</label>
                    <input
                      type="number"
                      min={0}
                      step={0.5}
                      value={newSubStart}
                      onChange={(e) => setNewSubStart(Number(e.target.value))}
                      className="w-full bg-surface-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">End (s)</label>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={newSubEnd}
                      onChange={(e) => setNewSubEnd(Number(e.target.value))}
                      className="w-full bg-surface-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Position</label>
                    <select
                      value={newSubPos}
                      onChange={(e) =>
                        setNewSubPos(e.target.value as 'top' | 'center' | 'bottom')
                      }
                      className="w-full bg-surface-900 border border-white/10 rounded-lg px-2 py-1.5 text-xs"
                    >
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">Color</label>
                    <input
                      type="color"
                      value={newSubColor}
                      onChange={(e) => setNewSubColor(e.target.value)}
                      className="w-full h-8 rounded-lg bg-surface-900 border border-white/10"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddSubtitle}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Subtitle
                </button>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto">
                {project.subtitles.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-surface-950 border border-white/10 text-xs"
                  >
                    <div>
                      <p className="font-medium">{sub.text}</p>
                      <p className="text-[11px] text-slate-400">
                        {sub.startSec}s → {sub.endSec}s • {sub.position}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProject({
                          ...project,
                          subtitles: project.subtitles.filter((s) => s.id !== sub.id),
                        })
                      }
                      className="p-1.5 text-rose-400 hover:bg-rose-500/20 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-surface-950 border border-white/10 p-3.5 space-y-3">
                <p className="text-xs font-semibold">Background Music</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      ['none', 'No Music'],
                      ['ambient-dream', 'Ambient Synth'],
                      ['lofi-pulse', 'Lo-Fi Pulse'],
                      ['epic-rise', 'Epic Rise'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() =>
                        onUpdateProject({
                          ...project,
                          audio: { ...project.audio, musicPreset: id },
                        })
                      }
                      className={`py-2 px-2.5 rounded-lg text-xs border font-medium ${
                        project.audio.musicPreset === id
                          ? 'bg-brand-500/20 border-brand-400 text-white'
                          : 'bg-surface-900 border-white/10 text-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs">
                    <Upload className="w-3.5 h-3.5" />
                    {project.audio.customMusicName || 'Upload Custom MP3/WAV'}
                    <input
                      type="file"
                      accept="audio/*"
                      onChange={handleUploadCustomMusic}
                      className="hidden"
                    />
                  </label>
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>Vol</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={project.audio.musicVolume}
                      onChange={(e) =>
                        onUpdateProject({
                          ...project,
                          audio: { ...project.audio, musicVolume: Number(e.target.value) },
                        })
                      }
                      className="w-24 accent-brand-500"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-surface-950 border border-white/10 p-3.5 space-y-3">
                <p className="text-xs font-semibold">Voiceover</p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleRecordVoiceover}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                      isRecordingVo
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-white/10 hover:bg-white/15 text-white'
                    }`}
                  >
                    {isRecordingVo ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    {isRecordingVo ? 'Stop Recording' : 'Record Mic Voiceover'}
                  </button>

                  {project.audio.voiceoverName && (
                    <span className="text-xs text-emerald-300">{project.audio.voiceoverName}</span>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10 space-y-2">
                  <p className="text-[11px] text-slate-400">
                    AI Text-to-Speech Voiceover{' '}
                    {capabilities.ttsEnabled ? '(Connected)' : '(Requires OPENAI_API_KEY on server)'}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={ttsPrompt}
                      onChange={(e) => setTtsPrompt(e.target.value)}
                      placeholder="Write narration script..."
                      className="flex-1 bg-surface-900 border border-white/10 rounded-xl px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={ttsLoading}
                      onClick={handleGenerateAiVoiceover}
                      className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-semibold disabled:opacity-50"
                    >
                      {ttsLoading ? 'Generating...' : 'AI Voice'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-surface-900 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Export Video</h3>
              <button
                type="button"
                disabled={exporting}
                onClick={() => setShowExportModal(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-300">Resolution</label>
              <div className="grid grid-cols-2 gap-2">
                {(['720p', '1080p'] as ExportResolution[]).map((res) => (
                  <button
                    key={res}
                    type="button"
                    disabled={exporting}
                    onClick={() => setExportResolution(res)}
                    className={`py-2.5 rounded-xl text-xs font-semibold border ${
                      exportResolution === res
                        ? 'bg-brand-500/20 border-brand-400 text-white'
                        : 'bg-surface-950 border-white/10 text-slate-400'
                    }`}
                  >
                    {res} HD ({project.aspectRatio})
                  </button>
                ))}
              </div>
            </div>

            {exporting && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-brand-300">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {exportStage}
                  </span>
                  <span>{exportProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-brand-500 to-fuchsia-500 transition-all"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}

            {exportedResult && (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 space-y-3">
                <p className="text-xs text-emerald-200 font-medium">
                  Ready: {exportedResult.filename} (
                  {(exportedResult.blob.size / (1024 * 1024)).toFixed(2)} MB)
                </p>
                <div className="flex gap-2">
                  <a
                    href={exportedResult.url}
                    download={exportedResult.filename}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={handleShareExport}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-brand-500 to-fuchsia-500 text-white text-sm font-semibold disabled:opacity-50"
            >
              {exporting ? 'Rendering Video...' : 'Start Render & Export'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
