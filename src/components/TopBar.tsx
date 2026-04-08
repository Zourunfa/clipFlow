import { Download, FileUp, FolderPlus, LayoutGrid, Play, RotateCcw, Save, Upload } from 'lucide-react';

import type { RunState } from '../types/workflow';

type TopBarProps = {
  workflowName: string;
  onChangeWorkflowName: (value: string) => void;
  onNewWorkflow: () => void;
  onSaveWorkspace: () => void;
  onSaveTemplate: () => void;
  onImportAssets: () => void;
  onImportJson: () => void;
  onExportJson: () => void;
  onAutoLayout: () => void;
  onFitView: () => void;
  onRun: () => void;
  onPauseResume: () => void;
  onCancelRun: () => void;
  runState: RunState;
  statusMessage: string;
};

export default function TopBar({
  workflowName,
  onChangeWorkflowName,
  onNewWorkflow,
  onSaveWorkspace,
  onSaveTemplate,
  onImportAssets,
  onImportJson,
  onExportJson,
  onAutoLayout,
  onFitView,
  onRun,
  onPauseResume,
  onCancelRun,
  runState,
  statusMessage,
}: TopBarProps) {
  const primaryActionLabel =
    runState.status === 'running'
      ? 'Pause'
      : runState.status === 'paused'
        ? 'Resume'
        : 'Run';

  function handlePrimaryAction() {
    if (runState.status === 'running' || runState.status === 'paused') {
      onPauseResume();
      return;
    }

    onRun();
  }

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <div className="brand-mark">CF</div>
        <div>
          <strong>ClipFlow</strong>
          <span>Workflow Studio Demo</span>
        </div>
      </div>

      <div className="topbar__workspace">
        <small>工作台 / 工作流编排</small>
        <input
          className="workflow-name"
          onChange={(event) => onChangeWorkflowName(event.target.value)}
          value={workflowName}
        />
        <span className="status-pill">{statusMessage}</span>
      </div>

      <div className="topbar__actions">
        <button onClick={onNewWorkflow} type="button">
          <RotateCcw size={14} />
          新建
        </button>
        <button onClick={onSaveWorkspace} type="button">
          <Save size={14} />
          保存
        </button>
        <button onClick={onSaveTemplate} type="button">
          <LayoutGrid size={14} />
          存为模板
        </button>
        <button onClick={onImportAssets} type="button">
          <FolderPlus size={14} />
          导入素材
        </button>
        <button onClick={onImportJson} type="button">
          <FileUp size={14} />
          导入 JSON
        </button>
        <button onClick={onExportJson} type="button">
          <Download size={14} />
          导出 JSON
        </button>
        <button onClick={onAutoLayout} type="button">
          <LayoutGrid size={14} />
          自动布局
        </button>
        <button onClick={onFitView} type="button">
          <Upload size={14} />
          适配视图
        </button>
        <button className="run-button" onClick={handlePrimaryAction} type="button">
          <Play size={14} />
          {primaryActionLabel}
        </button>
        {runState.status !== 'idle' && runState.status !== 'completed' ? (
          <button onClick={onCancelRun} type="button">
            取消
          </button>
        ) : null}
      </div>
    </header>
  );
}
