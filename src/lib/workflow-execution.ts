import { getAssetBlob } from './asset-file';
import { createTempPath, ffmpegBurnSubtitles, ffmpegCompressVideo, isElectronRuntime, readTempText, revealPath, runVcSubtitle, runVcTranscribe, saveExportFile, subscribeFfmpegProgress, subscribeVcExit, subscribeVcLog, writeTempFile } from './desktop-runtime';
import { emitRuntimeLog } from './runtime-log';
import { resolveAssetBytes } from './asset-session';
import {
  buildAssSubtitle,
  countAssDialogueEvents,
  execCompressVideo,
  execExportVideo,
  execStitchClips,
  execSubtitleBurn,
  execTrimClip,
  generateMockSRT,
  type CompressConfig,
  type ExportConfig,
  type StitchConfig,
  type SubtitleBurnConfig,
  type TrimClipConfig,
} from './ffmpeg-executor';
import type {
  AssetItem,
  ExecutionStatus,
  WorkflowEdge,
  WorkflowNode,
} from '../types/workflow';

type ExecutionContext = {
  node: WorkflowNode;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  assets: AssetItem[];
  subtitleStore: Map<string, string>;
  onLog: (message: string) => void;
};

export type NodeExecutionResult = {
  status: ExecutionStatus;
  outputBuffer?: Uint8Array;
  subtitleContent?: string;
  note: string;
};

async function resolveVideoInputBytes(
  sourceNode: WorkflowNode,
  assets: AssetItem[],
): Promise<Uint8Array | null> {
  const assetId = sourceNode.data.config['assetId'];
  if (typeof assetId !== 'string' || !assetId) {
    return null;
  }

  const asset = assets.find((item) => item.id === assetId);
  return resolveAssetBytes(asset);
}

async function loadIncomingVideoBytes(
  nodeId: string,
  handleId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  assets: AssetItem[],
) {
  const videoEdges = edges.filter(
    (edge) => edge.target === nodeId && edge.targetHandle === handleId,
  );

  const buffers: Uint8Array[] = [];

  for (const edge of videoEdges) {
    const sourceNode = nodes.find((node) => node.id === edge.source);
    if (!sourceNode) {
      continue;
    }

    if (sourceNode.data.kind === 'videoInput') {
      const assetBytes = await resolveVideoInputBytes(sourceNode, assets);
      if (assetBytes) {
        buffers.push(assetBytes);
      }
      continue;
    }

    const previousOutput = getAssetBlob(`__output__${sourceNode.id}`);
    if (!previousOutput) {
      continue;
    }

    buffers.push(new Uint8Array(await previousOutput.blob.arrayBuffer()));
  }

  return buffers;
}

function findUpstreamVideoInput(
  nodeId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  visited = new Set<string>(),
): WorkflowNode | null {
  if (visited.has(nodeId)) {
    return null;
  }

  visited.add(nodeId);

  const incomingVideoEdges = edges.filter(
    (edge) => edge.target === nodeId && edge.targetHandle === 'video',
  );

  for (const edge of incomingVideoEdges) {
    const sourceNode = nodes.find((node) => node.id === edge.source);
    if (!sourceNode) {
      continue;
    }

    if (sourceNode.data.kind === 'videoInput') {
      return sourceNode;
    }

    const upstream = findUpstreamVideoInput(sourceNode.id, nodes, edges, visited);
    if (upstream) {
      return upstream;
    }
  }

  return null;
}

function describeIncomingVideoSources(
  nodeId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
) {
  return edges
    .filter((edge) => edge.target === nodeId && edge.targetHandle === 'video')
    .map((edge) => {
      const sourceNode = nodes.find((candidate) => candidate.id === edge.source);
      return sourceNode
        ? `${sourceNode.data.title}(${sourceNode.data.kind})`
        : `未知节点(${edge.source})`;
    });
}

function parseTimeToSeconds(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, value);
  }

  if (typeof value !== 'string') {
    return null;
  }

  const parts = value.split(':').map((part) => Number(part));
  if (parts.some((part) => !Number.isFinite(part))) {
    return null;
  }

  if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    return Math.max(0, hours * 3600 + minutes * 60 + seconds);
  }

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    return Math.max(0, minutes * 60 + seconds);
  }

  if (parts.length === 1) {
    return Math.max(0, parts[0]);
  }

  return null;
}

function estimateVideoDurationSeconds(
  nodeId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
  assets: AssetItem[],
  visited = new Set<string>(),
): number | null {
  if (visited.has(nodeId)) {
    return null;
  }

  visited.add(nodeId);

  const node = nodes.find((candidate) => candidate.id === nodeId);
  if (!node) {
    return null;
  }

  if (node.data.kind === 'videoInput') {
    const assetId = node.data.config['assetId'];
    const asset = typeof assetId === 'string'
      ? assets.find((candidate) => candidate.id === assetId)
      : undefined;
    return typeof asset?.duration === 'number' && Number.isFinite(asset.duration)
      ? asset.duration
      : null;
  }

  const upstreamDurations = edges
    .filter((edge) => edge.target === nodeId && edge.targetHandle === 'video')
    .map((edge) => estimateVideoDurationSeconds(edge.source, nodes, edges, assets, visited))
    .filter((duration): duration is number => typeof duration === 'number');

  if (node.data.kind === 'trimClip') {
    const start = parseTimeToSeconds(node.data.config['startTime']) ?? 0;
    const configuredEnd = parseTimeToSeconds(node.data.config['endTime']);
    const upstream = upstreamDurations[0];
    const end = configuredEnd ?? upstream;
    return typeof end === 'number' ? Math.max(1, end - start) : upstream;
  }

  if (node.data.kind === 'stitchClips') {
    return upstreamDurations.length
      ? upstreamDurations.reduce((total, duration) => total + duration, 0)
      : null;
  }

  return upstreamDurations[0] ?? null;
}

function attachVcListeners(onLog: (message: string) => void) {
  if (!isElectronRuntime()) {
    return () => {};
  }

  const unsubscribeLog = subscribeVcLog(({ line }) => {
    if (line.trim()) {
      onLog(line);
    }
  });

  const unsubscribeExit = subscribeVcExit(({ code }) => {
    onLog(`[VideoCaptioner] 进程退出，code=${code}`);
  });

  return () => {
    unsubscribeLog();
    unsubscribeExit();
  };
}

function normalizeVcAsrEngine(value: unknown) {
  const engine = typeof value === 'string' ? value : '';
  const supported = new Set(['faster-whisper', 'whisper-api', 'bijian', 'jianying', 'whisper-cpp']);

  if (supported.has(engine)) {
    return engine;
  }

  return 'bijian';
}

function normalizeVcLanguage(value: unknown) {
  switch (value) {
    case 'zh-CN':
      return 'zh';
    case 'en-US':
      return 'en';
    case 'mixed':
      return 'auto';
    default:
      return typeof value === 'string' && value ? value : undefined;
  }
}

export async function executeWorkflowNode({
  node,
  nodes,
  edges,
  assets,
  subtitleStore,
  onLog,
}: ExecutionContext): Promise<NodeExecutionResult> {
  const incomingEdges = edges.filter((edge) => edge.target === node.id);

  const logFallback = (message: string) => onLog(`[Fallback] ${message}`);

  emitRuntimeLog({
    level: 'debug',
    scope: 'execution',
    message: `进入节点执行器：${node.data.title}`,
    meta: {
      nodeId: node.id,
      kind: node.data.kind,
      incomingEdges: incomingEdges.length,
    },
  });

  try {
    switch (node.data.kind) {
      case 'videoInput':
        return { status: 'success', note: '素材已就绪' };

      case 'trimClip': {
        const [input] = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);
        if (!input) {
          return { status: 'error', note: '无输入视频或素材源不可用' };
        }

        const outputBuffer = await execTrimClip(
          input,
          node.data.config as unknown as TrimClipConfig,
          onLog,
        );
        return { status: 'success', outputBuffer, note: '裁剪完成' };
      }

      case 'stitchClips': {
        const inputs = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);
        if (inputs.length === 0) {
          return { status: 'error', note: '无输入片段' };
        }

        const outputBuffer = await execStitchClips(
          inputs,
          node.data.config as unknown as StitchConfig,
          onLog,
        );
        return { status: 'success', outputBuffer, note: inputs.length === 1 ? '单片段透传' : '拼接完成' };
      }

      case 'compressVideo': {
        const sourceNames = describeIncomingVideoSources(node.id, nodes, edges);
        onLog(
          sourceNames.length
            ? `[compress] 实际压缩输入来自：${sourceNames.join('、')}`
            : '[compress] 未找到视频输入连线',
        );

        const [input] = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);
        if (!input) {
          return { status: 'error', note: '无输入视频或素材源不可用' };
        }

        const compressConfig = node.data.config as unknown as CompressConfig;
        let outputBuffer: Uint8Array;

        if (isElectronRuntime()) {
          const jobId = `compress-${node.id}-${Date.now()}`;
          const inputPath = await writeTempFile(input, 'mp4');
          let lastProgress = -10;
          const unsubscribeProgress = subscribeFfmpegProgress((payload) => {
            if (payload.task !== 'compressVideo' || payload.jobId !== jobId) {
              return;
            }

            if (payload.percent >= lastProgress + 10 || payload.percent === 100) {
              lastProgress = payload.percent;
              onLog(`[compress] 进度 ${payload.percent}%`);
            }
          });

          onLog('[compress] Electron 原生 ffmpeg 压缩中…');

          try {
            outputBuffer = await ffmpegCompressVideo({
              jobId,
              inputPath,
              resolution: compressConfig.resolution,
              bitrate: compressConfig.bitrate,
            });
            onLog('[compress] Electron 原生 ffmpeg 压缩完成');
          } catch (error) {
            const message = String(error);
            if (message.includes("No handler registered for 'ffmpeg:compressVideo'")) {
              onLog('[compress] 当前 Electron 主进程还是旧版本，已回退到浏览器 wasm。重启 electron:dev 后会启用原生压缩。');
            } else {
              onLog(`[compress] Electron 原生 ffmpeg 失败，回退 wasm：${message}`);
            }
            outputBuffer = await execCompressVideo(input, compressConfig, onLog);
          } finally {
            unsubscribeProgress();
          }
        } else {
          outputBuffer = await execCompressVideo(input, compressConfig, onLog);
        }
        return { status: 'success', outputBuffer, note: '压缩完成' };
      }

      case 'subtitleBurn': {
        const [videoInput] = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);
        if (!videoInput) {
          return { status: 'error', note: '无输入视频或素材源不可用' };
        }

        const subtitleEdge = incomingEdges.find((edge) => edge.targetHandle === 'subtitle');
        const subtitleSourceNode = subtitleEdge
          ? nodes.find((candidate) => candidate.id === subtitleEdge.source)
          : null;
        const manualSubtitle =
          typeof node.data.config['manualSubtitle'] === 'string'
            ? node.data.config['manualSubtitle'].trim()
            : '';
        const upstreamSubtitle = subtitleSourceNode
          ? subtitleStore.get(subtitleSourceNode.id)
          : undefined;
        const subtitleContent = manualSubtitle || upstreamSubtitle || generateMockSRT(60);

        const burnConfig = node.data.config as unknown as SubtitleBurnConfig;
        let effectiveSubtitleContent = subtitleContent;
        let assSubtitle = buildAssSubtitle(effectiveSubtitleContent, burnConfig);
        let dialogueCount = countAssDialogueEvents(assSubtitle);

        if (dialogueCount === 0) {
          const estimatedDuration =
            estimateVideoDurationSeconds(node.id, nodes, edges, assets) ?? 60;
          effectiveSubtitleContent = generateMockSRT(Math.ceil(estimatedDuration));
          assSubtitle = buildAssSubtitle(effectiveSubtitleContent, burnConfig);
          dialogueCount = countAssDialogueEvents(assSubtitle);
          onLog(`[subtitleBurn] 输入字幕没有可烧录条目，已生成 ${dialogueCount} 条演示字幕兜底`);
        } else {
          onLog(`[subtitleBurn] 已解析 ${dialogueCount} 条字幕，准备烧录`);
        }
        onLog(
          `[subtitleBurn] 字幕样式 font=${burnConfig.fontFamily || 'default'} size=${burnConfig.fontSize || 28} color=${burnConfig.fontColor || 'white'} align=${burnConfig.align || 'bottom-center'} marginV=${burnConfig.marginV ?? 32}`,
        );

        let outputBuffer: Uint8Array;

        if (isElectronRuntime()) {
          const jobId = `subtitle-burn-${node.id}-${Date.now()}`;
          const inputPath = await writeTempFile(videoInput, 'mp4');
          const subtitlePath = await writeTempFile(
            new TextEncoder().encode(assSubtitle),
            'ass',
          );
          let lastProgress = -10;
          const unsubscribeProgress = subscribeFfmpegProgress((payload) => {
            if (payload.task !== 'subtitleBurn' || payload.jobId !== jobId) {
              return;
            }

            if (payload.percent >= lastProgress + 10 || payload.percent === 100) {
              lastProgress = payload.percent;
              onLog(`[subtitleBurn] 进度 ${payload.percent}%`);
            }
          });

          onLog('[subtitleBurn] Electron 原生 ffmpeg 烧录中…');

          try {
            outputBuffer = await ffmpegBurnSubtitles({
              jobId,
              inputPath,
              subtitlePath,
            });
            onLog('[subtitleBurn] Electron 原生 ffmpeg 烧录完成');
          } catch (error) {
            const message = String(error);
            if (message.includes("No handler registered for 'ffmpeg:burnSubtitles'")) {
              onLog('[subtitleBurn] 当前 Electron 主进程还是旧版本，已回退到浏览器 wasm。重启 electron:dev 后会启用原生烧录。');
            } else {
              onLog(`[subtitleBurn] Electron 原生 ffmpeg 失败，回退 wasm：${message}`);
            }
            outputBuffer = await execSubtitleBurn(
              videoInput,
              effectiveSubtitleContent,
              burnConfig,
              onLog,
            );
          } finally {
            unsubscribeProgress();
          }
        } else {
          outputBuffer = await execSubtitleBurn(
            videoInput,
            effectiveSubtitleContent,
            burnConfig,
            onLog,
          );
        }

        return {
          status: 'success',
          outputBuffer,
          subtitleContent: effectiveSubtitleContent,
          note: `字幕已烧录（${Math.round(outputBuffer.byteLength / 1024 / 1024)} MB）`,
        };
      }

      case 'exportVideo': {
        const sourceNames = describeIncomingVideoSources(node.id, nodes, edges);
        onLog(
          sourceNames.length
            ? `[export] 实际导出输入来自：${sourceNames.join('、')}`
            : '[export] 未找到视频输入连线',
        );

        const [input] = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);
        if (!input) {
          return { status: 'error', note: '无输入视频或素材源不可用' };
        }

        const outputBuffer = await execExportVideo(
          input,
          node.data.config as unknown as ExportConfig,
          onLog,
        );

        if (outputBuffer.byteLength === 0) {
          return { status: 'error', note: '导出结果为空，未生成可保存的视频文件' };
        }

        const outputName = String(node.data.config['outputName'] || 'ClipFlow_output').replace(
          '{date}',
          new Date().toISOString().slice(0, 10),
        );
        const sourceNode = findUpstreamVideoInput(node.id, nodes, edges);
        const sourceAssetId = sourceNode?.data.config['assetId'];
        const sourceAsset =
          typeof sourceAssetId === 'string'
            ? assets.find((asset) => asset.id === sourceAssetId)
            : null;
        const videoBaseName = sourceAsset?.name.replace(/\.[^.]+$/, '') ?? 'video';
        const resolvedOutputName = outputName.replace('{video}', videoBaseName);
        const format = String(node.data.config['format'] || 'mp4');
        const finalFileName = `${resolvedOutputName}.${format}`;

        if (isElectronRuntime()) {
          const { filePath, byteSize } = await saveExportFile({
            data: outputBuffer,
            fileName: finalFileName,
          });
          if (byteSize <= 0) {
            return { status: 'error', note: '导出文件写入失败：文件大小为 0' };
          }

          onLog(`[export] 已保存到 ${filePath} (${byteSize} bytes)`);
          if (node.data.config['openFolder']) {
            await revealPath(filePath);
          }
          return {
            status: 'success',
            outputBuffer,
            note: `已导出：${filePath}`,
          };
        }

        const blob = new Blob([new Uint8Array(outputBuffer)], { type: 'video/mp4' });
        const url = URL.createObjectURL(blob);
        const anchor = window.document.createElement('a');
        anchor.href = url;
        anchor.download = finalFileName;
        anchor.style.display = 'none';
        window.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        onLog(`[export] 已触发浏览器下载：${finalFileName} (${blob.size} bytes)`);

        return {
          status: 'success',
          outputBuffer,
          note: `已下载：${anchor.download}`,
        };
      }

      case 'subtitleRecognize': {
        const [videoInput] = await loadIncomingVideoBytes(node.id, 'video', nodes, edges, assets);

        if (isElectronRuntime() && videoInput) {
          onLog('[VideoCaptioner] 开始语音识别（使用上游处理后的视频，保证时间轴对齐）…');
          const unsubscribe = attachVcListeners(onLog);
          const inputPath = await writeTempFile(videoInput, 'mp4');
          const outputPath = await createTempPath('srt');

          try {
            await runVcTranscribe({
              videoPath: inputPath,
              outputPath,
              asr: normalizeVcAsrEngine(node.data.config['engine']),
              language: normalizeVcLanguage(node.data.config['language']),
            });

            const srtContent = await readTempText(outputPath);
            subtitleStore.set(node.id, srtContent);
            onLog('[VideoCaptioner] 字幕识别完成');
            return { status: 'success', subtitleContent: srtContent, note: '识别完成' };
          } catch (error) {
            return { status: 'error', note: `VideoCaptioner 失败: ${String(error)}` };
          } finally {
            unsubscribe();
          }
        }

        const estimatedDuration =
          estimateVideoDurationSeconds(node.id, nodes, edges, assets) ?? 60;
        const fallbackSubtitle = generateMockSRT(Math.ceil(estimatedDuration));
        subtitleStore.set(node.id, fallbackSubtitle);
        logFallback(`当前环境未接通 VideoCaptioner，已生成 ${Math.ceil(estimatedDuration)} 秒演示字幕继续后续节点；演示字幕不会与音频内容匹配`);
        return { status: 'success', subtitleContent: fallbackSubtitle, note: 'Fallback — 使用演示字幕' };
      }

      case 'subtitlePolish': {
        const subtitleEdge = incomingEdges.find((edge) => edge.targetHandle === 'subtitle');
        const subtitleSourceNode = subtitleEdge
          ? nodes.find((candidate) => candidate.id === subtitleEdge.source)
          : null;
        const inputSubtitle = subtitleSourceNode
          ? subtitleStore.get(subtitleSourceNode.id)
          : undefined;

        if (isElectronRuntime() && inputSubtitle) {
          onLog('[VideoCaptioner] 开始字幕优化/翻译…');
          const unsubscribe = attachVcListeners(onLog);

          try {
            const subtitlePath = await writeTempFile(
              new TextEncoder().encode(inputSubtitle),
              'srt',
            );

            await runVcSubtitle({
              subtitlePath,
              translator: (node.data.config['translator'] as string) || 'llm',
              targetLanguage: (node.data.config['targetLanguage'] as string) || undefined,
            });

            const polishedSubtitle = await readTempText(subtitlePath);
            subtitleStore.set(node.id, polishedSubtitle);
            onLog('[VideoCaptioner] 字幕优化完成');
            return { status: 'success', subtitleContent: polishedSubtitle, note: '优化完成' };
          } catch (error) {
            subtitleStore.set(node.id, inputSubtitle);
            onLog(`[VideoCaptioner] 字幕优化失败，已透传原字幕：${String(error)}`);
            return { status: 'success', subtitleContent: inputSubtitle, note: 'Fallback — 字幕优化失败，已透传' };
          } finally {
            unsubscribe();
          }
        }

        if (inputSubtitle) {
          subtitleStore.set(node.id, inputSubtitle);
          return { status: 'success', subtitleContent: inputSubtitle, note: 'Fallback — 字幕已透传' };
        } else {
          const estimatedDuration =
            estimateVideoDurationSeconds(node.id, nodes, edges, assets) ?? 60;
          const fallbackSubtitle = generateMockSRT(Math.ceil(estimatedDuration));
          subtitleStore.set(node.id, fallbackSubtitle);
          return { status: 'success', subtitleContent: fallbackSubtitle, note: 'Fallback — 字幕已透传' };
        }
      }

      case 'chapterGenerate':
        logFallback('章节生成当前仍为演示结果');
        return { status: 'success', note: 'Preview — 演示结果' };

      default:
        return { status: 'error', note: `未知节点类型: ${node.data.kind}` };
    }
  } catch (error) {
    emitRuntimeLog({
      level: 'error',
      scope: 'execution',
      message: `节点执行器捕获异常：${node.data.title}`,
      meta: {
        nodeId: node.id,
        kind: node.data.kind,
        error: String(error),
      },
    });
    return { status: 'error', note: String(error) };
  }
}
