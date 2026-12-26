import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';

/** Page frame of the world pages; Studio's theme tokens only (same look as the Story events page) */
export const WorldShell = styled.div`
  --card: ${({ theme }) => theme.colors.dark16};
  --panel: ${({ theme }) => theme.colors.dark12};
  --field: ${({ theme }) => theme.colors.dark8};
  --line: ${({ theme }) => theme.colors.dark22};
  --text: ${({ theme }) => theme.colors.text100};
  --muted: ${({ theme }) => theme.colors.text400};
  --primary: ${({ theme }) => theme.colors.primaryBase};
  --primary-soft: ${({ theme }) => theme.colors.primarySoft};
  --warning: ${({ theme }) => theme.colors.warningBase};
  --danger: ${({ theme }) => theme.colors.dangerBase};
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  color: var(--text);
  font-size: 13px;
  h3 { font-weight: 600; margin: 0 0 6px; }
  button { font: inherit; font-size: 12px; cursor: pointer; border: 0; border-radius: 6px; padding: 5px 10px; color: var(--muted); background: ${({ theme }) => theme.colors.dark20}; }
  button:hover:not(:disabled) { background: var(--line); color: var(--text); }
  button:disabled { opacity: 0.5; cursor: default; }
  button.primary { background: var(--primary); color: var(--text); }
  button.primary:hover:not(:disabled) { background: ${({ theme }) => theme.colors.primaryHover}; }
  button.danger:hover:not(:disabled) { background: var(--danger); color: var(--text); }
  button.tab { background: transparent; font-size: 13px; padding: 6px 14px; }
  button.tab:disabled { background: var(--primary-soft); color: var(--primary); opacity: 1; font-weight: 600; }
  input, select, textarea { font: inherit; color: var(--text); background: var(--field); border: 1px solid var(--line); border-radius: 6px; padding: 4px 6px; min-width: 0; }
  input:focus, select:focus, textarea:focus { outline: none; border-color: var(--primary); }
  textarea { width: 100%; resize: vertical; box-sizing: border-box; }
  code { background: var(--field); padding: 1px 5px; border-radius: 4px; }
  .muted { color: var(--muted); }
  .warn { color: var(--warning); }
`;

/** A titled block */
export const WorldSection = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
  <div style={{ background: 'var(--panel)', borderRadius: 10, padding: 12, marginBottom: 12 }}>
    <h3 style={{ margin: 0 }}>{title}</h3>
    {hint && <div className="muted" style={{ marginBottom: 8 }}>{hint}</div>}
    {children}
  </div>
);

type VirtualListProps<T> = {
  items: T[];
  rowHeight: number;
  height: number | string;
  renderRow: (item: T, index: number) => React.ReactNode;
  getKey: (item: T, index: number) => string | number;
  /** index kept in view (e.g. the selected row) */
  scrollToIndex?: number;
};

/** Fixed-height rows; only the visible rows (plus a few) are in the DOM, so lists of 10,000 entries stay fast */
export const VirtualList = <T,>({ items, rowHeight, height, renderRow, getKey, scrollToIndex }: VirtualListProps<T>) => {
  const ref = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(600);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const measure = () => setViewport(node.clientHeight || 600);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    const node = ref.current;
    if (!node || scrollToIndex === undefined || scrollToIndex < 0) return;
    const top = scrollToIndex * rowHeight;
    if (top < node.scrollTop || top + rowHeight > node.scrollTop + viewport) {
      node.scrollTop = Math.max(0, top - viewport / 3);
      setScrollTop(node.scrollTop);
    }
  }, [scrollToIndex, rowHeight, viewport]);
  const overscan = 8;
  const first = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan);
  const last = Math.min(items.length, Math.ceil((scrollTop + viewport) / rowHeight) + overscan);
  return (
    <div ref={ref} style={{ height, overflowY: 'auto', position: 'relative' }} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
      <div style={{ height: items.length * rowHeight, position: 'relative' }}>
        {items.slice(first, last).map((item, i) => (
          <div key={getKey(item, first + i)} style={{ position: 'absolute', top: (first + i) * rowHeight, left: 0, right: 0, height: rowHeight }}>
            {renderRow(item, first + i)}
          </div>
        ))}
      </div>
    </div>
  );
};

type CommitInputProps = {
  value: string;
  /** stores the text (cleaned up as needed); the field then shows the stored value again */
  onCommit: (text: string) => string | null | void;
  placeholder?: string;
  title?: string;
  style?: React.CSSProperties;
  type?: 'text' | 'number';
  ariaLabel?: string;
};

/** Text field that changes the data when you leave it or press Enter (so half-typed names are never saved) */
export const CommitInput = ({ value, onCommit, placeholder, title, style, type = 'text', ariaLabel }: CommitInputProps) => {
  // null = not being edited, so the field always shows the stored value (also after undo or another change elsewhere)
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  const commit = () => {
    setDraft(null);
    if (draft === null || draft === value) return;
    onCommit(draft);
  };
  return (
    <input
      type={type}
      value={text}
      placeholder={placeholder}
      title={title}
      aria-label={ariaLabel ?? placeholder}
      style={style}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
};

/** Keeps a world page's crash inside the page, with the message and a retry button */
export class WorldBoundary extends React.Component<{ title: string; children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ padding: 16 }}>
        <h3>{this.props.title} hit a problem</h3>
        <pre style={{ whiteSpace: 'pre-wrap' }} className="muted">
          {error.message}
        </pre>
        <button onClick={() => this.setState({ error: null })}>Try again</button>
      </div>
    );
  }
}

/** A text of a dialog file, saved when the field is left */
export const TextField = ({
  value,
  onCommit,
  placeholder,
  ariaLabel = placeholder,
  multiline,
  style,
}: {
  value: string;
  onCommit: (text: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  multiline?: boolean;
  style?: React.CSSProperties;
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  if (multiline)
    return (
      <textarea aria-label={ariaLabel} rows={2} placeholder={placeholder} value={draft ?? value} style={style} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
    );
  return (
    <input
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft ?? value}
      style={style}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') setDraft(null);
      }}
    />
  );
};
