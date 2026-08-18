import { useEffect } from 'react';
import { getWebApp } from './sdk';

/**
 * Wire the Telegram back button to a handler while a screen is open.
 * Passing null hides the button, which is what the root screen wants.
 */
export function useBackButton(onBack: (() => void) | null): void {
  useEffect(() => {
    const app = getWebApp();
    const button = app?.BackButton;
    if (!button) return;
    if (!onBack) {
      button.hide();
      return;
    }
    const handler = (): void => onBack();
    button.onClick(handler);
    button.show();
    return () => {
      button.offClick(handler);
      button.hide();
    };
  }, [onBack]);
}

/** Show Telegram's main button with a label and handler; pass null to hide it. */
export function useMainButton(label: string | null, onClick: () => void, enabled = true): void {
  useEffect(() => {
    const button = getWebApp()?.MainButton;
    if (!button) return;
    if (!label) {
      button.hide();
      return;
    }
    const handler = (): void => onClick();
    button.setParams({ text: label, is_visible: true, is_active: enabled });
    button.onClick(handler);
    if (enabled) button.enable();
    else button.disable();
    return () => {
      button.offClick(handler);
      button.hide();
    };
  }, [label, onClick, enabled]);
}
