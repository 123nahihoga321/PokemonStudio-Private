import React, { useState } from 'react';
import { FileInput } from '@components/inputs/FileInput';
import { useChoosefile } from '@hooks/useChooseFile';
import { basename } from '@utils/path';

type Props = {
  /** file name without extension, as the game wants it */
  value: string;
  /** project folder, e.g. graphics/battlers */
  folder: string;
  /** with the dot, e.g. ['.png']; with several, the stored name has no extension and is not checked on disk */
  extensions: string[];
  label: string;
  onChange: (value: string) => void;
};

/**
 * A file of the project picked from disk (copied into its folder when it comes from elsewhere). Stores the name without
 * extension; shows "no file found" when the file is missing.
 */
export const ProjectFileField = ({ value, folder, extensions, label, onChange }: Props) => {
  const chooseFile = useChoosefile();
  const [busy, setBusy] = useState(false);
  const extension = extensions[0];
  const pick = (path: string) => onChange(basename(path).replace(/\.[^.]+$/, ''));
  const open = () => {
    setBusy(true);
    chooseFile(
      { name: label, extensions: extensions.map((e) => e.slice(1)), destFolderToCopy: folder },
      ({ path }) => {
        setBusy(false);
        pick(path);
      },
      () => setBusy(false),
    );
  };
  if (value && extensions.length > 1)
    return (
      <span style={{ display: 'flex', gap: 4, alignItems: 'center', flex: 1, minWidth: 0 }}>
        <code style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</code>
        <button disabled={busy} onClick={open} title={`Change ${label.toLowerCase()}`}>
          Change
        </button>
        <button onClick={() => onChange('')} title={`Clear ${label.toLowerCase()}`}>
          ✕
        </button>
      </span>
    );
  if (value)
    return (
      <div style={{ flex: 1, minWidth: 0 }}>
        <FileInput
          filePath={`${folder}/${value}${extension}`}
          name={label}
          extensions={[extension.slice(1)]}
          destFolderToCopy={folder}
          noIcon
          onFileChoosen={pick}
          onFileClear={() => onChange('')}
        />
      </div>
    );
  return (
    <button aria-label={label} disabled={busy} onClick={open}>
      Choose {label.toLowerCase()}…
    </button>
  );
};
