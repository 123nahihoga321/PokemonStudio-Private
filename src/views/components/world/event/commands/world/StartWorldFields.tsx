import React from 'react';
import styled from 'styled-components';
import type { StudioEventCommandStart } from '@modelEntities/event/startCommands/start';
import { KNOWN_SIGNALS } from '@modelEntities/worldLogic';
import { useEventData } from '../../common/EventContext';
import { useCommandNode } from '../../hooks/useCommandNode';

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

/** Which state a start belongs to, and the signal of an "on signal" start (Verdia milestone 2) */
export const StartWorldFields = ({ nodeId, command }: { nodeId: string; command: Pick<StudioEventCommandStart, 'trigger' | 'state' | 'signal' | 'subject'> }) => {
  const { event } = useEventData();
  const { updateCommand } = useCommandNode<StudioEventCommandStart>(nodeId);
  const states = event?.states ?? [];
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
          <label>
            Subject
            <input aria-label="Subject" value={command.subject} placeholder="any (or fix_bridge, potion, 12…)" onChange={(e) => updateCommand({ subject: e.target.value.trim() })} />
          </label>
        </>
      )}
      {command.trigger === 'before_transition' && <span style={{ color: '#f2a65c' }}>Not run by the game yet</span>}
    </Fields>
  );
};
