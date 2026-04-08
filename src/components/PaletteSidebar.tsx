import { Plus, Sparkles } from 'lucide-react';

import { categoryMeta, nodeCatalog } from '../data/catalog';
import type { AssetItem, WorkflowNodeKind, WorkflowTemplate } from '../types/workflow';

type PaletteSidebarProps = {
  assets: AssetItem[];
  templates: WorkflowTemplate[];
  onAddNode: (kind: WorkflowNodeKind) => void;
  onLoadTemplate: (template: WorkflowTemplate) => void;
};

export default function PaletteSidebar({
  assets,
  templates,
  onAddNode,
  onLoadTemplate,
}: PaletteSidebarProps) {
  const grouped = Object.entries(categoryMeta).map(([category, meta]) => ({
    category,
    meta,
    nodes: nodeCatalog.filter((item) => item.category === category),
  }));

  function handleDragStart(event: React.DragEvent<HTMLButtonElement>, kind: WorkflowNodeKind) {
    event.dataTransfer.setData('application/clipflow-node', kind);
    event.dataTransfer.effectAllowed = 'move';
  }

  return (
    <aside className="palette-sidebar">
      <section className="panel-section">
        <div className="panel-section__header">
          <span>模板</span>
          <small>{templates.length} 个</small>
        </div>
        <div className="template-stack">
          {templates.map((template) => (
            <button
              className="template-card"
              key={template.id}
              onClick={() => onLoadTemplate(template)}
              type="button"
            >
              <div>
                <strong>{template.name}</strong>
                <p>{template.summary}</p>
              </div>
              <Sparkles size={14} />
            </button>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="panel-section__header">
          <span>素材</span>
          <small>{assets.length} 个已导入</small>
        </div>
        <div className="asset-list">
          {assets.length === 0 ? (
            <div className="empty-hint">
              从顶部导入本地视频后，这里会显示可绑定的素材。
            </div>
          ) : (
            assets.map((asset) => (
              <div className="asset-card" key={asset.id}>
                <strong>{asset.name}</strong>
                <span>
                  {asset.format} · {asset.sizeLabel}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {grouped.map((group) => (
        <section className="panel-section" key={group.category}>
          <div className="panel-section__header">
            <span style={{ color: group.meta.accent }}>{group.meta.label}</span>
          </div>
          <div className="node-palette">
            {group.nodes.map((item) => (
              <button
                className="palette-item"
                draggable
                key={item.kind}
                onClick={() => onAddNode(item.kind)}
                onDragStart={(event) => handleDragStart(event, item.kind)}
                type="button"
              >
                <div>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <Plus size={14} />
              </button>
            ))}
          </div>
        </section>
      ))}
    </aside>
  );
}
