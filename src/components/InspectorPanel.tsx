import { Trash2 } from 'lucide-react';

import { catalogMap } from '../data/catalog';
import type { AssetItem, ConfigField, WorkflowNode } from '../types/workflow';

type InspectorPanelProps = {
  node: WorkflowNode | null;
  assets: AssetItem[];
  onChangeConfig: (key: string, value: string | number | boolean) => void;
  onDeleteNode: () => void;
};

function FieldControl({
  field,
  value,
  assets,
  onChange,
}: {
  field: ConfigField;
  value: string | number | boolean | undefined;
  assets: AssetItem[];
  onChange: (value: string | number | boolean) => void;
}) {
  if (field.type === 'textarea') {
    return (
      <textarea
        className="inspector-input inspector-input--textarea"
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder}
        value={typeof value === 'string' ? value : ''}
      />
    );
  }

  if (field.type === 'text') {
    return (
      <input
        className="inspector-input"
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder}
        type="text"
        value={typeof value === 'string' ? value : ''}
      />
    );
  }

  if (field.type === 'number') {
    return (
      <input
        className="inspector-input"
        max={field.max}
        min={field.min}
        onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
        step={field.step}
        type="number"
        value={typeof value === 'number' ? value : value === '' ? '' : Number(value ?? 0)}
      />
    );
  }

  if (field.type === 'toggle') {
    return (
      <label className="toggle-field">
        <input
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          type="checkbox"
        />
        <span>启用</span>
      </label>
    );
  }

  if (field.type === 'select') {
    return (
      <select
        className="inspector-input"
        onChange={(event) => onChange(event.target.value)}
        value={typeof value === 'string' ? value : ''}
      >
        {field.options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }

  return (
    <select
      className="inspector-input"
      onChange={(event) => onChange(event.target.value)}
      value={typeof value === 'string' ? value : ''}
    >
      <option value="">选择一个本地视频素材</option>
      {assets.map((asset) => (
        <option key={asset.id} value={asset.id}>
          {asset.name}
        </option>
      ))}
    </select>
  );
}

export default function InspectorPanel({
  node,
  assets,
  onChangeConfig,
  onDeleteNode,
}: InspectorPanelProps) {
  if (!node) {
    return (
      <aside className="inspector-panel">
        <div className="panel-section__header">
          <span>工作流检查器</span>
        </div>
        <div className="empty-state">
          <strong>选择一个节点以查看参数</strong>
          <p>
            这里会显示节点的端口、默认值和可编辑参数。当前 demo 的执行器是本地模拟版，后续可以直接接入
            FFmpeg 与 Electron。
          </p>
        </div>
      </aside>
    );
  }

  const definition = catalogMap[node.data.kind];

  return (
    <aside className="inspector-panel">
      <div className="panel-section__header">
        <span>{node.data.title}</span>
        <button className="danger-button" onClick={onDeleteNode} type="button">
          <Trash2 size={14} />
          删除
        </button>
      </div>

      <div className="inspector-hero">
        <strong>{node.data.description}</strong>
        <span>{node.data.status === 'idle' ? '等待编排' : `状态：${node.data.status}`}</span>
      </div>

      <section className="inspector-section">
        <div className="inspector-section__title">配置</div>
        {definition.fields.map((field) => (
          <label className="inspector-field" key={field.key}>
            <div className="inspector-label">
              <span>
                {field.label}
                {field.required ? ' *' : ''}
              </span>
              {field.helper ? <small>{field.helper}</small> : null}
            </div>
            <FieldControl
              assets={assets}
              field={field}
              onChange={(value) => onChangeConfig(field.key, value)}
              value={node.data.config[field.key]}
            />
          </label>
        ))}
      </section>

      <section className="inspector-section">
        <div className="inspector-section__title">端口</div>
        <div className="port-summary">
          {definition.inputs.map((port) => (
            <div className="port-chip" key={port.id}>
              <span className="port-chip__dot" style={{ background: port.color }} />
              输入 · {port.label}
            </div>
          ))}
          {definition.outputs.map((port) => (
            <div className="port-chip" key={port.id}>
              <span className="port-chip__dot" style={{ background: port.color }} />
              输出 · {port.label}
            </div>
          ))}
        </div>
      </section>
    </aside>
  );
}
