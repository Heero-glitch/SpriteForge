/** Instalação, funcionamento offline, atualização e tela cheia. */
import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';
import { registerSW } from 'virtual:pwa-register';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let state = { canInstall: false, offlineReady: false, updateReady: false };
let installEvent: InstallEvent | null = null;
let applyUpdate: ((reload?: boolean) => Promise<void>) | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<typeof state>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

/** Chamar antes de desenhar a tela: o Chrome dispara o evento de instalação cedo. */
export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as InstallEvent;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => set({ canInstall: false }));
  if (Capacitor.isNativePlatform()) return set({ offlineReady: true });
  if (!('serviceWorker' in navigator)) return;
  // A atualização só é aplicada quando a pessoa tocar em "Atualizar".
  applyUpdate = registerSW({
    onNeedRefresh: () => set({ updateReady: true }),
    onRegisteredSW: (_url, r) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) r?.update().catch(() => {});
      });
    },
  });
  navigator.serviceWorker.ready.then(() => set({ offlineReady: true }));
}

export const usePwa = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

export async function install() {
  const e = installEvent;
  if (!e) return;
  installEvent = null;
  set({ canInstall: false });
  await e.prompt();
}

export const update = () => applyUpdate?.(true);

export const isInstalled = () =>
  Capacitor.isNativePlatform() || (!document.fullscreenElement && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);

export async function toggleFullscreen(): Promise<boolean> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    return true;
  } catch {
    return false;
  }
}
