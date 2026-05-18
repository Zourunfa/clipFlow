import { addEdge, useEdgesState, useNodesState, type Connection } from '@xyflow/react';
import { useEffect, useRef, useState } from 'react';

import InspectorPanel from './components/InspectorPanel';
import PaletteSidebar from './components/PaletteSidebar';
import RunConsole from './components/RunConsole';
import TimelinePanel from './components/TimelinePanel';
import TopBar from './components/TopBar';
import VcNoticeBanner from './components/VcNoticeBanner';
import VideoPreviewModal from './components/VideoPreviewModal';
import WorkflowCanvas from './components/WorkflowCanvas';
import { useWorkflowRunner } from './hooks/useWorkflowRunner';
import { registerAssetBlob } from './lib/asset-file';
import { canResolveAssetSource, primeAssetSource } from './lib/asset-session';
import { subscribeVcStatus } from './lib/desktop-runtime';
import { autoLayoutNodes } from './lib/layout';
import { loadTemplates, loadWorkspace, saveTemplates, saveWorkspace } from './lib/storage';
import { extractThumbnail } from './lib/video-thumbnail';
import {
  builtInTemplates,
  cloneTemplate,
  createBlankWorkspace,
  createDocument,
  createNode,
  createTemplateFromWorkflow,
  fileToAsset,
  hydrateDocument,
} from './lib/workflow';
import type { AssetItem, AssetRuntimeState, WorkflowNodeKind, WorkflowTemplate } from './types/workflow';

function loadInitialState() {
  const stored = loadWorkspace();
  if (stored) {
    return hydrateDocument(stored);
  }

  const starter = cloneTemplate(builtInTemplates[0]);
  return createDocument(starter.name, starter.nodes, starter.edges, []);
}

export default function App() {
  const initial = loadInitialState();
  const [workflowName, setWorkflowName] = useState(initial.name);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initial.edges);
  const [assets, setAssets] = useState<AssetItem[]>(initial.assets);
  const [savedTemplates, setSavedTemplates] = useState<WorkflowTemplate[]>(loadTemplates());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(initial.nodes[0]?.id ?? null);
  const [fitViewToken, setFitViewToken] = useState(1);
  const [statusMessage, setStatusMessage] = useState('本地自动保存已启用');
  const [previewAsset, setPreviewAsset] = useState<AssetItem | null>(null);
  const [vcAvailable, setVcAvailable] = useState<boolean | null>(null);
  const [assetStates, setAssetStates] = useState<Record<string, AssetRuntimeState>>(
    () => Object.fromEntries(initial.assets.map((asset) => [asset.id, 'checking'])) as Record<string, AssetRuntimeState>,
  );
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const allTemplates = [...builtInTemplates, ...savedTemplates];
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;

  const {
    runState,
    resetRunState,
    handleRunWorkflow,
    handlePauseResume,
    handleCancelRun,
  } = useWorkflowRunner({
    nodes,
    edges,
    assets,
    setNodes,
    setStatusMessage,
  });

  useEffect(() => {
    saveWorkspace(createDocument(workflowName, nodes, edges, assets));
  }, [workflowName, nodes, edges, assets]);

  useEffect(() => {
    const unsubscribe = subscribeVcStatus(({ available, version }) => {
      setVcAvailable(available);
      if (available && version) {
        setStatusMessage(`VideoCaptioner ${version} 就绪`);
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (assets.length === 0) {
      setAssetStates({});
      return () => {
        cancelled = true;
      };
    }

    setAssetStates((current) =>
      Object.fromEntries(
        assets.map((asset) => [asset.id, current[asset.id] === 'ready' ? 'ready' : 'checking']),
      ) as Record<string, AssetRuntimeState>,
    );

    void Promise.all(
      assets.map(async (asset) => [asset.id, (await canResolveAssetSource(asset)) ? 'ready' : 'missing'] as const),
    ).then((entries) => {
      if (cancelled) {
        return;
      }

      setAssetStates(Object.fromEntries(entries) as Record<string, AssetRuntimeState>);
    });

    return () => {
      cancelled = true;
    };
  }, [assets]);

  function handleAddNode(kind: WorkflowNodeKind, position?: { x: number; y: number }) {
    const node = createNode(kind, position ?? { x: 120 + nodes.length * 36, y: 120 + nodes.length * 26 });
    setNodes((current) => [...current, node]);
    setSelectedNodeId(node.id);
    setStatusMessage(`已添加节点：${node.data.title}`);
  }

  function handleConnect(connection: Connection) {
    if (!connection.source || !connection.target) {
      return;
    }

    setEdges((current) =>
      addEdge(
        {
          ...connection,
          type: 'smoothstep',
          animated: false,
          style: { stroke: '#ffb579', strokeWidth: 2 },
        },
        current,
      ),
    );
    setStatusMessage('已建立节点连线');
  }

  function handleNewWorkflow() {
    const blank = createBlankWorkspace();
    setWorkflowName(blank.name);
    setNodes(blank.nodes);
    setEdges(blank.edges);
    setSelectedNodeId(blank.nodes[0]?.id ?? null);
    resetRunState();
    setStatusMessage('已创建空白工作流');
    setFitViewToken((value) => value + 1);
  }

  function handleSaveWorkspace() {
    saveWorkspace(createDocument(workflowName, nodes, edges, assets));
    setStatusMessage('工作流已保存到本地');
  }

  function handleSaveTemplate() {
    const templateName = window.prompt('给当前工作流起一个模板名', workflowName);
    if (!templateName) {
      return;
    }

    const nextTemplates = [createTemplateFromWorkflow(templateName, nodes, edges), ...savedTemplates];
    setSavedTemplates(nextTemplates);
    saveTemplates(nextTemplates);
    setStatusMessage(`模板已保存：${templateName}`);
  }

  function handleLoadTemplate(template: WorkflowTemplate) {
    const cloned = cloneTemplate(template);
    setWorkflowName(template.name);
    setNodes(cloned.nodes);
    setEdges(cloned.edges);
    setSelectedNodeId(cloned.nodes[0]?.id ?? null);
    resetRunState();
    setStatusMessage(`已载入模板：${template.name}`);
    setFitViewToken((value) => value + 1);
  }

  function handleAutoLayout() {
    setNodes((current) => autoLayoutNodes(current, edges));
    setStatusMessage('已自动整理布局');
    setFitViewToken((value) => value + 1);
  }

  function handleFitView() {
    setFitViewToken((value) => value + 1);
    setStatusMessage('已适配当前视图');
  }

  function handleDeleteNode() {
    if (!selectedNodeId) {
      return;
    }

    const currentNode = nodes.find((node) => node.id === selectedNodeId);
    setNodes((current) => current.filter((node) => node.id !== selectedNodeId));
    setEdges((current) =>
      current.filter((edge) => edge.source !== selectedNodeId && edge.target !== selectedNodeId),
    );
    setSelectedNodeId(null);
    setStatusMessage(`已删除节点：${currentNode?.data.title ?? '未命名节点'}`);
  }

  function handleChangeNodeConfig(key: string, value: string | number | boolean) {
    if (!selectedNodeId) {
      return;
    }

    const updates: Record<string, string | number | boolean> = { [key]: value };

    if (key === 'assetId' && typeof value === 'string') {
      const boundAsset = assets.find((asset) => asset.id === value);
      updates['filePath'] = boundAsset?.filePath ?? '';
    }

    setNodes((current) =>
      current.map((node) =>
        node.id === selectedNodeId
          ? {
              ...node,
              data: {
                ...node.data,
                config: {
                  ...node.data.config,
                  ...updates,
                },
                lastRunNote: '',
              },
            }
          : node,
      ),
    );
  }

  function handleImportAssetsClick() {
    assetInputRef.current?.click();
  }

  function handleImportJsonClick() {
    jsonInputRef.current?.click();
  }

  function handleExportJson() {
    const workflowDocument = createDocument(workflowName, nodes, edges, assets);
    const blob = new Blob([JSON.stringify(workflowDocument, null, 2)], {
      type: 'application/json',
    });
    const url = window.URL.createObjectURL(blob);
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = `${workflowName.replace(/\s+/g, '-').toLowerCase() || 'clipflow-workflow'}.json`;
    anchor.click();
    window.URL.revokeObjectURL(url);
    setStatusMessage('工作流 JSON 已导出');
  }

  async function handleAssetInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const nextAssets = [...assets];
    let importedCount = 0;
    let reboundCount = 0;

    for (const file of Array.from(fileList)) {
      const importedAsset = fileToAsset(file);
      const duplicateIndex = nextAssets.findIndex(
        (item) =>
          item.name === importedAsset.name &&
          item.size === importedAsset.size &&
          item.updatedAt === importedAsset.updatedAt,
      );
      const asset =
        duplicateIndex >= 0
          ? {
              ...nextAssets[duplicateIndex],
              format: importedAsset.format,
              size: importedAsset.size,
              sizeLabel: importedAsset.sizeLabel,
              updatedAt: importedAsset.updatedAt,
              filePath: importedAsset.filePath ?? nextAssets[duplicateIndex].filePath,
            }
          : importedAsset;

      registerAssetBlob(asset.id, file, file.name);
      await primeAssetSource(asset);

      try {
        const { thumbnail, duration } = await extractThumbnail(file);
        asset.thumbnail = thumbnail;
        asset.duration = duration;
      } catch {
        // Non-video files or metadata decode failures are ignored for the demo.
      }

      if (duplicateIndex >= 0) {
        nextAssets[duplicateIndex] = asset;
        reboundCount += 1;
      } else {
        nextAssets.push(asset);
        importedCount += 1;
      }
    }

    setAssets(nextAssets);
    if (importedCount > 0 && reboundCount > 0) {
      setStatusMessage(`已导入 ${importedCount} 个新素材，并恢复 ${reboundCount} 个已有素材`);
    } else if (reboundCount > 0) {
      setStatusMessage(`已恢复 ${reboundCount} 个已有素材的文件本体`);
    } else {
      setStatusMessage(`已导入 ${importedCount} 个新素材`);
    }
    event.target.value = '';
  }

  async function handleJsonInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const hydrated = hydrateDocument(parsed);
      setWorkflowName(hydrated.name);
      setNodes(hydrated.nodes);
      setEdges(hydrated.edges);
      setAssets(hydrated.assets);
      setSelectedNodeId(hydrated.nodes[0]?.id ?? null);
      resetRunState();
      setStatusMessage(`已导入工作流：${hydrated.name}`);
      setFitViewToken((value) => value + 1);
    } catch {
      setStatusMessage('JSON 导入失败，请检查文件格式');
    } finally {
      event.target.value = '';
    }
  }

  return (
    <div className="app-shell">
      {vcAvailable === false ? (
        <VcNoticeBanner
          onInstallClick={() => window.open('https://github.com/WEIFENG2333/VideoCaptioner', '_blank')}
        />
      ) : null}

      <TopBar
        onAutoLayout={handleAutoLayout}
        onCancelRun={handleCancelRun}
        onChangeWorkflowName={setWorkflowName}
        onExportJson={handleExportJson}
        onFitView={handleFitView}
        onImportAssets={handleImportAssetsClick}
        onImportJson={handleImportJsonClick}
        onNewWorkflow={handleNewWorkflow}
        onPauseResume={handlePauseResume}
        onRun={handleRunWorkflow}
        onSaveTemplate={handleSaveTemplate}
        onSaveWorkspace={handleSaveWorkspace}
        runState={runState}
        statusMessage={statusMessage}
        workflowName={workflowName}
      />

      <main className="studio-layout">
        <PaletteSidebar
          assets={assets}
          assetStates={assetStates}
          onAddNode={handleAddNode}
          onLoadTemplate={handleLoadTemplate}
          onPreviewAsset={setPreviewAsset}
          templates={allTemplates}
        />

        <section className="canvas-stage">
          <RunConsole nodes={nodes} runState={runState} />

          <WorkflowCanvas
            edges={edges}
            fitViewToken={fitViewToken}
            nodes={nodes}
            onAddNodeAtPosition={handleAddNode}
            onConnect={handleConnect}
            onEdgesChange={onEdgesChange}
            onNodesChange={onNodesChange}
            onSelectNode={setSelectedNodeId}
          />

          {selectedNode?.data.kind === 'trimClip' ? (
            (() => {
              const videoInputEdge = edges.find(
                (edge) => edge.target === selectedNode.id && edge.targetHandle === 'video',
              );
              const videoInputNode = videoInputEdge
                ? nodes.find((node) => node.id === videoInputEdge.source)
                : null;
              const boundAssetId = videoInputNode?.data.config['assetId'];
              const boundAsset =
                typeof boundAssetId === 'string'
                  ? assets.find((asset) => asset.id === boundAssetId) ?? null
                  : null;

              return (
                <TimelinePanel
                  asset={boundAsset}
                  duration={boundAsset?.duration ?? 0}
                  endTime={(selectedNode.data.config['endTime'] as string) ?? '00:00:00'}
                  startTime={(selectedNode.data.config['startTime'] as string) ?? '00:00:00'}
                  onChange={(start, end) => {
                    handleChangeNodeConfig('startTime', start);
                    handleChangeNodeConfig('endTime', end);
                  }}
                />
              );
            })()
          ) : null}
        </section>

        <InspectorPanel
          assets={assets}
          assetStates={assetStates}
          node={selectedNode}
          onChangeConfig={handleChangeNodeConfig}
          onDeleteNode={handleDeleteNode}
        />
      </main>

      {previewAsset ? (
        <VideoPreviewModal
          asset={previewAsset}
          onClose={() => setPreviewAsset(null)}
        />
      ) : null}

      <input
        accept="video/*,.mp4,.mov,.avi,.wmv,.mkv"
        hidden
        multiple
        onChange={handleAssetInputChange}
        ref={assetInputRef}
        type="file"
      />
      <input hidden onChange={handleJsonInputChange} ref={jsonInputRef} type="file" />
    </div>
  );
}
