import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const STORAGE_KEY = 'cloudcli_backend_url';

/**
 * Runtime memory cache for the backend URL.
 * - `undefined` = not initialized yet
 * - `string` = initialized (may be empty if no URL saved)
 */
let cachedUrl: string | undefined = undefined;

export function isCapacitor(): boolean {
  try {
    return !!Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Synchronously get the current backend URL.
 * Returns empty string if running in browser mode or not configured.
 * NEVER returns undefined after initBaseUrlFromStorage() completes.
 */
export function getBaseUrl(): string {
  return cachedUrl ?? '';
}

/**
 * Load the saved backend URL from Capacitor Preferences into the sync cache.
 * Must be called once at app startup before any API/WebSocket calls.
 * Safe to call in non-Capacitor mode — returns immediately.
 */
export async function initBaseUrlFromStorage(): Promise<void> {
  if (!isCapacitor()) {
    cachedUrl = '';
    return;
  }
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    cachedUrl = value?.replace(/\/+$/, '') || '';
  } catch {
    cachedUrl = '';
  }
}

/**
 * Save a new backend URL and update the sync cache.
 */
export async function setBackendUrl(url: string): Promise<void> {
  const cleanUrl = url.replace(/\/+$/, '');
  await Preferences.set({ key: STORAGE_KEY, value: cleanUrl });
  cachedUrl = cleanUrl;
}

/**
 * Clear the saved backend URL from storage and cache.
 */
export async function clearBackendUrl(): Promise<void> {
  await Preferences.remove({ key: STORAGE_KEY });
  cachedUrl = '';
}
