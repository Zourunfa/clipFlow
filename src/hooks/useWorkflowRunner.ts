import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

import { registerAssetBlob } from '../lib/asset-file';
import { validateAssetReadiness } from '../lib/asset-session';
import { emitRuntimeLog } from '../lib/runtime-log';
import { buildExecutionQueue, createIdleRunState, createLog, validateWorkflow } from '../lib/workflow';
import { executeWorkflowNode } from '../lib/workflow-execution';
import type {
  AssetItem,
  ExecutionStatus,
  RunLog,
  RunState,
  ValidationIssue,
  WorkflowEdge,
  WorkflowNode,
} from '../types/workflow';

type UseWorkflowRunnerArgs = {
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  assets: AssetItem[];
  setNodes: Dispatch<SetStateAction<WorkflowNode[]>>;
  setStatusMessage: (message: string) => void;
};

type PendingControl = 'none' | 'pause' | 'cancel';

function markNodesWithIssues(nodes: WorkflowNode[], issues: ValidationIssue[]) {
  const issueMap = new Map(
    issues
      .filter((issue) => issue.nodeId)
      .map((issue) => [issue.nodeId!, issue.message]),
  );

  return nodes.map((node) => ({
    ...node,
    data: {
      ...node.data,
      status: (issueMap.has(node.id) ? 'blocked' : 'idle') as ExecutionStatus,
      lastRunNote: issueMap.get(node.id) ?? '',
    },
  }));
}

function createCancelledState(current: RunState, logs: RunLog[]): RunState {
  return {
    ...current,
    status: 'cancelled',
    currentNodeId: undefined,
    logs,
    completedAt: new Date().toISOString(),
  };
}

export function useWorkflowRunner({
  nodes,
  edges,
  assets,
  setNodes,
  setStatusMessage,
}: UseWorkflowRunnerArgs) {
  const [runState, setRunState] = useState<RunState>(createIdleRunState());
  const activeRunIdRef = useRef(0);
  const pendingControlRef = useRef<PendingControl>('none');
  const subtitleStoreRef = useRef(new Map<string, string>());
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  const assetsRef = useRef(assets);
  const logsRef = useRef<RunLog[]>([]);
  const isMountedRef = useRef(true);

  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);

  useEffect(() => {
    edgesRef.current = edges;
  }, [edges]);

  useEffect(() => {
    assetsRef.current = assets;
  }, [assets]);

  useEffect(() => {
    logsRef.current = runState.logs;
  }, [runState.logs]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      activeRunIdRef.current += 1;
    };
  }, []);

  // Keep a stable hook slot during active runner refactors so Fast Refresh
  // doesn't preserve an older hook layout and crash the dev session.
  useEffect(() => {}, []);

  async function runExecutionLoop(queue: string[], startIndex: number, runId: number) {
    for (let index = startIndex; index < queue.length; index += 1) {
      if (!isMountedRef.current) {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '执行循环提前结束：runner 已被标记为未挂载',
          meta: { runId, activeRunId: activeRunIdRef.current, startIndex, index },
        });
        return;
      }

      if (activeRunIdRef.current !== runId) {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '执行循环提前结束：runId 已失效',
          meta: { runId, activeRunId: activeRunIdRef.current, startIndex, index },
        });
        return;
      }

      const nodeId = queue[index];
      const node = nodesRef.current.find((item) => item.id === nodeId);
      if (!node) {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '执行队列中的节点不存在，已跳过',
          meta: { nodeId, index },
        });
        const nextStepIndex = index + 1;
        const progress = queue.length ? Math.round((nextStepIndex / queue.length) * 100) : 100;
        setRunState((current) => ({
          ...current,
          currentNodeId: undefined,
          stepIndex: nextStepIndex,
          progress,
        }));
        continue;
      }

      setNodes((current) =>
        current.map((item) =>
          item.id === nodeId
            ? {
                ...item,
                data: {
                  ...item.data,
                  status: 'running' as ExecutionStatus,
                  lastRunNote: '处理中…',
                },
              }
            : item,
        ),
      );

      const startLogs = [...logsRef.current, createLog('info', `▶ ${node.data.title}`)];
      logsRef.current = startLogs;
      setRunState((current) => ({
        ...current,
        status: 'running',
        currentNodeId: nodeId,
        stepIndex: index,
        logs: startLogs,
      }));
      setStatusMessage(`执行中：${node.data.title}`);
      emitRuntimeLog({
        level: 'info',
        scope: 'runner',
        message: `开始执行节点：${node.data.title}`,
        meta: {
          nodeId,
          nodeKind: node.data.kind,
          step: index + 1,
          total: queue.length,
        },
      });

      let result;
      try {
        result = await executeWorkflowNode({
          node,
          nodes: nodesRef.current,
          edges: edgesRef.current,
          assets: assetsRef.current,
          subtitleStore: subtitleStoreRef.current,
          onLog: (message) => {
            logsRef.current = [...logsRef.current, createLog('info', message)];
            emitRuntimeLog({
              level: 'info',
              scope: `node:${node.data.kind}`,
              message,
              meta: { nodeId, title: node.data.title },
            });
          },
        });
      } catch (error) {
        result = { status: 'error' as const, note: String(error) };
      }

      emitRuntimeLog({
        level: 'debug',
        scope: 'runner',
        message: `节点执行器已返回：${node.data.title}`,
        meta: {
          nodeId,
          nodeKind: node.data.kind,
          status: result.status,
          note: result.note,
          runId,
          activeRunId: activeRunIdRef.current,
          isMounted: isMountedRef.current,
        },
      });

      if (!isMountedRef.current || activeRunIdRef.current !== runId) {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: `节点完成后未提交状态：${node.data.title}`,
          meta: {
            nodeId,
            nodeKind: node.data.kind,
            runId,
            activeRunId: activeRunIdRef.current,
            isMounted: isMountedRef.current,
          },
        });
        return;
      }

      if (result.outputBuffer) {
        registerAssetBlob(
          `__output__${nodeId}`,
          new Blob([new Uint8Array(result.outputBuffer)], { type: 'video/mp4' }),
          `output_${nodeId}.mp4`,
        );
      }

      setNodes((current) =>
        current.map((item) =>
          item.id === nodeId
            ? {
                ...item,
	                data: {
	                  ...item.data,
	                  status: result.status,
	                  lastRunNote: result.note,
	                  subtitleContent: result.subtitleContent ?? item.data.subtitleContent,
	                },
	              }
            : item,
        ),
      );

      const nextStepIndex = index + 1;
      const progress = queue.length ? Math.round((nextStepIndex / queue.length) * 100) : 100;

      if (result.status !== 'success') {
        emitRuntimeLog({
          level: 'error',
          scope: 'runner',
          message: `节点执行失败：${node.data.title}`,
          meta: {
            nodeId,
            nodeKind: node.data.kind,
            note: result.note,
          },
        });
        const errorLogs = [...logsRef.current, createLog('error', `${node.data.title} 执行失败：${result.note}`)];
        logsRef.current = errorLogs;
        setRunState((current) => ({
          ...current,
          status: 'blocked',
          currentNodeId: undefined,
          stepIndex: queue.length,
          logs: errorLogs,
          completedAt: new Date().toISOString(),
        }));
        setStatusMessage(`执行出错：${node.data.title}`);
        pendingControlRef.current = 'none';
        return;
      }

      let nextLogs = [...logsRef.current, createLog('success', `${node.data.title} ✓`)];
      emitRuntimeLog({
        level: 'info',
        scope: 'runner',
        message: `节点执行完成：${node.data.title}`,
        meta: {
          nodeId,
          nodeKind: node.data.kind,
          note: result.note,
          step: nextStepIndex,
          total: queue.length,
        },
      });

      if (pendingControlRef.current === 'cancel') {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '当前节点完成后取消执行',
          meta: { nodeId, nodeKind: node.data.kind },
        });
        nextLogs = [...nextLogs, createLog('warn', '执行已取消，当前节点完成后停止后续步骤。')];
        logsRef.current = nextLogs;
        setNodes((current) =>
          current.map((item) =>
            item.id === nodeId || item.data.status === 'success'
              ? item
              : {
                  ...item,
                  data: {
                    ...item.data,
                    status: 'idle' as ExecutionStatus,
                    lastRunNote: item.data.status === 'queued' ? '已取消' : item.data.lastRunNote,
                  },
                },
          ),
        );
        setRunState((current) =>
          createCancelledState(
            {
              ...current,
              stepIndex: nextStepIndex,
              progress,
            },
            nextLogs,
          ),
        );
        setStatusMessage('执行已取消');
        pendingControlRef.current = 'none';
        return;
      }

      if (pendingControlRef.current === 'pause') {
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '当前节点完成后暂停执行',
          meta: { nodeId, nodeKind: node.data.kind },
        });
        nextLogs = [...nextLogs, createLog('warn', '当前节点完成，执行已暂停。')];
        logsRef.current = nextLogs;
        setRunState((current) => ({
          ...current,
          status: 'paused',
          currentNodeId: undefined,
          stepIndex: nextStepIndex,
          progress,
          logs: nextLogs,
        }));
        setStatusMessage('已在当前节点后暂停');
        pendingControlRef.current = 'none';
        return;
      }

      logsRef.current = nextLogs;
      setRunState((current) => ({
        ...current,
        status: 'running',
        currentNodeId: undefined,
        stepIndex: nextStepIndex,
        progress,
        logs: nextLogs,
      }));
      setStatusMessage(`完成：${node.data.title}`);
    }

    if (!isMountedRef.current || activeRunIdRef.current === 0 || activeRunIdRef.current !== runId) {
      emitRuntimeLog({
        level: 'warn',
        scope: 'runner',
        message: '工作流完成后未提交最终状态',
        meta: {
          runId,
          activeRunId: activeRunIdRef.current,
          isMounted: isMountedRef.current,
        },
      });
      return;
    }

    const finalLogs = [...logsRef.current, createLog('success', '工作流执行完成。')];
    logsRef.current = finalLogs;
    emitRuntimeLog({
      level: 'info',
      scope: 'runner',
      message: '工作流执行完成',
      meta: { total: queue.length },
    });
    setRunState((current) => ({
      ...current,
      status: 'completed',
      currentNodeId: undefined,
      stepIndex: queue.length,
      progress: 100,
      logs: finalLogs,
      completedAt: new Date().toISOString(),
    }));
    setStatusMessage('执行完成');
    pendingControlRef.current = 'none';
  }

  function resetRunState(nextState?: RunState) {
    emitRuntimeLog({
      level: 'debug',
      scope: 'runner',
      message: '重置运行状态',
      meta: {
        previousRunId: activeRunIdRef.current,
        nextStatus: nextState?.status ?? 'idle',
      },
    });
    activeRunIdRef.current += 1;
    pendingControlRef.current = 'none';
    subtitleStoreRef.current.clear();
    const state = nextState ?? createIdleRunState();
    logsRef.current = state.logs;
    setRunState(state);
  }

  async function handleRunWorkflow() {
    const issues = validateWorkflow(nodesRef.current, edgesRef.current, assetsRef.current);
    const runtimeIssues = await validateAssetReadiness(nodesRef.current, assetsRef.current);
    const combinedIssues = [...issues, ...runtimeIssues];

    if (combinedIssues.length > 0) {
      emitRuntimeLog({
        level: 'warn',
        scope: 'runner',
        message: '工作流校验未通过，已阻止执行',
        meta: combinedIssues,
      });
      setNodes((current) => markNodesWithIssues(current, combinedIssues));
      resetRunState({
        ...createIdleRunState(),
        status: 'blocked',
        logs: combinedIssues.map((issue) => createLog(issue.level, issue.message)),
      });
      setStatusMessage('存在未完成配置，已阻止执行');
      return;
    }

    const queue = buildExecutionQueue(nodesRef.current, edgesRef.current);

    activeRunIdRef.current += 1;
    pendingControlRef.current = 'none';
    subtitleStoreRef.current.clear();
    const startLogs = [createLog('info', `开始执行，共 ${queue.length} 个节点。`)];
    logsRef.current = startLogs;
    emitRuntimeLog({
      level: 'info',
      scope: 'runner',
      message: '开始执行工作流',
      meta: {
        queue,
        total: queue.length,
      },
    });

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
      logs: startLogs,
      startedAt: new Date().toISOString(),
    });
    setStatusMessage('工作流执行已开始');
    void runExecutionLoop(queue, 0, activeRunIdRef.current);
  }

  function handlePauseResume() {
    if (runState.status === 'running') {
      if (runState.currentNodeId) {
        pendingControlRef.current = 'pause';
        emitRuntimeLog({
          level: 'warn',
          scope: 'runner',
          message: '收到暂停请求，将在当前节点完成后暂停',
          meta: {
            currentNodeId: runState.currentNodeId,
            stepIndex: runState.stepIndex,
          },
        });
        const nextLogs = [...logsRef.current, createLog('warn', '将在当前节点完成后暂停。')];
        logsRef.current = nextLogs;
        setRunState((current) => ({
          ...current,
          logs: nextLogs,
        }));
        setStatusMessage('将在当前节点完成后暂停');
        return;
      }

      const nextLogs = [...logsRef.current, createLog('warn', '执行已暂停。')];
      logsRef.current = nextLogs;
      emitRuntimeLog({
        level: 'warn',
        scope: 'runner',
        message: '执行已暂停',
        meta: {
          stepIndex: runState.stepIndex,
        },
      });
      setRunState((current) => ({
        ...current,
        status: 'paused',
        logs: nextLogs,
      }));
      setStatusMessage('执行已暂停');
      return;
    }

    if (runState.status === 'paused') {
      pendingControlRef.current = 'none';
      const nextLogs = [...logsRef.current, createLog('info', '执行已恢复。')];
      logsRef.current = nextLogs;
      const resumeRunId = activeRunIdRef.current;
      emitRuntimeLog({
        level: 'info',
        scope: 'runner',
        message: '执行已恢复',
        meta: {
          stepIndex: runState.stepIndex,
          remaining: runState.queue.length - runState.stepIndex,
        },
      });
      setRunState((current) => ({
        ...current,
        status: 'running',
        currentNodeId: undefined,
        logs: nextLogs,
      }));
      setStatusMessage('继续执行中');
      void runExecutionLoop(runState.queue, runState.stepIndex, resumeRunId);
    }
  }

  function handleCancelRun() {
    if (runState.status === 'running' && runState.currentNodeId) {
      pendingControlRef.current = 'cancel';
      emitRuntimeLog({
        level: 'warn',
        scope: 'runner',
        message: '收到取消请求，将在当前节点完成后停止',
        meta: {
          currentNodeId: runState.currentNodeId,
          stepIndex: runState.stepIndex,
        },
      });
      const nextLogs = [...logsRef.current, createLog('warn', '将在当前节点完成后取消执行。')];
      logsRef.current = nextLogs;
      setRunState((current) => ({
        ...current,
        logs: nextLogs,
      }));
      setStatusMessage('将在当前节点完成后取消');
      return;
    }

    resetRunState({
      ...createIdleRunState(),
      status: 'cancelled',
      logs: [createLog('warn', '本次执行已取消。')],
      completedAt: new Date().toISOString(),
    });
    emitRuntimeLog({
      level: 'warn',
      scope: 'runner',
      message: '执行已取消',
      meta: {
        stepIndex: runState.stepIndex,
      },
    });
    setNodes((current) =>
      current.map((node) => ({
        ...node,
        data: {
          ...node.data,
          status: 'idle' as ExecutionStatus,
          lastRunNote: '已取消',
        },
      })),
    );
    setStatusMessage('执行已取消');
  }

  return {
    runState,
    resetRunState,
    handleRunWorkflow,
    handlePauseResume,
    handleCancelRun,
  };
}
