import React, { useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { VIDEO_TEMPLATES, VideoTemplate } from '../data/templates';

interface TemplatesViewProps {
  onApplyTemplate: (template: VideoTemplate) => Promise<void>;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({ onApplyTemplate }) => {
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleUse = async (tpl: VideoTemplate) => {
    setLoadingId(tpl.id);
    try {
      await onApplyTemplate(tpl);
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl md:text-2xl font-bold">Reels & Shorts Templates</h2>
        <p className="text-sm text-slate-400 mt-1">
          One-tap templates preloaded with matching style, music, transitions, and timed captions.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {VIDEO_TEMPLATES.map((tpl) => (
          <div
            key={tpl.id}
            className={`rounded-2xl border border-white/10 bg-gradient-to-br ${tpl.gradient} p-5 flex flex-col justify-between space-y-4`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="px-2.5 py-1 rounded-full bg-black/35 text-slate-200 font-medium">
                  {tpl.category}
                </span>
                <span className="text-slate-300 font-semibold">{tpl.aspectRatio}</span>
              </div>
              <h3 className="text-lg font-bold">{tpl.name}</h3>
              <p className="text-xs text-slate-200/85 line-clamp-2">{tpl.samplePrompt}</p>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-slate-300">
                Style: {tpl.style} • Music: {tpl.musicPreset}
              </span>
              <button
                type="button"
                disabled={loadingId !== null}
                onClick={() => handleUse(tpl)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold transition disabled:opacity-50"
              >
                {loadingId === tpl.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Use Template
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
