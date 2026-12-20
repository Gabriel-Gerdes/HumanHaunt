import { createContext, use, useEffect, useState, useSyncExternalStore } from 'react';

import { createAppController } from '@/bootstrap';

import type { AppActions } from './types';
import type { AppController } from '@/services/appController';
import type { AppSnapshot } from '@/services/snapshot';
import type { ReactNode } from 'react';

const ControllerContext = createContext<AppController | null>(null);

function useController(): AppController {
  const controller = use(ControllerContext);
  if (controller === null) {
    throw new Error('AppProvider is missing above this component');
  }
  return controller;
}

/** Owns the app controller for the lifetime of the React tree. */
export function AppProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const [controller] = useState(createAppController);
  useEffect(() => {
    void controller.boot();
    return () => {
      void controller.shutdown();
    };
  }, [controller]);
  return <ControllerContext value={controller}>{children}</ControllerContext>;
}

export function useAppSnapshot(): AppSnapshot {
  const { store } = useController();
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useAppActions(): AppActions {
  return useController();
}
