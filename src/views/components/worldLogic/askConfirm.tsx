import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from 'styled-components';
import theme from '@src/AppTheme';
import { WorldShell } from './WorldShell';

type Hooks = { verdiaConfirm?: (message: string) => boolean };

/**
 * Asks yes or no inside Studio's window. Used instead of window.confirm: in Electron on Windows, after a native confirm box
 * the text fields of the page often stop taking keystrokes until the window loses and gets focus again.
 */
export const askConfirm = (message: string, ok = 'Delete'): Promise<boolean> => {
  const auto = (window as Hooks).verdiaConfirm; // render tests answer by themselves
  if (auto) return Promise.resolve(auto(message));
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    const before = document.activeElement as HTMLElement | null;
    const close = (answer: boolean) => {
      root.unmount();
      host.remove();
      if (before?.isConnected) before.focus();
      resolve(answer);
    };
    root.render(
      <ThemeProvider theme={theme}>
        <ConfirmBox message={message} ok={ok} onClose={close} />
      </ThemeProvider>,
    );
  });
};

const ConfirmBox = ({ message, ok, onClose }: { message: string; ok: string; onClose: (answer: boolean) => void }) => {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10000,
        background: 'rgba(0,0,0,0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose(false)}
      onKeyDown={(e) => e.key === 'Escape' && onClose(false)}
    >
      <WorldShell role="alertdialog" aria-label={message} style={{ display: 'block', flex: '0 1 420px', maxHeight: '80vh', overflow: 'auto', borderRadius: 10, padding: 16, background: 'var(--card)' }}>
        <div style={{ marginBottom: 14, whiteSpace: 'pre-wrap' }}>{message}</div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          <button type="button" onClick={() => onClose(false)}>
            Cancel
          </button>
          <button type="button" ref={button} className={ok === 'Delete' ? 'danger' : 'primary'} onClick={() => onClose(true)}>
            {ok}
          </button>
        </div>
      </WorldShell>
    </div>
  );
};
