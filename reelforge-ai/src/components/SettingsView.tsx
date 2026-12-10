import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import { clearAllStorage } from '../services/storageService';
import { ApiCapabilities, AppSettings, AspectRatio, ExportResolution } from '../types/video';

interface SettingsViewProps {
  settings: AppSettings;
  capabilities: ApiCapabilities;
  onSaveSettings: (next: AppSettings) => void;
  onRefreshCapabilities: () => Promise<void>;
  onStorageCleared: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  capabilities,
  onSaveSettings,
  onRefreshCapabilities,
  onStorageCleared,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);
  const [checking, setChecking] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
    await onRefreshCapabilities();
  };

  const handleCheck = async () => {
    setChecking(true);
    try {
      await onRefreshCapabilities();
    } finally {
      setChecking(false);
    }
  };

  const handleClearCache = async () => {
    if (!window.confirm('Delete all locally saved projects and media clips?')) return;
    await clearAllStorage();
    await onStorageCleared();
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold">Settings & API Status</h2>
        <p className="text-sm text-slate-400 mt-1">
          Configure backend server connection, export defaults, and inspect live AI provider status.
        </p>
      </div>

      <div className="rounded-2xl border border-white/10 bg-surface-900 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {capabilities.reachable ? (
              <Wifi className="w-5 h-5 text-emerald-400" />
            ) : (
              <WifiOff className="w-5 h-5 text-rose-400" />
            )}
            <div>
              <p className="text-sm font-semibold">
                Backend Server: {capabilities.reachable ? 'Online' : 'Unreachable'}
              </p>
              <p className="text-xs text-slate-400">
                Video Providers:{' '}
                {capabilities.videoProviders.length > 0
                  ? capabilities.videoProviders.join(', ')
                  : 'None configured (Demo Mode)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheck}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-medium"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-white/10 bg-surface-900 p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">
            Backend API Base URL <span className="text-slate-500">(required for Android APK)</span>
          </label>
          <input
            type="url"
            value={draft.apiBaseUrl}
            onChange={(e) => setDraft({ ...draft, apiBaseUrl: e.target.value })}
            placeholder="Leave blank for local Vite proxy, or https://your-api.example.com"
            className="w-full rounded-xl bg-surface-950 border border-white/10 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Preferred AI Provider
            </label>
            <select
              value={draft.preferredProvider}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  preferredProvider: e.target.value as AppSettings['preferredProvider'],
                })
              }
              className="w-full rounded-xl bg-surface-950 border border-white/10 px-3 py-2 text-xs"
            >
              <option value="auto">Auto</option>
              <option value="runway">Runway</option>
              <option value="replicate">Replicate</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Default Format
            </label>
            <select
              value={draft.defaultAspectRatio}
              onChange={(e) =>
                setDraft({ ...draft, defaultAspectRatio: e.target.value as AspectRatio })
              }
              className="w-full rounded-xl bg-surface-950 border border-white/10 px-3 py-2 text-xs"
            >
              <option value="9:16">9:16 Vertical</option>
              <option value="16:9">16:9 Landscape</option>
              <option value="1:1">1:1 Square</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">
              Default Export Quality
            </label>
            <select
              value={draft.defaultResolution}
              onChange={(e) =>
                setDraft({ ...draft, defaultResolution: e.target.value as ExportResolution })
              }
              className="w-full rounded-xl bg-surface-950 border border-white/10 px-3 py-2 text-xs"
            >
              <option value="720p">720p HD</option>
              <option value="1080p">1080p Full HD</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-semibold text-white"
          >
            Save Settings
          </button>

          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
        </div>
      </form>

      <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-5 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-rose-200">Clear Local Projects & Media Cache</p>
          <p className="text-xs text-slate-400">Frees IndexedDB storage on your phone or browser.</p>
        </div>
        <button
          type="button"
          onClick={handleClearCache}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/80 hover:bg-rose-600 text-xs font-semibold text-white"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear Data
        </button>
      </div>
    </div>
  );
};
