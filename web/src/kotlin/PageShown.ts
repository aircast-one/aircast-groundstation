import { useSyncExternalStore } from 'react';

const subscribeVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
};

export const usePageShown = (): boolean => useSyncExternalStore(subscribeVisibility, () => document.visibilityState !== 'hidden', () => true);
