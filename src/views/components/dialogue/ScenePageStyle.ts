import styled from 'styled-components';

/** The look of the scene page: text first, everything else small. One stylesheet for all rows, so a scene of 500 steps stays quick */
export const ScenePageStyle = styled.div<{ $side: number }>`
  position: relative;
  display: flex;
  flex: 1;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  outline: none;

  .writing {
    flex: 1;
    min-width: 0;
    ${({ $side }) => ($side ? 'overflow-y: auto; padding: 8px 12px 120px;' : '')}
  }
  .side {
    flex: none;
    width: ${({ $side }) => $side}px;
    box-sizing: border-box;
    overflow-y: auto;
    padding: 12px 12px 40px;
    border-left: 1px solid var(--line);
  }
  .row {
    position: relative;
  }

  /* what is said */
  .line {
    position: relative;
    display: flex;
    align-items: flex-start;
    flex-wrap: wrap;
    border-radius: 6px;
    padding: 1px 4px 1px 0;
    cursor: text;
  }
  .line:hover {
    background: var(--card);
  }
  .handle {
    flex: none;
    width: 16px;
    padding-top: 5px;
    text-align: center;
    font-size: 11px;
    letter-spacing: -2px;
    color: var(--muted);
    opacity: 0;
    cursor: grab;
    user-select: none;
  }
  .line:hover > .handle {
    opacity: 1;
  }
  && .speaker {
    flex: none;
    width: 92px;
    padding: 5px 6px 3px 2px;
    background: none;
    font-size: 13px;
    font-weight: 600;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: #a9a7ff;
  }
  && .player .speaker {
    color: #7fc7f5;
  }
  && .name .speaker {
    color: #d9b98a;
  }
  && .narrator .speaker {
    color: var(--muted);
    font-weight: 400;
    font-style: italic;
  }
  && .same .speaker {
    opacity: 0.6;
  }
  && .line:hover .speaker,
  && .line:focus-within .speaker {
    opacity: 1;
  }
  .say {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 8px;
    flex: 1;
    min-width: 0;
  }
  && textarea.words {
    field-sizing: content;
    flex: 0 1 auto;
    width: auto;
    min-width: 60px;
    max-width: 100%;
    padding: 4px 2px;
    border: 0;
    border-radius: 0;
    background: none;
    resize: none;
    overflow: hidden;
    font-size: 14px;
    line-height: 20px;
  }
  && textarea.words::placeholder,
  && .path-head input::placeholder {
    color: var(--muted);
    opacity: 0.7;
  }
  .narrator textarea.words {
    font-style: italic;
  }
  .note {
    max-width: 260px;
    padding: 0 7px;
    border-radius: 9px;
    background: var(--line);
    color: var(--muted);
    font-size: 11px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mark {
    color: var(--warning);
    cursor: help;
  }
  && .gear {
    flex: none;
    padding: 3px 6px;
    background: none;
    opacity: 0;
  }
  && .line > .gear {
    position: absolute;
    top: 1px;
    right: 2px;
  }
  && .line:hover > .gear,
  && .line:focus-within > .gear,
  && .path-head:hover > .gear,
  && .path-head:focus-within > .gear {
    opacity: 1;
  }
  .ask {
    flex-basis: 100%;
    padding: 4px 6px 6px 108px;
    color: var(--muted);
  }

  /* everything else */
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 3px 4px 3px 16px;
  }
  && .chip {
    max-width: 100%;
    padding: 2px 9px 2px 7px;
    border-radius: 11px;
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--text);
    font-size: 12px;
    line-height: 18px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  && .chip .icon,
  .entry .icon {
    display: inline-block;
    min-width: 14px;
    text-align: center;
    color: #a9a7ff;
  }
  && .chip.wrong {
    border-color: var(--warning);
    color: var(--warning);
  }
  && .chip.picked {
    border-color: var(--primary);
    background: var(--primary-soft);
  }
  .line.picked {
    box-shadow: inset 2px 0 0 var(--primary);
  }
  &:focus .line.picked,
  &:focus .path.picked {
    background: var(--primary-soft);
  }

  /* between two steps */
  && .plus {
    position: absolute;
    z-index: 2;
    left: -3px;
    bottom: -10px;
    width: 20px;
    height: 20px;
    padding: 0;
    border-radius: 10px;
    line-height: 18px;
    background: var(--line);
    opacity: 0;
  }
  && .plus.first {
    top: -10px;
    bottom: auto;
  }
  .row:hover > .plus,
  .end:hover > .plus,
  && .plus:focus-visible {
    opacity: 1;
  }
  /* a row under the mouse that has rows inside shows only theirs */
  .row:has(.row:hover) > .plus {
    opacity: 0;
  }
  && .plus:hover {
    background: var(--primary);
    color: var(--text);
  }
  .end {
    position: relative;
    padding: 5px 4px 5px 18px;
    border-radius: 6px;
    color: var(--muted);
    opacity: 0.75;
    cursor: text;
  }
  .end:hover {
    background: var(--card);
    opacity: 1;
  }

  /* paths */
  .paths {
    padding: 2px 0 4px 16px;
  }
  .path {
    border-radius: 8px;
    border: 1px solid var(--line);
    padding: 4px 6px 6px;
    background: rgba(0, 0, 0, 0.14);
  }
  .path.picked {
    border-color: var(--primary);
  }
  .path-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    margin-bottom: 2px;
  }
  .path-head .title {
    font-weight: 600;
    color: var(--muted);
  }
  && .path-head input[data-words] {
    flex: 1;
    min-width: 90px;
    padding: 3px 2px;
    border-color: transparent;
    background: none;
    font-size: 14px;
    font-weight: 600;
  }
  .path-head .note {
    cursor: pointer;
  }
  && .fold {
    padding: 2px 4px;
    background: none;
  }
  .folded {
    padding: 2px 4px 2px 22px;
    cursor: pointer;
  }
  .hint {
    margin-top: 4px;
    font-size: 12px;
  }
  .path-foot {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-top: 3px;
  }
  && .path-foot button {
    padding: 1px 8px;
    background: none;
  }
  && .path-foot button.picked {
    background: var(--primary-soft);
    color: var(--primary);
  }
  .tabs {
    display: flex;
    gap: 2px;
    flex-wrap: wrap;
    margin-bottom: 3px;
  }
  && .tabs button {
    max-width: 180px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  && .tabs button.current {
    background: var(--primary-soft);
    color: var(--primary);
  }

  /* headings */
  .heading {
    display: flex;
    align-items: center;
    gap: 2px;
    margin: 10px 0 2px;
    border-bottom: 1px solid var(--line);
  }
  && .heading input {
    flex: 1;
    border-color: transparent;
    background: none;
    font-size: 15px;
    font-weight: 600;
  }

  /* where there is little room the name stands above the words */
  .narrow .line > .speaker {
    width: calc(100% - 44px);
    padding-bottom: 0;
  }
  .narrow .line > .say {
    flex-basis: calc(100% - 16px);
    padding-left: 16px;
  }
  .narrow .line.same > .speaker,
  .narrow .line.same > .handle {
    display: none;
  }
  .narrow .ask {
    padding-left: 16px;
  }

  /* menus, settings */
  .step-menu {
    position: absolute;
    z-index: 30;
    top: 100%;
    left: 16px;
    width: min(300px, calc(100% - 16px));
    box-sizing: border-box;
    padding: 6px;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--card);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    cursor: default;
  }
  .steps > .step-menu {
    position: relative;
    top: 0;
    margin: 4px 0 8px;
  }
  .step-menu input {
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 4px;
  }
  .step-menu .found {
    max-height: 280px;
    overflow-y: auto;
  }
  .step-menu .group {
    padding: 6px 6px 2px;
    font-size: 11px;
    color: var(--muted);
  }
  .step-menu .entry {
    padding: 4px 6px;
    border-radius: 6px;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .step-menu .entry.current {
    background: var(--primary-soft);
  }
  .settings-head {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
  }
  .settings .play-from {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid var(--line);
    font-size: 12px;
  }
  .settings .form {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
    margin-bottom: 6px;
  }
  && .settings .form input[type='number'] {
    width: 58px !important;
  }
  /* a file has a row of its own */
  .settings .form > span:has(> code),
  .settings .form > div {
    flex: 1 0 100% !important;
  }
  .settings .form > strong {
    display: none;
  }
  .poses {
    display: grid;
    grid-template-columns: repeat(4, 48px);
    gap: 2px;
    margin: 6px 0;
  }
  .poses button {
    display: flex;
    align-items: flex-end;
    justify-content: center;
    width: 48px;
    height: 48px;
    padding: 2px;
    opacity: 0.6;
  }
  .poses button[aria-pressed='true'] {
    opacity: 1;
    border-color: var(--primary);
  }
  .extra {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }
  .extra > span:first-child {
    width: 100%;
  }
  .extras {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 12px 0;
    padding-top: 8px;
    border-top: 1px solid var(--line);
  }
  .settings .hint {
    margin-top: 6px;
    padding-left: 8px;
    border-left: 2px solid var(--warning);
  }
  .settings-below {
    margin: 4px 0 8px 16px;
    padding: 8px;
    border-radius: 8px;
    border-left: 2px solid var(--primary);
    background: var(--panel);
  }
  .keys {
    margin-top: 24px;
    font-size: 12px;
    line-height: 20px;
  }
  kbd {
    font: inherit;
    padding: 0 5px;
    border-radius: 4px;
    background: var(--field);
  }
  .unread {
    margin-bottom: 8px;
    padding: 8px;
    border-radius: 8px;
    background: var(--panel);
  }

  /* where something that is dragged goes */
  .line.drop-before,
  .end.drop-before {
    box-shadow: inset 0 2px 0 var(--primary);
  }
  .line.drop-after {
    box-shadow: inset 0 -2px 0 var(--primary);
  }
  && .chip.drop-before {
    box-shadow: -3px 0 0 var(--primary);
  }
  && .chip.drop-after {
    box-shadow: 3px 0 0 var(--primary);
  }
  && .chip.drop-onto,
  .together.drop-onto {
    outline: 2px solid var(--primary);
    outline-offset: 1px;
  }

  /* at the same time (H5.4) */
  .together {
    position: relative;
    margin: 2px 4px 8px 16px;
    padding: 4px 6px 6px;
    border-radius: 8px;
    border-left: 2px solid var(--primary);
    background: var(--panel);
    overflow: hidden;
  }
  .together .axis {
    position: relative;
    height: 16px;
    font-size: 10px;
    color: var(--muted);
  }
  .together .axis span {
    position: absolute;
    padding-left: 3px;
    border-left: 1px solid var(--line);
  }
  .together-row {
    position: relative;
    border-top: 1px solid var(--line);
  }
  .together-row .who {
    position: absolute;
    left: 0;
    top: 4px;
    padding-right: 6px;
    font-size: 11px;
    line-height: 16px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  && .part {
    position: absolute;
    height: 22px;
    padding: 0 8px 0 5px;
    border-radius: 5px;
    border: 1px solid var(--line);
    background: var(--card);
    color: var(--text);
    font-size: 11px;
    line-height: 19px;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  && .part.hangs {
    border-left: 3px solid var(--primary);
  }
  && .part.unknown {
    border-style: dashed;
  }
  && .part.wrong {
    border-color: var(--warning);
    color: var(--warning);
  }
  && .part.picked {
    border-color: var(--primary);
    background: var(--primary-soft);
  }
  && .part.dragged {
    z-index: 2;
    cursor: grabbing;
    opacity: 0.85;
  }
  .part .grip {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 7px;
    cursor: ew-resize;
    border-right: 3px solid var(--line);
  }
  .together .hang {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 0;
    border-left: 2px solid var(--primary);
    pointer-events: none;
  }
  .together-foot {
    display: flex;
    gap: 8px;
    align-items: center;
    padding-top: 6px;
    border-top: 1px solid var(--line);
    font-size: 11px;
  }
  .part-start {
    padding-bottom: 6px;
    margin-bottom: 6px;
    border-bottom: 1px solid var(--line);
  }
  .skip {
    display: block;
    margin: 12px 0 0 12px;
    font-size: 12px;
  }
`;
