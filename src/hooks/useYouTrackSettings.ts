import { useState, useCallback } from 'react';
import { YouTrackSettings } from '../types';
import { DEFAULT_YOUTRACK_URL } from '../utils/youtrackParser';
import { GREENDATA_DEFAULT_MODULE } from '../utils/greenDataTaskFormInjector';

const STORAGE_KEY_YOUTRACK_SETTINGS = 'gd_youtrack_settings';

export const DEFAULT_YOUTRACK_SETTINGS: YouTrackSettings = {
  youtrackUrl: DEFAULT_YOUTRACK_URL,
  defaultModule: GREENDATA_DEFAULT_MODULE,
};

function loadYouTrackSettings(): YouTrackSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_YOUTRACK_SETTINGS);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<YouTrackSettings>;
      const rawModule = parsed.defaultModule?.trim();
      const migratedModule =
        !rawModule || rawModule === 'Финансовый модуль'
          ? DEFAULT_YOUTRACK_SETTINGS.defaultModule
          : rawModule;
      return {
        youtrackUrl: parsed.youtrackUrl?.trim() || DEFAULT_YOUTRACK_SETTINGS.youtrackUrl,
        defaultModule: migratedModule,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_YOUTRACK_SETTINGS };
}

export function useYouTrackSettings() {
  const [settings, setSettings] = useState<YouTrackSettings>(loadYouTrackSettings);

  const saveSettings = useCallback((next: YouTrackSettings) => {
    const normalized: YouTrackSettings = {
      youtrackUrl: next.youtrackUrl.trim() || DEFAULT_YOUTRACK_SETTINGS.youtrackUrl,
      defaultModule: next.defaultModule.trim() || DEFAULT_YOUTRACK_SETTINGS.defaultModule,
    };
    setSettings(normalized);
    try {
      localStorage.setItem(STORAGE_KEY_YOUTRACK_SETTINGS, JSON.stringify(normalized));
    } catch {
      // ignore
    }
  }, []);

  const resetSettings = useCallback(() => {
    const defaults = { ...DEFAULT_YOUTRACK_SETTINGS };
    setSettings(defaults);
    try {
      localStorage.removeItem(STORAGE_KEY_YOUTRACK_SETTINGS);
    } catch {
      // ignore
    }
  }, []);

  return {
    settings,
    saveSettings,
    resetSettings,
  };
}
