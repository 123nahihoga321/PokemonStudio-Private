import React from 'react';
import styled from 'styled-components';
import type { StudioEventCommandStart } from '@modelEntities/event/startCommands/start';
import type { StudioQuest } from '@modelEntities/quest';
import { KNOWN_SIGNALS } from '@modelEntities/worldLogic';
import { useGlobalState } from '@src/GlobalStateProvider';
import { useEventData } from '../../common/EventContext';
import { useCommandNode } from '../../hooks/useCommandNode';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';

const Fields = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0 6px 6px;

  label {
    display: flex;
    align-items: center;
    gap: 6px;
    color: ${({ theme }) => theme.colors.text400};
  }

  select,
  input {
    flex: 1;
    min-width: 0;
    font: inherit;
    color: ${({ theme }) => theme.colors.text100};
    background: ${({ theme }) => theme.colors.dark12};
    border: 1px solid ${({ theme }) => theme.colors.dark20};
    border-radius: 6px;
    padding: 4px 6px;
  }
`;

/** What a quest signal says besides the quest: a start can wait for one stage, objective or ending (milestone 4) */
const DETAIL_KINDS: Record<string, { label: string; words: (quest: StudioQuest | undefined) => string[] }> = {
  'quest.stage': { label: 'Stage', words: (quest) => quest?.verdia?.stages.map((stage) => stage.key) ?? [] },
  'quest.objective': { label: 'Objective', words: (quest) => quest?.objectives.flatMap((o) => (o.verdia ? [o.verdia.key] : [])) ?? [] },
  'quest.finished': { label: 'Ending', words: (quest) => quest?.verdia?.endings.map((ending) => ending.key) ?? [] },
};

/** Which state a start belongs to, and the signal of an "on signal" start (Verdia milestone 2) */
export const StartWorldFields = ({ nodeId, command }: { nodeId: string; command: Pick<StudioEventCommandStart, 'trigger' | 'state' | 'signal' | 'subject' | 'detail'> }) => {
  const { event } = useEventData();
  const { updateCommand } = useCommandNode<StudioEventCommandStart>(nodeId);
  const [globalState] = useGlobalState();
  const { places } = useWorldLogicData();
  const states = event?.states ?? [];
  const wordKind = DETAIL_KINDS[command.signal];
  const quests = globalState.projectData.quests ?? {};
  const quest = quests[command.subject];
  const missing = command.state !== 'any' && !states.some((state) => state.id === command.state);
  return (
    <Fields className="nodrag nowheel">
      <label>
        State
        <select aria-label="State" value={command.state} onChange={(e) => updateCommand({ state: e.target.value })}>
          <option value="any">Every state</option>
          {states.map((state) => (
            <option key={state.id} value={state.id}>
              {state.name || state.id}
            </option>
          ))}
          {missing && <option value={command.state}>⚠ deleted state</option>}
        </select>
      </label>
      {command.trigger === 'signal' && (
        <>
          <label>
            Signal
            <input
              aria-label="Signal"
              list="verdia-known-signals"
              value={command.signal}
              placeholder="quest.finished"
              onChange={(e) => updateCommand({ signal: e.target.value.trim() })}
            />
            <datalist id="verdia-known-signals">
              {KNOWN_SIGNALS.map((signal) => (
                <option key={signal} value={signal} />
              ))}
            </datalist>
          </label>
          {command.signal === 'place.entered' ? (
          <label>
            Where
            <select aria-label="Subject" value={command.subject} onChange={(e) => updateCommand({ subject: e.target.value, detail: '' })}>
              <option value="">any spot or area</option>
              {command.subject && !places.some((place) => place.id === command.subject) && <option value={command.subject}>{command.subject} (missing)</option>}
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.label}
                </option>
              ))}
            </select>
          </label>
          ) : (
          <label>
            Subject
            <input
              aria-label="Subject"
              list={command.signal.startsWith('quest.') ? 'verdia-quest-symbols' : undefined}
              value={command.subject}
              placeholder="any (or fix_bridge, potion, 12…)"
              onChange={(e) => updateCommand({ subject: e.target.value.trim(), detail: '' })}
            />
            <datalist id="verdia-quest-symbols">
              {Object.keys(quests).map((symbol) => (
                <option key={symbol} value={symbol} />
              ))}
            </datalist>
          </label>
          )}
          {wordKind && (
            <label>
              {wordKind.label}
              <select aria-label="Detail" value={command.detail ?? ''} onChange={(e) => updateCommand({ detail: e.target.value })}>
                <option value="">any</option>
                {command.detail && !wordKind.words(quest).includes(command.detail) && <option value={command.detail}>{command.detail} (missing)</option>}
                {wordKind.words(quest).map((word) => (
                  <option key={word} value={word}>
                    {word}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      {command.trigger === 'before_transition' && <span style={{ color: '#f2a65c' }}>Not run by the game yet</span>}
    </Fields>
  );
};
