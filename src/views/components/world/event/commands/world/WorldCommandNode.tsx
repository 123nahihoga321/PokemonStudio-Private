import React from 'react';
import styled from 'styled-components';
import { useWorldLogicData } from '@components/worldLogic/worldLogicData';
import { useCommandNode } from '../../hooks/useCommandNode';
import type { CommandNodeProps } from '../CommandNodeProps';
import { summarizeWorldCommand, WORLD_COMMAND_OUTPUTS } from './worldCommandSummary';

const Summary = styled.div`
  padding: 6px 10px 10px;
  white-space: pre-line;
  color: ${({ theme }) => theme.colors.text100};
  overflow: hidden;
  max-height: 120px;
`;

const OutputLabel = styled.div`
  height: 32px;
  line-height: 32px;
  margin: 0 10px;
  text-align: right;
  color: ${({ theme }) => theme.colors.text400};
`;

/** Node of the Verdia commands: a readable summary; double-click opens the editor */
export const WorldCommandNode = ({ id, data: { dialogsRef, command, comments }, selected }: CommandNodeProps) => {
  const { CommandNode } = useCommandNode(id);
  const data = useWorldLogicData();
  const outputs = WORLD_COMMAND_OUTPUTS[command.type];
  const full = command as Parameters<typeof summarizeWorldCommand>[0];
  return (
    <CommandNode
      commandType={command.type}
      commentCount={comments.length}
      dialogsRef={dialogsRef}
      nodeId={id}
      selected={selected}
      outputCount={outputs?.length}
    >
      <Summary>{summarizeWorldCommand(full, data)}</Summary>
      {outputs?.map((label) => (
        <OutputLabel key={label}>{label}</OutputLabel>
      ))}
    </CommandNode>
  );
};
