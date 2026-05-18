import { Film, Plus, Sparkles } from 'lucide-react';

import { categoryMeta, nodeCatalog } from '../data/catalog';
import { formatDuration } from '../lib/video-thumbnail';
import type { AssetItem, AssetRuntimeState, WorkflowNodeKind, WorkflowTemplate } from '../types/workflow';

type PaletteSidebarProps = {
  assets: AssetItem[];
  assetStates: Record<string, AssetRuntimeState>;
  templates: WorkflowTemplate[];
  onAddNode: (kind: WorkflowNodeKind) => void;
  onLoadTemplate: (template: WorkflowTemplate) => void;
  onPreviewAsset: (asset: AssetItem) => void;
};

function getAssetStateLabel(state: AssetRuntimeState) {
  if (state === 'ready') {
    return '可运行';
  }

  if (state === 'missing') {
    return '需重导';
  }

  return '检查中';
}

export default function PaletteSidebar({
  assets,
  assetStates,
  templates,
  onAddNode,
  onLoadTemplate,
  onPreviewAsset,
}: PaletteSidebarProps) {
  const grouped = Object.entries(categoryMeta).map(([category, meta]) => ({
    category,
    meta,
    nodes: nodeCatalog.filter((item) => item.category === category),
  }));
  const unavailableCount = assets.filter((asset) => assetStates[asset.id] === 'missing').length;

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
          <small>
            {assets.length} 个已导入
            {unavailableCount > 0 ? ` · ${unavailableCount} 个需重新导入` : ''}
          </small>
        </div>
        <div className="asset-list">
          {assets.length === 0 ? (
            <div className="empty-hint">
              从顶部导入本地视频后，这里会显示可绑定的素材。
            </div>
          ) : (
            <>
              {unavailableCount > 0 ? (
                <div className="asset-session-warning">
                  已恢复素材记录，但有 {unavailableCount} 个素材缺少当前会话文件。重新导入后才能直接预览和运行。
                </div>
              ) : null}
              {assets.map((asset) => {
                const assetState = assetStates[asset.id] ?? 'checking';

                return (
                  <button
                    className={`asset-card ${assetState === 'missing' ? 'asset-card--unavailable' : ''}`}
                    key={asset.id}
                    onClick={() => onPreviewAsset(asset)}
                    type="button"
                    title={`预览 ${asset.name}`}
                  >
                    {asset.thumbnail ? (
                      <img
                        alt={asset.name}
                        className="asset-thumbnail"
                        src={asset.thumbnail}
                      />
                    ) : (
                      <span className="asset-thumbnail-placeholder">
                        <Film size={18} />
                      </span>
                    )}
                    <div className="asset-card-info">
                      <div className="asset-card-row">
                        <strong className="asset-card-name">{asset.name}</strong>
                        <span className={`asset-state-badge asset-state-badge--${assetState}`}>
                          {getAssetStateLabel(assetState)}
                        </span>
                      </div>
                      <div className="asset-card-meta">
                        {asset.duration != null
                          ? `${formatDuration(asset.duration)} · `
                          : ''}
                        {asset.format} · {asset.sizeLabel}
                      </div>
                      {assetState === 'missing' ? (
                        <p className="asset-card-note">只恢复了素材记录，请重新导入文件本体。</p>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </>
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
