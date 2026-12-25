import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import styled from 'styled-components';

export type GraphMenuItem = { label: string; keys?: string; danger?: boolean; disabled?: boolean; run: () => void };
type OpenMenu = { x: number; y: number; items: GraphMenuItem[] };

const Menu = styled.div`
  position: fixed;
  z-index: 20;
  min-width: 190px;
  padding: 4px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.dark24};
  background: ${({ theme }) => theme.colors.dark16};
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);

  && button {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    width: 100%;
    padding: 7px 10px;
    border: none;
    border-radius: 5px;
    background: none;
    color: ${({ theme }) => theme.colors.text100};
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;

    &:hover:not(:disabled),
    &:focus-visible {
      background: ${({ theme }) => theme.colors.dark22};
      outline: none;
    }

    &:disabled {
      color: ${({ theme }) => theme.colors.text600};
      cursor: default;
    }

    &.danger:not(:disabled) {
      color: ${({ theme }) => theme.colors.dangerBase};
    }

    .keys {
      color: ${({ theme }) => theme.colors.text500};
    }
  }
`;

/** Right-click menu of a graph. Render `menu` inside <ReactFlow>, open it from the onXxxContextMenu handlers */
export const useGraphMenu = () => {
  const [open, setOpen] = useState<OpenMenu | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const openMenu = useCallback((event: MouseEvent | React.MouseEvent, items: GraphMenuItem[]) => {
    event.preventDefault();
    setOpen({ x: event.clientX, y: event.clientY, items });
  }, []);
  return { openMenu, menu: open && <GraphMenu key={`${open.x},${open.y}`} {...open} onClose={close} /> };
};

const GraphMenu = ({ x, y, items, onClose }: OpenMenu & { onClose: () => void }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });

  // stay inside the window
  useLayoutEffect(() => {
    const box = ref.current?.getBoundingClientRect();
    if (box) setPosition({ left: Math.max(4, Math.min(x, window.innerWidth - box.width - 8)), top: Math.max(4, Math.min(y, window.innerHeight - box.height - 8)) });
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [x, y]);

  useEffect(() => {
    const outside = (event: Event) => !(event.target instanceof Node && ref.current?.contains(event.target)) && onClose();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement) + (event.key === 'ArrowDown' ? 1 : -1);
      buttons[(at + buttons.length) % buttons.length]?.focus();
    };
    // capture: the canvas keeps its mouse events to itself
    window.addEventListener('mousedown', outside, true);
    window.addEventListener('wheel', outside, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('mousedown', outside, true);
      window.removeEventListener('wheel', outside, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  return (
    <Menu ref={ref} role="menu" className="nodrag nopan nowheel" style={position} onContextMenu={(event) => event.preventDefault()}>
      {items.map(({ label, keys, danger, disabled, run }) => (
        <button
          key={label}
          type="button"
          role="menuitem"
          className={danger ? 'danger' : undefined}
          disabled={disabled}
          onClick={(event) => {
            event.stopPropagation();
            onClose();
            run();
          }}
        >
          <span>{label}</span>
          {keys && <span className="keys">{keys}</span>}
        </button>
      ))}
    </Menu>
  );
};
