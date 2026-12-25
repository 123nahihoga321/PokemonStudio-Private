import type { StudioEventCommandConnection } from '@modelEntities/event/command';
import type { CommandId, ConnectionId } from '@modelEntities/event/globalCommand';

// Outputs of the event node "Conversation": one per outcome word (top first), then "ended" at the bottom.
// Handles are numbered from the bottom like every multi-output node (the game reads them the same way:
// outcome i of n is Sright_(n - i), "ended" is Sright_0). A node with no outcome has the single default output.

export const ENDED_OUTPUT = 'ended';

export const conversationOutputLabels = (outcomes: string[]) => (outcomes.length ? [...outcomes, ENDED_OUTPUT] : undefined);

/** Handle id of an output label */
export const conversationHandle = (outcomes: string[], label: string): string | undefined => {
  const labels = conversationOutputLabels(outcomes);
  if (!labels) return label === ENDED_OUTPUT ? 'Sright_default' : undefined;
  const index = labels.indexOf(label);
  return index < 0 ? undefined : `Sright_${labels.length - 1 - index}`;
};

/** Output label of a handle id */
export const conversationHandleLabel = (outcomes: string[], handle: string): string | undefined => {
  const labels = conversationOutputLabels(outcomes);
  if (!labels) return handle === 'Sright_default' || handle === 'Sright_0' ? ENDED_OUTPUT : undefined;
  const slot = handle === 'Sright_default' ? 0 : Number(/^Sright_(\d+)$/.exec(handle)?.[1] ?? -1);
  return labels[labels.length - 1 - slot];
};

/**
 * Connections after the conversation's outcomes changed: each wire stays on the output with the same word; wires of
 * outcomes that no longer exist are dropped.
 */
export const remapConversationConnections = (
  commandId: string,
  connections: Partial<Record<ConnectionId, StudioEventCommandConnection>>,
  oldOutcomes: string[],
  newOutcomes: string[],
) => {
  const result: Partial<Record<ConnectionId, StudioEventCommandConnection>> = {};
  let dropped = 0;
  Object.values(connections).forEach((connection) => {
    if (!connection) return;
    const label = conversationHandleLabel(oldOutcomes, connection.sourceHandle);
    const handle = label ? conversationHandle(newOutcomes, label) : undefined;
    if (!handle) {
      dropped++;
      return;
    }
    const id = `${commandId}${handle}-${connection.target}${connection.targetHandle}` as ConnectionId;
    result[id] = { ...connection, sourceHandle: handle, target: connection.target as CommandId };
  });
  return { connections: result, dropped };
};

export const sameOutcomes = (a: string[], b: string[]) => a.length === b.length && a.every((word, i) => word === b[i]);
