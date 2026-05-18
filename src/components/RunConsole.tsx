import type { RunState, WorkflowNode } from '../types/workflow';

type RunConsoleProps = {
  runState: RunState;
  nodes: WorkflowNode[];
};

export default function RunConsole({ runState, nodes }: RunConsoleProps) {
  const counts = {
    queued: nodes.filter((node) => node.data.status === 'queued').length,
    running: nodes.filter((node) => node.data.status === 'running').length,
    success: nodes.filter((node) => node.data.status === 'success').length,
    blocked: nodes.filter((node) => node.data.status === 'blocked').length,
  };

  const currentNodeTitle = runState.currentNodeId
    ? nodes.find((node) => node.id === runState.currentNodeId)?.data.title ?? '处理中'
    : '等待下一步';

  return (
    <section className="run-console">
      <div className="run-console__header">
        <div>
          <strong>执行控制台</strong>
          <span>
            {runState.status === 'idle'
              ? '当前尚未运行'
              : `当前状态：${runState.status} · ${runState.progress}%`}
          </span>
        </div>
      </div>

      <div className="run-console__progress">
        <div className="run-console__progress-bar">
          <span style={{ width: `${runState.progress}%` }} />
        </div>
        <small>{currentNodeTitle}</small>
      </div>

      <details className="run-console__details">
        <summary>
          <span>执行明细</span>
          <span>{runState.logs.length} 条日志</span>
        </summary>

        <div className="run-console__stats">
          <span>排队 {counts.queued}</span>
          <span>运行 {counts.running}</span>
          <span>成功 {counts.success}</span>
          <span>阻塞 {counts.blocked}</span>
        </div>

        <div className="run-console__logs">
          {runState.logs.length === 0 ? (
            <div className="empty-hint">
              点击右上角 Run 以验证当前工作流。demo 会按拓扑顺序模拟节点执行。
            </div>
          ) : (
            runState.logs.slice().reverse().map((log) => (
              <div className={`log-line level-${log.level}`} key={log.id}>
                <span>{log.time}</span>
                <strong>{log.message}</strong>
              </div>
            ))
          )}
        </div>
      </details>
    </section>
  );
}
