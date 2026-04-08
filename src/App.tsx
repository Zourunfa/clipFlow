import { addEdge, useEdgesState, useNodesState, type Connection } from '@xyflow/react';
import { useEffect, useRef, useState } from 'react';

import InspectorPanel from './components/InspectorPanel';
import PaletteSidebar from './components/PaletteSidebar';
import RunConsole from './components/RunConsole';
import TopBar from './components/TopBar';
import WorkflowCanvas from './components/WorkflowCanvas';
import {
  buildExecutionQueue,
  builtInTemplates,
  cloneTemplate,
  createBlankWorkspace,
  createDocument,
  createIdleRunState,
  createLog,
  createNode,
  createTemplateFromWorkflow,
  fileToAsset,
  hydrateDocument,
  resetNodeExecution,
  validateWorkflow,
} from './lib/workflow';
import { autoLayoutNodes } from './lib/layout';
import { loadTemplates, loadWorkspace, saveTemplates, saveWorkspace } from './lib/storage';
import type {
  AssetItem,
  ExecutionStatus,
  RunState,
  WorkflowNode,
  WorkflowNodeKind,
  WorkflowTemplate,
} from './types/workflow';

function loadInitialState() {
  const stored = loadWorkspace();
  if (stored) {
    return hydrateDocument(stored);
  }

  const starter = cloneTemplate(builtInTemplates[0]);
  return createDocument(starter.name, starter.nodes, starter.edges, []);
}

function markNodesIdleWithNote(note = '') {
  return (nodes: WorkflowNode[]): WorkflowNode[] =>
    nodes.map((node) => ({
      ...node,
      data: {
        ...node.data,
        status: 'idle' as ExecutionStatus,
        lastRunNote: note,
      },
    }));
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
  const [runState, setRunState] = useState<RunState>(createIdleRunState());
  const assetInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const allTemplates = [...builtInTemplates, ...savedTemplates];
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;

  useEffect(() => {
    saveWorkspace(createDocument(workflowName, nodes, edges, assets));
  }, [workflowName, nodes, edges, assets]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (runState.status !== 'running') {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (runState.currentNodeId) {
      return;
    }

    if (runState.stepIndex >= runState.queue.length) {
      setRunState((current) => ({
        ...current,
        status: 'completed',
        progress: 100,
        completedAt: new Date().toISOString(),
        logs: [...current.logs, createLog('success', '工作流模拟执行完成，可以继续导出或保存模板。')],
      }));
      setStatusMessage('执行完成');
      return;
    }

    const nextNodeId = runState.queue[runState.stepIndex];
    const nextNode = nodes.find((node) => node.id === nextNodeId);
    if (!nextNode) {
      return;
    }

    setNodes((current) =>
      current.map((node) =>
        node.id === nextNodeId
          ? {
              ...node,
              data: {
                ...node.data,
                status: 'running' as ExecutionStatus,
                lastRunNote: '模拟处理中',
              },
            }
          : node,
      ),
    );
    setRunState((current) => ({
      ...current,
      currentNodeId: nextNodeId,
      logs: [...current.logs, createLog('info', `开始执行：${nextNode.data.title}`)],
    }));
    setStatusMessage(`执行中：${nextNode.data.title}`);

    timerRef.current = window.setTimeout(() => {
      setNodes((current) =>
        current.map((node) =>
          node.id === nextNodeId
            ? {
                ...node,
                data: {
                  ...node.data,
                  status: 'success' as ExecutionStatus,
                  lastRunNote: '模拟成功',
                },
              }
            : node,
        ),
      );
      setRunState((current) => {
        const progress = Math.round(((current.stepIndex + 1) / current.queue.length) * 100);
        return {
          ...current,
          currentNodeId: undefined,
          stepIndex: current.stepIndex + 1,
          progress,
          logs: [...current.logs, createLog('success', `${nextNode.data.title} 已完成模拟执行`)],
        };
      });
    }, 850);
  }, [nodes, runState, setNodes]);

  function resetRunState(nextState?: RunState) {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    setRunState(nextState ?? createIdleRunState());
  }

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

    setNodes((current) =>
      current.map((node) =>
        node.id === selectedNodeId
          ? {
              ...node,
              data: {
                ...node.data,
                config: {
                  ...node.data.config,
                  [key]: value,
                },
                lastRunNote: '',
              },
            }
          : node,
      ),
    );
  }

  function handlePauseResume() {
    if (runState.status === 'running') {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setRunState((current) => ({
        ...current,
        status: 'paused',
        logs: [...current.logs, createLog('warn', '模拟执行已暂停')],
      }));
      setStatusMessage('执行已暂停');
      return;
    }

    if (runState.status === 'paused') {
      setRunState((current) => {
        const resumedNodeId = current.currentNodeId;
        if (resumedNodeId) {
          setNodes((nodeList) =>
            nodeList.map((node) =>
              node.id === resumedNodeId
                ? {
                    ...node,
                    data: {
                      ...node.data,
                      status: 'queued' as ExecutionStatus,
                    },
                  }
                : node,
            ),
          );
        }

        return {
          ...current,
          status: 'running',
          currentNodeId: undefined,
          logs: [...current.logs, createLog('info', '模拟执行已恢复')],
        };
      });
      setStatusMessage('继续执行中');
    }
  }

  function handleCancelRun() {
    resetRunState({
      ...createIdleRunState(),
      status: 'cancelled',
      logs: [createLog('warn', '本次模拟执行已取消')],
    });
    setNodes(markNodesIdleWithNote('已取消'));
    setStatusMessage('执行已取消');
  }

  function handleRunWorkflow() {
    const issues = validateWorkflow(nodes, edges, assets);
    if (issues.length > 0) {
      const issueMap = new Map(issues.filter((issue) => issue.nodeId).map((issue) => [issue.nodeId!, issue.message]));
      setNodes((current) =>
        current.map((node) => ({
          ...node,
          data: {
            ...node.data,
            status: (issueMap.has(node.id) ? 'blocked' : 'idle') as ExecutionStatus,
            lastRunNote: issueMap.get(node.id) ?? '',
          },
        })),
      );
      resetRunState({
        ...createIdleRunState(),
        status: 'blocked',
        logs: issues.map((issue) => createLog(issue.level, issue.message)),
      });
      setStatusMessage('存在未完成配置，已阻止执行');
      return;
    }

    const queue = buildExecutionQueue(nodes, edges);
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: {
          ...node.data,
          status: (queue.includes(node.id) ? 'queued' : 'idle') as ExecutionStatus,
          lastRunNote: queue.includes(node.id) ? '等待执行' : '',
        },
      })),
    );
    setRunState({
      status: 'running',
      queue,
      stepIndex: 0,
      progress: 0,
      logs: [createLog('info', `开始模拟执行，共 ${queue.length} 个节点。`)],
      startedAt: new Date().toISOString(),
    });
    setStatusMessage('工作流执行已开始');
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

  function handleAssetInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) {
      return;
    }

    const nextAssets = [...assets];
    for (const file of Array.from(fileList)) {
      const asset = fileToAsset(file);
      const duplicate = nextAssets.some(
        (item) => item.name === asset.name && item.size === asset.size && item.updatedAt === asset.updatedAt,
      );
      if (!duplicate) {
        nextAssets.push(asset);
      }
    }

    setAssets(nextAssets);
    setStatusMessage(`已导入 ${nextAssets.length - assets.length} 个新素材`);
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
          onAddNode={handleAddNode}
          onLoadTemplate={handleLoadTemplate}
          templates={allTemplates}
        />

        <section className="canvas-stage">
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
          <RunConsole nodes={nodes} runState={runState} />
        </section>

        <InspectorPanel
          assets={assets}
          node={selectedNode}
          onChangeConfig={handleChangeNodeConfig}
          onDeleteNode={handleDeleteNode}
        />
      </main>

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
