/**
 * Thin, fully typed wrapper around the Telegram Mini Apps SDK
 * (`window.Telegram.WebApp`, loaded from telegram.org in index.html).
 *
 * Everything degrades gracefully: opened in a normal browser the app still works,
 * it just falls back to its own dark theme and skips haptics.
 */

export interface TelegramThemeParams {
  bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  secondary_bg_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
  section_bg_color?: string;
  destructive_text_color?: string;
}

export interface TelegramWebAppUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

interface BackButton {
  isVisible: boolean;
  show(): void;
  hide(): void;
  onClick(handler: () => void): void;
  offClick(handler: () => void): void;
}

interface MainButton {
  text: string;
  isVisible: boolean;
  show(): void;
  hide(): void;
  setText(text: string): void;
  setParams(params: { text?: string; color?: string; text_color?: string; is_active?: boolean; is_visible?: boolean }): void;
  onClick(handler: () => void): void;
  offClick(handler: () => void): void;
  enable(): void;
  disable(): void;
}

interface HapticFeedback {
  impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
  notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  selectionChanged(): void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: TelegramWebAppUser; auth_date?: number; hash?: string };
  version: string;
  platform: string;
  colorScheme: 'light' | 'dark';
  themeParams: TelegramThemeParams;
  isExpanded: boolean;
  viewportHeight: number;
  viewportStableHeight: number;
  safeAreaInset?: { top: number; bottom: number; left: number; right: number };
  contentSafeAreaInset?: { top: number; bottom: number; left: number; right: number };
  BackButton: BackButton;
  MainButton: MainButton;
  HapticFeedback: HapticFeedback;
  ready(): void;
  expand(): void;
  close(): void;
  enableClosingConfirmation?(): void;
  disableVerticalSwipes?(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  onEvent(event: string, handler: () => void): void;
  offEvent(event: string, handler: () => void): void;
  showAlert?(message: string, callback?: () => void): void;
  showConfirm?(message: string, callback?: (confirmed: boolean) => void): void;
  showPopup?(params: unknown, callback?: (id: string) => void): void;
  openLink?(url: string, options?: { try_instant_view?: boolean }): void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

/** True when the page is actually running inside a Telegram client. */
export function isInTelegram(): boolean {
  const app = getWebApp();
  return Boolean(app && app.initData !== undefined && app.platform && app.platform !== 'unknown');
}

let initialised = false;

/**
 * Called once at start-up: expands to full height, adopts the client's theme colours,
 * and stops the vertical swipe gesture from closing the app while the user scrolls a table.
 */
export function initTelegram(): TelegramWebApp | null {
  const app = getWebApp();
  if (!app || initialised) return app;
  initialised = true;

  app.ready();
  app.expand();
  app.disableVerticalSwipes?.();
  app.setHeaderColor?.('#0b0f14');
  app.setBackgroundColor?.('#0b0f14');
  applyTheme(app);

  const onThemeChanged = (): void => applyTheme(app);
  const onViewportChanged = (): void => applyViewport(app);
  app.onEvent('themeChanged', onThemeChanged);
  app.onEvent('viewportChanged', onViewportChanged);
  applyViewport(app);

  return app;
}

/**
 * Map Telegram's theme parameters onto CSS custom properties.
 * The app keeps its own dark palette but borrows the client's accent and hint colours,
 * so it feels native inside whatever theme the user has chosen.
 */
export function applyTheme(app: TelegramWebApp): void {
  const root = document.documentElement;
  const params = app.themeParams ?? {};
  const set = (name: string, value: string | undefined): void => {
    if (value) root.style.setProperty(name, value);
  };
  set('--tg-accent', params.button_color ?? params.link_color);
  set('--tg-accent-text', params.button_text_color);
  set('--tg-hint', params.hint_color);
  set('--tg-link', params.link_color);
  set('--tg-destructive', params.destructive_text_color);
  root.dataset.tgColorScheme = app.colorScheme ?? 'dark';
}

export function applyViewport(app: TelegramWebApp): void {
  const root = document.documentElement;
  if (app.viewportStableHeight) {
    root.style.setProperty('--tg-viewport-stable-height', `${app.viewportStableHeight}px`);
  }
  const safeTop = app.contentSafeAreaInset?.top ?? app.safeAreaInset?.top ?? 0;
  const safeBottom = app.safeAreaInset?.bottom ?? 0;
  root.style.setProperty('--tg-safe-top', `${safeTop}px`);
  root.style.setProperty('--tg-safe-bottom', `${safeBottom}px`);
}

export type HapticStyle = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';

let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function haptic(style: HapticStyle = 'light'): void {
  if (!hapticsEnabled) return;
  getWebApp()?.HapticFeedback?.impactOccurred(style);
}

export function hapticNotify(type: 'error' | 'success' | 'warning'): void {
  if (!hapticsEnabled) return;
  getWebApp()?.HapticFeedback?.notificationOccurred(type);
}

export function hapticSelection(): void {
  if (!hapticsEnabled) return;
  getWebApp()?.HapticFeedback?.selectionChanged();
}

/** Telegram's native confirm dialog, falling back to the browser's own. */
export function confirmDialog(message: string): Promise<boolean> {
  const app = getWebApp();
  if (app?.showConfirm) {
    return new Promise((resolve) => {
      app.showConfirm!(message, (confirmed) => resolve(confirmed));
    });
  }
  return Promise.resolve(window.confirm(message));
}

export function alertDialog(message: string): void {
  const app = getWebApp();
  if (app?.showAlert) app.showAlert(message);
  else window.alert(message);
}

export function initDataString(): string {
  return getWebApp()?.initData ?? '';
}

export function telegramUser(): TelegramWebAppUser | null {
  return getWebApp()?.initDataUnsafe?.user ?? null;
}
