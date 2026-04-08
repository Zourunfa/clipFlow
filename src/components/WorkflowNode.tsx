import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  BookOpenText,
  Captions,
  Circle,
  Clapperboard,
  GitMerge,
  Mic,
  Package,
  Scissors,
  Send,
  Sparkles,
} from 'lucide-react';

import { catalogMap } from '../data/catalog';
import type { WorkflowNode } from '../types/workflow';

const iconMap = {
  book: BookOpenText,
  captions: Captions,
  clapperboard: Clapperboard,
  combine: GitMerge,
  mic: Mic,
  package: Package,
  scissors: Scissors,
  send: Send,
  sparkles: Sparkles,
};

function formatSummaryValue(value: string | number | boolean | undefined) {
  if (typeof value === 'boolean') {
    return value ? 'ON' : 'OFF';
  }

  if (value === undefined || value === null || value === '') {
    return '未设置';
  }

  return String(value);
}

export default function WorkflowNodeCard({
  data,
  selected,
}: NodeProps<WorkflowNode>) {
  const definition = catalogMap[data.kind];
  const Icon = iconMap[data.icon as keyof typeof iconMap] ?? Circle;
  const portRows = Math.max(definition.inputs.length, definition.outputs.length, 1);
  const bodyHeight = portRows * 28 + 34;

  return (
    <div
      className={`workflow-node ${selected ? 'is-selected' : ''} status-${data.status}`}
      style={{ ['--node-accent' as string]: data.accent }}
    >
      <div className="workflow-node__head">
        <div className="workflow-node__title">
          <span className="workflow-node__icon">
            <Icon size={16} />
          </span>
          <div>
            <strong>{data.title}</strong>
            <small>{data.description}</small>
          </div>
        </div>
        <div className="workflow-node__badges">
          {data.badges.map((badge) => (
            <span key={badge}>{badge}</span>
          ))}
        </div>
      </div>

      <div className="workflow-node__body" style={{ minHeight: bodyHeight }}>
        {definition.inputs.map((port, index) => (
          <div
            className="workflow-node__port workflow-node__port--left"
            key={port.id}
            style={{ top: `${72 + index * 28}px` }}
          >
            <Handle
              id={port.id}
              type="target"
              position={Position.Left}
              style={{ background: port.color }}
            />
            <span>{port.label}</span>
          </div>
        ))}

        {definition.outputs.map((port, index) => (
          <div
            className="workflow-node__port workflow-node__port--right"
            key={port.id}
            style={{ top: `${72 + index * 28}px` }}
          >
            <span>{port.label}</span>
            <Handle
              id={port.id}
              type="source"
              position={Position.Right}
              style={{ background: port.color }}
            />
          </div>
        ))}

        <div className="workflow-node__summary">
          {definition.summaryKeys.map((key) => (
            <div className="workflow-node__summary-row" key={key}>
              <span>{key}</span>
              <strong>{formatSummaryValue(data.config[key])}</strong>
            </div>
          ))}
        </div>

        {data.lastRunNote ? (
          <p className="workflow-node__note">{data.lastRunNote}</p>
        ) : null}
      </div>
    </div>
  );
}
