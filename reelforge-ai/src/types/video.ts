export type NavSection =
  | 'home'
  | 'ai-generator'
  | 'image-to-video'
  | 'editor'
  | 'templates'
  | 'projects'
  | 'settings';

export type AspectRatio = '9:16' | '16:9' | '1:1';
export type ExportResolution = '720p' | '1080p';

export type VideoStylePreset =
  | 'Cinematic'
  | 'Realistic'
  | '3D Animation'
  | 'Cartoon'
  | 'Anime'
  | 'Fantasy'
  | 'Professional';

export type TransitionType = 'none' | 'fade' | 'slide-left' | 'zoom';
export type VisualEffect = 'none' | 'cinematic' | 'neon' | 'vintage' | 'bw' | 'warm';
export type PhotoMotionPreset = 'zoom-in' | 'zoom-out' | 'pan-left' | 'pan-right';

export interface VideoClip {
  id: string;
  title: string;
  sourceType: 'ai-live' | 'demo-sample' | 'local-upload' | 'photo-animated';
  mediaKind: 'video' | 'image';
  mediaId: string;
  durationSec: number;
  trimStartSec: number;
  trimEndSec: number;
  speed: number;
  effect: VisualEffect;
  transitionIn: TransitionType;
  motionPreset?: PhotoMotionPreset;
  prompt?: string;
  style?: VideoStylePreset;
}

export interface SubtitleItem {
  id: string;
  text: string;
  startSec: number;
  endSec: number;
  position: 'top' | 'center' | 'bottom';
  color: string;
}

export interface AudioTrackConfig {
  musicPreset: 'none' | 'ambient-dream' | 'lofi-pulse' | 'epic-rise' | 'custom';
  customMusicMediaId?: string;
  customMusicName?: string;
  musicVolume: number;
  voiceoverMediaId?: string;
  voiceoverName?: string;
  voiceoverVolume: number;
}

export interface VideoProject {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  clips: VideoClip[];
  subtitles: SubtitleItem[];
  audio: AudioTrackConfig;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  apiBaseUrl: string;
  defaultAspectRatio: AspectRatio;
  defaultResolution: ExportResolution;
  preferredProvider: 'auto' | 'runway' | 'replicate';
}

export interface ApiCapabilities {
  reachable: boolean;
  liveVideoGeneration: boolean;
  videoProviders: Array<'runway' | 'replicate'>;
  ttsEnabled: boolean;
  models?: {
    runwayT2V: string;
    runwayI2V: string;
    replicateT2V: string;
    replicateI2V: string;
  };
}
