import { GraphToolbar } from '@components/graph/GraphToolbar';
import { GRAPH_CONNECTION_LINE, GRAPH_EDGE_TYPES } from '@components/graph/GraphEdge';
import { DELETE_KEYS } from '@components/graph/graphKeys';
import { selectedOnTop } from '@components/graph/useArrowDrag';
import { CommandLibrary } from '@components/world/event/commandLibrary/CommandLibrary';
import { EventProvider } from '@components/world/event/common/EventContext';
import { StudioEvent } from '@modelEntities/event/event';
import type { CommandId } from '@modelEntities/event/globalCommand';
import { useDialogsRef } from '@src/hooks/useDialogsRef';
import { EVENT_GRID_SIZE } from '@utils/events/EventUtils';
import { Background, Controls, ReactFlow, ReactFlowProvider } from '@xyflow/react';
import { default as React, useMemo, useRef } from 'react';
import styled from 'styled-components';
import { CommandEditorAndDeletionKeys, CommandEditorOverlay } from './commands/editors/CommandEditorOverlay';
import { CommandToNodes } from './common/CommandToNodes';
import { useEventFlow } from './hooks/useEventFlow';
import { useEventGraphMenu } from './hooks/useEventGraphMenu';
import { EventWorldPanel } from './world/EventWorldPanel';

const EventEditorContainer = styled.div`
  display: flex;
  flex-direction: row;
  width: 100%;
  height: 100%;
  color: ${({ theme }) => theme.colors.text400};

  .eventflow {
    width: 100%;
    height: 100%;
    background-color: rgb(17, 18, 19);

    .react-flow__pane:has(.react-flow__connectionline) {
      cursor: grabbing;
    }
  }
`;

type EventFlowProps = {
  event: StudioEvent;
};

const EventFlow = ({ event }: EventFlowProps) => {
  const dialogsRef = useDialogsRef<CommandEditorAndDeletionKeys>();
  const nodeTypes = useMemo(() => CommandToNodes, []);
  const eventFlowRef = useRef<HTMLDivElement>(null);
  const {
    currentEditedNode,
    nodes,
    edges,
    arrowDrag,
    history,
    onCopy,
    onPaste,
    onDragOver,
    onDragLeave,
    onDrop,
    onNodesChange,
    onEdgesChange,
    onBeforeDelete,
    onDelete,
    isValidConnection,
  } = useEventFlow(event, eventFlowRef, dialogsRef);
  const { menu, ...menuHandlers } = useEventGraphMenu({ dialogsRef, history, onCopy, onPaste });

  return (
    <EventEditorContainer>
      <EventWorldPanel event={event} />
      <div className="eventflow">
        <ReactFlow
          ref={eventFlowRef}
          nodes={nodes}
          edges={selectedOnTop(edges)}
          nodeTypes={nodeTypes}
          edgeTypes={GRAPH_EDGE_TYPES}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          {...arrowDrag}
          {...menuHandlers}
          deleteKeyCode={DELETE_KEYS}
          onDelete={onDelete}
          onBeforeDelete={onBeforeDelete}
          onDrop={onDrop}
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          isValidConnection={isValidConnection}
          connectionLineStyle={GRAPH_CONNECTION_LINE}
          fitView
          snapToGrid
          snapGrid={[EVENT_GRID_SIZE, EVENT_GRID_SIZE]}
          minZoom={0.1}
          maxZoom={1}
        >
          <GraphToolbar {...history} />
          {menu}
          <Controls position="bottom-right" />
          <Background gap={EVENT_GRID_SIZE} offset={EVENT_GRID_SIZE} color="#6c707b" />
        </ReactFlow>
      </div>
      <CommandLibrary />
      <CommandEditorOverlay ref={dialogsRef} commandId={currentEditedNode as CommandId | undefined} event={event} />
    </EventEditorContainer>
  );
};

type EventEditorProps = {
  event: StudioEvent;
};

export const EventEditor = ({ event }: EventEditorProps) => {
  return (
    <ReactFlowProvider>
      <EventProvider event={event}>
        <EventFlow event={event} />
      </EventProvider>
    </ReactFlowProvider>
  );
};
