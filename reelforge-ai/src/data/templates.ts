import { AspectRatio, SubtitleItem, VideoStylePreset, VisualEffect } from '../types/video';

export interface VideoTemplate {
  id: string;
  name: string;
  category: string;
  aspectRatio: AspectRatio;
  style: VideoStylePreset;
  effect: VisualEffect;
  musicPreset: 'ambient-dream' | 'lofi-pulse' | 'epic-rise';
  samplePrompt: string;
  subtitles: Array<Omit<SubtitleItem, 'id'>>;
  gradient: string;
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    id: 'tpl-cinematic-reel',
    name: 'Cinematic Travel Reel',
    category: 'Instagram Reels',
    aspectRatio: '9:16',
    style: 'Cinematic',
    effect: 'cinematic',
    musicPreset: 'epic-rise',
    samplePrompt: 'Golden hour drone glide over misty alpine cliffs and turquoise lake',
    gradient: 'from-amber-600/40 via-rose-600/30 to-slate-900',
    subtitles: [
      { text: 'CHASING GOLDEN HOUR', startSec: 0.3, endSec: 2.5, position: 'center', color: '#ffffff' },
      { text: 'WHERE THE CLOUDS MEET THE PEAKS', startSec: 2.6, endSec: 4.8, position: 'bottom', color: '#fde68a' },
    ],
  },
  {
    id: 'tpl-tech-short',
    name: 'Cyberpunk Product Short',
    category: 'YouTube Shorts',
    aspectRatio: '9:16',
    style: '3D Animation',
    effect: 'neon',
    musicPreset: 'lofi-pulse',
    samplePrompt: 'Sleek futuristic smartwatch floating in neon studio lighting with volumetric fog',
    gradient: 'from-violet-600/40 via-cyan-500/30 to-slate-900',
    subtitles: [
      { text: 'NEXT-GEN PRECISION', startSec: 0.2, endSec: 2.4, position: 'top', color: '#67e8f9' },
      { text: 'ENGINEERED FOR CREATORS', startSec: 2.5, endSec: 4.8, position: 'bottom', color: '#ffffff' },
    ],
  },
  {
    id: 'tpl-anime-story',
    name: 'Anime Lo-Fi Storyboard',
    category: 'Storytelling',
    aspectRatio: '9:16',
    style: 'Anime',
    effect: 'warm',
    musicPreset: 'lofi-pulse',
    samplePrompt: 'Rainy Tokyo alley at dusk with glowing lanterns and gentle neon reflections',
    gradient: 'from-pink-600/40 via-purple-700/30 to-slate-900',
    subtitles: [
      { text: 'Midnight rain in Neo-Tokyo', startSec: 0.4, endSec: 3.2, position: 'bottom', color: '#fbcfe8' },
    ],
  },
  {
    id: 'tpl-landscape-promo',
    name: 'Widescreen Brand Intro',
    category: '16:9 YouTube',
    aspectRatio: '16:9',
    style: 'Professional',
    effect: 'none',
    musicPreset: 'ambient-dream',
    samplePrompt: 'Minimalist architectural studio bathed in soft morning sunlight',
    gradient: 'from-sky-600/40 via-indigo-700/30 to-slate-900',
    subtitles: [
      { text: 'BUILT FOR MODERN TEAMS', startSec: 0.3, endSec: 4.2, position: 'center', color: '#ffffff' },
    ],
  },
];
