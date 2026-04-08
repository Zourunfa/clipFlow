import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from '@xyflow/react';
import { useEffect } from 'react';

import type { WorkflowEdge, WorkflowNode, WorkflowNodeKind } from '../types/workflow';
import WorkflowNodeCard from './WorkflowNode';

const nodeTypes = {
  workflow: WorkflowNodeCard,
};

type WorkflowCanvasProps = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  onNodesChange: (changes: NodeChange<WorkflowNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<WorkflowEdge>[]) => void;
  onConnect: (connection: Connection) => void;
  onAddNodeAtPosition: (kind: WorkflowNodeKind, position: { x: number; y: number }) => void;
  onSelectNode: (nodeId: string | null) => void;
  fitViewToken: number;
};

export default function WorkflowCanvas({
  nodes,
  edges,
  onNodesChange,
  onEdgesChange,
  onConnect,
  onAddNodeAtPosition,
  onSelectNode,
  fitViewToken,
}: WorkflowCanvasProps) {
  const { fitView, screenToFlowPosition } = useReactFlow();

  useEffect(() => {
    fitView({ duration: 280, padding: 0.18 });
  }, [fitView, fitViewToken]);

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const kind = event.dataTransfer.getData('application/clipflow-node') as WorkflowNodeKind | '';
    if (!kind) {
      return;
    }

    const position = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });

    onAddNodeAtPosition(kind, position);
  }

  function handleSelectionChange(selection: { nodes: WorkflowNode[] }) {
    onSelectNode(selection.nodes[0]?.id ?? null);
  }

  return (
    <div className="workflow-canvas" onDragOver={handleDragOver} onDrop={handleDrop}>
      <ReactFlow
        edges={edges}
        fitView
        nodeTypes={nodeTypes}
        nodes={nodes}
        onConnect={onConnect}
        onEdgesChange={onEdgesChange}
        onNodesChange={onNodesChange}
        onPaneClick={() => onSelectNode(null)}
        onSelectionChange={handleSelectionChange}
      >
        <Background color="rgba(255,255,255,0.06)" gap={32} variant={BackgroundVariant.Lines} />
        <MiniMap
          className="minimap"
          maskColor="rgba(8, 10, 18, 0.75)"
          nodeColor={(node) => String((node.data as { accent?: string }).accent ?? '#6aa3ff')}
          pannable
          zoomable
        />
        <Controls className="flow-controls" fitViewOptions={{ padding: 0.18 }} showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
