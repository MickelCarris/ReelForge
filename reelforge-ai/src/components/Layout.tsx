import React from 'react';
import {
  Clapperboard,
  FolderKanban,
  Home,
  ImagePlay,
  LayoutTemplate,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ApiCapabilities, NavSection } from '../types/video';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  capabilities: ApiCapabilities;
  projectName: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: Home },
  { id: 'ai-generator', label: 'AI Video Generator', shortLabel: 'AI Video', icon: Sparkles },
  { id: 'image-to-video', label: 'Image to Video', shortLabel: 'Animate', icon: ImagePlay },
  { id: 'editor', label: 'Video Editor', shortLabel: 'Editor', icon: Clapperboard },
  { id: 'templates', label: 'Templates', shortLabel: 'Templates', icon: LayoutTemplate },
  { id: 'projects', label: 'My Projects', shortLabel: 'Projects', icon: FolderKanban },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeSection,
  onNavigate,
  capabilities,
  projectName,
  children,
}) => {
  return (
    <div className="min-h-screen bg-surface-950 text-slate-100 flex flex-col md:flex-row">
      <aside className="hidden md:flex md:w-64 lg:w-72 flex-col border-r border-white/10 bg-surface-900/90 backdrop-blur-xl sticky top-0 h-screen p-4">
        <div className="flex items-center gap-3 px-2 py-3 mb-4">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-brand-500 to-fuchsia-500 flex items-center justify-center shadow-lg shadow-brand-500/25">
            <Clapperboard className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-base tracking-tight">ReelForge AI</h1>
            <p className="text-xs text-slate-400">Mobile Video Studio</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-brand-600/90 to-fuchsia-600/80 text-white shadow-md shadow-brand-500/20'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="mt-4 p-3 rounded-xl bg-surface-850 border border-white/10 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">AI API Status</span>
            {capabilities.liveVideoGeneration ? (
              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                <Wifi className="w-3.5 h-3.5" /> Connected
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-400 font-medium">
                <WifiOff className="w-3.5 h-3.5" /> Demo Mode
              </span>
            )}
          </div>
          <p className="text-slate-500 truncate">Project: {projectName}</p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-surface-950/85 backdrop-blur-xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden h-8 w-8 rounded-lg bg-gradient-to-br from-brand-500 to-fuchsia-500 flex items-center justify-center shrink-0">
              <Clapperboard className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">{projectName}</p>
              <p className="text-[11px] text-slate-400">
                {capabilities.liveVideoGeneration
                  ? `Live AI (${capabilities.videoProviders.join(', ')})`
                  : 'Demo / Local Studio Mode (No AI Key)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border transition ${
              capabilities.liveVideoGeneration
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
            }`}
          >
            {capabilities.liveVideoGeneration ? 'API Live' : 'Demo Mode'}
          </button>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-white/10 bg-surface-900/95 backdrop-blur-xl px-1 py-1.5 flex items-center justify-around">
        {NAV_ITEMS.filter((i) => i.id !== 'settings').map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium transition ${
                active ? 'text-brand-400' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
