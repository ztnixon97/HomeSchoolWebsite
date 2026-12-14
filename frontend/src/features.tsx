import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export interface FeatureFlags {
  blog: boolean;
  resources: boolean;
  lesson_plans: boolean;
  member_directory: boolean;
  student_progress: boolean;
  families: boolean;
  my_children: boolean;
  my_rsvps: boolean;
  class_groups: boolean;
  notifications: boolean;
  messaging: boolean;
  documents: boolean;
  standards: boolean;
  payments: boolean;
}

const defaults: FeatureFlags = {
  blog: true,
  resources: true,
  lesson_plans: true,
  member_directory: true,
  student_progress: true,
  families: true,
  my_children: true,
  my_rsvps: true,
  class_groups: true,
  notifications: true,
  messaging: true,
  documents: true,
  standards: true,
  payments: true,
};

const hidden = Object.fromEntries(Object.keys(defaults).map(k => [k, false])) as unknown as FeatureFlags;

interface FeatureState {
  flags: FeatureFlags;
  loaded: boolean;
}

const FeatureContext = createContext<FeatureState>({ flags: defaults, loaded: false });

export function FeatureProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FeatureState>({ flags: defaults, loaded: false });

  useEffect(() => {
    api.get<FeatureFlags>('/api/features')
      .then(flags => setState({ flags, loaded: true }))
      // If the flags can't be fetched, fall back to the defaults rather than hiding everything.
      .catch(() => setState(s => ({ ...s, loaded: true })));
  }, []);

  return <FeatureContext.Provider value={state}>{children}</FeatureContext.Provider>;
}

export function useFeatures() {
  return useContext(FeatureContext).flags;
}

export function useFeaturesLoaded() {
  return useContext(FeatureContext).loaded;
}

/**
 * Flags for deciding what to show in menus and on pages. Every feature reads as
 * off until the real flags arrive, so disabled features never flash on screen.
 */
export function useVisibleFeatures() {
  const { flags, loaded } = useContext(FeatureContext);
  return loaded ? flags : hidden;
}
