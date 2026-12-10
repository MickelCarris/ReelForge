import React from 'react';
import { Copy, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { VideoProject } from '../types/video';

interface ProjectsViewProps {
  projects: VideoProject[];
  activeProjectId: string;
  onCreateProject: () => void;
  onOpenProject: (project: VideoProject) => void;
  onDuplicateProject: (project: VideoProject) => void;
  onDeleteProject: (projectId: string) => void;
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({
  projects,
  activeProjectId,
  onCreateProject,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl md:text-2xl font-bold">My Projects</h2>
          <p className="text-sm text-slate-400 mt-1">
            Saved safely in IndexedDB with offline video clips and audio tracks.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-semibold text-white"
        >
          <Plus className="w-4 h-4" />
          New Project
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {projects.map((proj) => {
          const isCurrent = proj.id === activeProjectId;
          return (
            <div
              key={proj.id}
              className={`rounded-2xl border p-4 bg-surface-900 space-y-4 ${
                isCurrent ? 'border-brand-400' : 'border-white/10'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-sm truncate">{proj.name}</h3>
                  {isCurrent && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-500/20 text-brand-300 font-semibold">
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  {proj.aspectRatio} • {proj.clips.length} clip(s) • {proj.subtitles.length}{' '}
                  subtitle(s)
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Updated {new Date(proj.updatedAt).toLocaleString()}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenProject(proj)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                  Open
                </button>
                <button
                  type="button"
                  onClick={() => onDuplicateProject(proj)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300"
                  title="Duplicate"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteProject(proj.id)}
                  className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
