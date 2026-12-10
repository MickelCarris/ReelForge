import React from 'react';
import {
  ArrowRight,
  Clapperboard,
  FolderOpen,
  ImagePlay,
  LayoutTemplate,
  Plus,
  Sparkles,
} from 'lucide-react';
import { ApiCapabilities, NavSection, VideoProject } from '../types/video';

interface HomeViewProps {
  capabilities: ApiCapabilities;
  projects: VideoProject[];
  onNavigate: (section: NavSection) => void;
  onCreateProject: () => void;
  onOpenProject: (project: VideoProject) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  capabilities,
  projects,
  onNavigate,
  onCreateProject,
  onOpenProject,
}) => {
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-brand-600/30 via-surface-850 to-fuchsia-600/20 p-6 md:p-8">
        <div className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-brand-300 border border-white/10">
            <Sparkles className="w-3.5 h-3.5" />
            Shorts & Reels Studio
          </span>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            Create Scroll-Stopping Short Videos in Minutes
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Generate scenes with AI, animate your photos, mix voiceovers & music, add dynamic captions,
            and export crisp 9:16, 16:9, or 1:1 videos directly from your browser or Android device.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('ai-generator')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-brand-500 to-fuchsia-500 hover:opacity-95 text-sm font-semibold text-white shadow-lg shadow-brand-500/25 transition"
            >
              <Sparkles className="w-4 h-4" />
              Create AI Video
            </button>
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-sm font-semibold text-white transition"
            >
              <Plus className="w-4 h-4" />
              New Blank Project
            </button>
          </div>
        </div>
      </section>

      {!capabilities.liveVideoGeneration && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs md:text-sm text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <strong className="font-semibold">Live AI Video API Not Connected:</strong> Running in
            local studio mode. You can still upload videos, animate photos locally, test explicitly
            labeled <em>Demo Sample</em> renders, and export full edited videos.
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-medium text-amber-100 transition"
          >
            Setup API
          </button>
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Text to Video',
            desc: 'Turn prompts & style presets into short clips or AI backgrounds.',
            icon: Sparkles,
            color: 'from-violet-500/20 to-fuchsia-500/10',
            target: 'ai-generator' as NavSection,
          },
          {
            title: 'Photo Animation',
            desc: 'Upload any image and animate with AI or local Ken Burns motion.',
            icon: ImagePlay,
            color: 'from-cyan-500/20 to-blue-500/10',
            target: 'image-to-video' as NavSection,
          },
          {
            title: 'Pro Video Editor',
            desc: 'Trim, merge, speed up, add subtitles, music & mic voiceover.',
            icon: Clapperboard,
            color: 'from-amber-500/20 to-orange-500/10',
            target: 'editor' as NavSection,
          },
          {
            title: 'Reels Templates',
            desc: 'Launch pre-styled vertical & landscape templates in one tap.',
            icon: LayoutTemplate,
            color: 'from-emerald-500/20 to-teal-500/10',
            target: 'templates' as NavSection,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.title}
              type="button"
              onClick={() => onNavigate(card.target)}
              className={`text-left p-4 rounded-2xl border border-white/10 bg-gradient-to-br ${card.color} hover:border-white/25 transition group`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="p-2.5 rounded-xl bg-white/10">
                  <Icon className="w-5 h-5 text-white" />
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition" />
              </div>
              <h3 className="font-semibold text-sm mb-1">{card.title}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">{card.desc}</p>
            </button>
          );
        })}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold">Recent Projects</h3>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="text-xs text-brand-400 hover:text-brand-300 font-medium"
          >
            View all ({projects.length})
          </button>
        </div>

        {projects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-slate-400">
            No saved projects yet. Generate a clip or load a template to get started.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {projects.slice(0, 3).map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => onOpenProject(proj)}
                className="flex items-center justify-between p-4 rounded-xl bg-surface-850 border border-white/10 hover:border-brand-500/40 text-left transition"
              >
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{proj.name}</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {proj.aspectRatio} • {proj.clips.length} clip(s)
                  </p>
                </div>
                <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
