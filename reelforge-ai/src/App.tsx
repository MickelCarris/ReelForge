import React, { useCallback, useEffect, useState } from 'react';
import { AIGeneratorView } from './components/AIGeneratorView';
import { HomeView } from './components/HomeView';
import { ImageToVideoView } from './components/ImageToVideoView';
import { Layout } from './components/Layout';
import { ProjectsView } from './components/ProjectsView';
import { SettingsView } from './components/SettingsView';
import { TemplatesView } from './components/TemplatesView';
import { VideoEditorView } from './components/VideoEditorView';
import { VideoTemplate } from './data/templates';
import { fetchCapabilities } from './services/apiClient';
import { renderDemoSampleClip } from './services/demoMediaGenerator';
import {
  deleteProject,
  listProjects,
  loadSettings,
  saveMediaBlob,
  saveProject,
  saveSettings,
} from './services/storageService';
import {
  ApiCapabilities,
  AppSettings,
  AspectRatio,
  NavSection,
  VideoClip,
  VideoProject,
} from './types/video';

function createEmptyProject(aspectRatio: AspectRatio, name = 'Untitled Reel'): VideoProject {
  const now = new Date().toISOString();
  return {
    id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    aspectRatio,
    clips: [],
    subtitles: [],
    audio: {
      musicPreset: 'none',
      musicVolume: 0.4,
      voiceoverVolume: 1.0,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [capabilities, setCapabilities] = useState<ApiCapabilities>({
    reachable: false,
    liveVideoGeneration: false,
    videoProviders: [],
    ttsEnabled: false,
  });
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [activeProject, setActiveProject] = useState<VideoProject>(() =>
    createEmptyProject(loadSettings().defaultAspectRatio)
  );

  const refreshCapabilities = useCallback(async () => {
    const caps = await fetchCapabilities(settings.apiBaseUrl);
    setCapabilities(caps);
  }, [settings.apiBaseUrl]);

  const loadAllProjects = useCallback(async () => {
    const saved = await listProjects();
    if (saved.length > 0) {
      setProjects(saved);
      setActiveProject(saved[0]);
    } else {
      const initial = createEmptyProject(settings.defaultAspectRatio, 'My First Short');
      await saveProject(initial);
      setProjects([initial]);
      setActiveProject(initial);
    }
  }, [settings.defaultAspectRatio]);

  useEffect(() => {
    refreshCapabilities();
    loadAllProjects();
  }, [refreshCapabilities, loadAllProjects]);

  const handleUpdateProject = async (updated: VideoProject) => {
    const stamped = { ...updated, updatedAt: new Date().toISOString() };
    setActiveProject(stamped);
    await saveProject(stamped);
    setProjects((prev) => {
      const exists = prev.some((p) => p.id === stamped.id);
      const next = exists ? prev.map((p) => (p.id === stamped.id ? stamped : p)) : [stamped, ...prev];
      return next.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    });
  };

  const handleAddClipToProject = async (clip: VideoClip) => {
    const next: VideoProject = {
      ...activeProject,
      clips: [...activeProject.clips, clip],
    };
    await handleUpdateProject(next);
  };

  const handleCreateProject = async () => {
    const fresh = createEmptyProject(
      settings.defaultAspectRatio,
      `Project ${projects.length + 1}`
    );
    await saveProject(fresh);
    setProjects((prev) => [fresh, ...prev]);
    setActiveProject(fresh);
    setSection('editor');
  };

  const handleOpenProject = (proj: VideoProject) => {
    setActiveProject(proj);
    setSection('editor');
  };

  const handleDuplicateProject = async (proj: VideoProject) => {
    const now = new Date().toISOString();
    const copy: VideoProject = {
      ...proj,
      id: `proj_${Date.now()}`,
      name: `${proj.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProject(copy);
    setProjects((prev) => [copy, ...prev]);
  };

  const handleDeleteProject = async (projectId: string) => {
    await deleteProject(projectId);
    const remaining = projects.filter((p) => p.id !== projectId);
    if (remaining.length === 0) {
      const fallback = createEmptyProject(settings.defaultAspectRatio);
      await saveProject(fallback);
      setProjects([fallback]);
      setActiveProject(fallback);
    } else {
      setProjects(remaining);
      if (activeProject.id === projectId) {
        setActiveProject(remaining[0]);
      }
    }
  };

  const handleApplyTemplate = async (tpl: VideoTemplate) => {
    const blob = await renderDemoSampleClip({
      prompt: tpl.samplePrompt,
      style: tpl.style,
      aspectRatio: tpl.aspectRatio,
      durationSec: 5,
    });
    const mediaId = `media_tpl_${Date.now()}`;
    await saveMediaBlob(mediaId, blob);

    const newProj = createEmptyProject(tpl.aspectRatio, tpl.name);
    newProj.clips = [
      {
        id: `clip_${Date.now()}`,
        title: `[TEMPLATE DEMO] ${tpl.name}`,
        sourceType: 'demo-sample',
        mediaKind: 'video',
        mediaId,
        durationSec: 5,
        trimStartSec: 0,
        trimEndSec: 5,
        speed: 1,
        effect: tpl.effect,
        transitionIn: 'fade',
        style: tpl.style,
        prompt: tpl.samplePrompt,
      },
    ];
    newProj.subtitles = tpl.subtitles.map((s, idx) => ({
      ...s,
      id: `sub_${Date.now()}_${idx}`,
    }));
    newProj.audio.musicPreset = tpl.musicPreset;

    await handleUpdateProject(newProj);
    setSection('editor');
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  return (
    <Layout
      activeSection={section}
      onNavigate={setSection}
      capabilities={capabilities}
      projectName={activeProject.name}
    >
      {section === 'home' && (
        <HomeView
          capabilities={capabilities}
          projects={projects}
          onNavigate={setSection}
          onCreateProject={handleCreateProject}
          onOpenProject={handleOpenProject}
        />
      )}

      {section === 'ai-generator' && (
        <AIGeneratorView
          capabilities={capabilities}
          settings={settings}
          onAddClipToProject={handleAddClipToProject}
          onOpenEditor={() => setSection('editor')}
        />
      )}

      {section === 'image-to-video' && (
        <ImageToVideoView
          capabilities={capabilities}
          settings={settings}
          onAddClipToProject={handleAddClipToProject}
          onOpenEditor={() => setSection('editor')}
        />
      )}

      {section === 'editor' && (
        <VideoEditorView
          project={activeProject}
          settings={settings}
          capabilities={capabilities}
          onUpdateProject={handleUpdateProject}
        />
      )}

      {section === 'templates' && <TemplatesView onApplyTemplate={handleApplyTemplate} />}

      {section === 'projects' && (
        <ProjectsView
          projects={projects}
          activeProjectId={activeProject.id}
          onCreateProject={handleCreateProject}
          onOpenProject={handleOpenProject}
          onDuplicateProject={handleDuplicateProject}
          onDeleteProject={handleDeleteProject}
        />
      )}

      {section === 'settings' && (
        <SettingsView
          settings={settings}
          capabilities={capabilities}
          onSaveSettings={handleSaveSettings}
          onRefreshCapabilities={refreshCapabilities}
          onStorageCleared={loadAllProjects}
        />
      )}
    </Layout>
  );
}
