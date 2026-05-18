/**
 * FFmpeg WebAssembly execution layer.
 *
 * Uses @ffmpeg/ffmpeg to run real video processing in the browser.
 * SharedArrayBuffer (required for multi-threaded FFmpeg) needs COOP/COEP headers
 * — configured in vite.config.ts for dev, must be set on the deployment server.
 */

import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import { FFmpeg } from '@ffmpeg/ffmpeg';
import subtitleFontURL from '../assets/fonts/LXGWWenKaiLite-Regular.ttf?url';

// ---------------------------------------------------------------------------
// FFmpeg instance (lazy singleton)
// ---------------------------------------------------------------------------

let _ffmpeg: FFmpeg | null = null;
let _loading: Promise<FFmpeg> | null = null;

async function _load(): Promise<FFmpeg> {
  const ffmpeg = new FFmpeg();

  try {
    await ffmpeg.load({
      coreURL,
      wasmURL,
    });
  } catch (error) {
    throw new Error(`FFmpeg 核心加载失败：${String(error)}`);
  }

  return ffmpeg;
}

export async function getFFmpeg(): Promise<FFmpeg> {
  if (_ffmpeg) return _ffmpeg;
  if (_loading) return _loading;
  _loading = _load()
    .then((instance) => {
      _ffmpeg = instance;
      return instance;
    })
    .catch((error) => {
      _ffmpeg = null;
      _loading = null;
      throw error;
    });
  return _loading;
}

// ---------------------------------------------------------------------------
// Subtitle font (libass needs an actual font in the WASM virtual FS —
// the bundled @ffmpeg/core has libass but ships no fonts and no fontconfig)
// ---------------------------------------------------------------------------

const SUBTITLE_FONT_FAMILY = 'LXGW WenKai Lite';
const SUBTITLE_FONT_VFS_DIR = 'fonts';
const SUBTITLE_FONT_VFS_PATH = 'fonts/LXGWWenKaiLite-Regular.ttf';

let _fontLoaded = false;
let _fontLoading: Promise<void> | null = null;

async function ensureSubtitleFont(ffmpeg: FFmpeg, onLog: (m: string) => void): Promise<void> {
  if (_fontLoaded) return;
  if (_fontLoading) return _fontLoading;

  _fontLoading = (async () => {
    onLog('[subtitleBurn] 加载中文字体（LXGW WenKai Lite）…');
    const response = await fetch(subtitleFontURL);
    if (!response.ok) {
      throw new Error(`字体加载失败：${response.status} ${response.statusText}`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    const byteLength = bytes.byteLength;
    await (ffmpeg as unknown as { createDir?: (path: string) => Promise<void> })
      .createDir?.(SUBTITLE_FONT_VFS_DIR)
      .catch(() => undefined);
    await ffmpeg.writeFile(SUBTITLE_FONT_VFS_PATH, bytes);
    _fontLoaded = true;
    onLog(`[subtitleBurn] 字体就绪（${byteLength} bytes）`);
  })().catch((error) => {
    _fontLoading = null;
    throw error;
  });

  return _fontLoading;
}

// ---------------------------------------------------------------------------
// Config types (mirror the node config fields from catalog.ts)
// ---------------------------------------------------------------------------

export interface TrimClipConfig {
  startTime: string; // 'HH:MM:SS'
  endTime: string; // 'HH:MM:SS'
  keepAudioTail: boolean;
}

export interface StitchConfig {
  transition: 'none' | 'fade' | 'blur';
  crossfade: number; // seconds
}

export interface CompressConfig {
  profile: 'efficient' | 'balanced' | 'light';
  resolution: string; // '1280x720' | '1920x1080' | '3840x2160'
  bitrate: string; // e.g. '8M'
}

export interface SubtitleBurnConfig {
  fontFamily?: string;
  fontSize: number;
  fontColor: string;
  strokeColor: string;
  outlineSize?: number;
  backgroundColor: string;
  shadowSize?: number;
  bold?: boolean;
  align: 'bottom-center' | 'middle-center' | 'top-center';
  marginV?: number;
}

export interface ExportConfig {
  format: 'mp4' | 'mov' | 'avi';
  resolution: string; // '720p' | '1080p' | '4k'
  outputName: string;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function secondsToFFmpeg(ts: string): string {
  // Accept HH:MM:SS or seconds as number string
  if (/^\d+$/.test(ts)) return ts;
  const parts = ts.split(':').map(Number);
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return String(h * 3600 + m * 60 + s);
  }
  if (parts.length === 2) {
    const [m, s] = parts;
    return String(m * 60 + s);
  }
  return '0';
}

function resolutionToScale(res: string): string {
  switch (res) {
    case '720p':
    case '1280x720':
      return '1280:720';
    case '4k':
    case '3840x2160':
      return '3840:2160';
    case '1080p':
    case '1920x1080':
    default:
      return '1920:1080';
  }
}

function toAssColor(color: string, fallback = 'FFFFFF') {
  const normalized = color.trim().toLowerCase();
  const namedColors: Record<string, string> = {
    white: 'FFFFFF',
    black: '000000',
    red: 'FF0000',
    green: '00FF00',
    blue: '0000FF',
    yellow: 'FFFF00',
    cyan: '00FFFF',
    magenta: 'FF00FF',
    orange: 'FFA500',
    transparent: '000000',
  };

  const hex = normalized.startsWith('#')
    ? normalized.slice(1)
    : namedColors[normalized] ?? fallback;

  const padded = hex.length === 3
    ? hex.split('').map((char) => `${char}${char}`).join('')
    : hex.padStart(6, '0').slice(0, 6);

  const red = padded.slice(0, 2);
  const green = padded.slice(2, 4);
  const blue = padded.slice(4, 6);
  return `&H00${blue}${green}${red}`;
}

function toAssTimecode(srtTimecode: string) {
  const match = srtTimecode.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!match) {
    return '0:00:00.00';
  }

  const [, hours, minutes, seconds, millis] = match;
  const centis = Math.round(Number(millis) / 10);
  return `${Number(hours)}:${minutes}:${seconds}.${String(centis).padStart(2, '0')}`;
}

function alignToAssValue(align: SubtitleBurnConfig['align']) {
  switch (align) {
    case 'top-center':
      return '8';
    case 'middle-center':
      return '5';
    case 'bottom-center':
    default:
      return '2';
  }
}

function escapeAssText(text: string) {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/{/g, '\\{')
    .replace(/}/g, '\\}')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\N');
}

export function buildAssSubtitle(subtitleContent: string, config: SubtitleBurnConfig) {
  const blocks = subtitleContent
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);

  const style = [
    'Style: Default',
    config.fontFamily || SUBTITLE_FONT_FAMILY,
    String(config.fontSize || 28),
    toAssColor(config.fontColor || 'white'),
    '&H000000FF',
    toAssColor(config.strokeColor || 'black', '000000'),
    toAssColor(config.backgroundColor === 'transparent' ? 'black' : config.backgroundColor, '000000'),
    config.bold ? '-1' : '0',
    '0',
    '0',
    '0',
    '100',
    '100',
    '0',
    '0',
    String(config.backgroundColor === 'transparent' ? 1 : 3),
    String(config.strokeColor === 'transparent' ? 0 : config.outlineSize ?? 2),
    String(config.shadowSize ?? 0),
    String(alignToAssValue(config.align)),
    '24',
    '24',
    String(config.marginV ?? 32),
    '1',
  ].join(',');

  const events = blocks.flatMap((block) => {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length < 2) {
      return [];
    }

    const timeLine = lines.find((line) => line.includes('-->'));
    if (!timeLine) {
      return [];
    }

    const [startRaw, endRaw] = timeLine.split('-->').map((part) => part.trim());
    if (!startRaw || !endRaw) {
      return [];
    }

    const textLines = lines.filter((line) => line !== timeLine && !/^\d+$/.test(line));
    if (textLines.length === 0) {
      return [];
    }

    return [
      `Dialogue: 0,${toAssTimecode(startRaw)},${toAssTimecode(endRaw)},Default,,0,0,0,,${escapeAssText(textLines.join('\n'))}`,
    ];
  });

  return [
    '[Script Info]',
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    '',
    '[V4+ Styles]',
    'Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding',
    style,
    '',
    '[Events]',
    'Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text',
    ...events,
    '',
  ].join('\n');
}

export function countAssDialogueEvents(assSubtitle: string) {
  return assSubtitle
    .split('\n')
    .filter((line) => line.trimStart().startsWith('Dialogue:')).length;
}

function presetToFFmpeg(profile: 'efficient' | 'balanced' | 'light'): string {
  switch (profile) {
    case 'efficient':
      return 'slow'; // higher compression
    case 'balanced':
      return 'medium';
    case 'light':
      return 'fast';
  }
}

// ---------------------------------------------------------------------------
// Node executors
// ---------------------------------------------------------------------------

export async function execTrimClip(
  input: Uint8Array,
  config: TrimClipConfig,
  onLog: (msg: string) => void,
): Promise<Uint8Array> {
  const ffmpeg = await getFFmpeg();
  const start = secondsToFFmpeg(config.startTime);
  const end = secondsToFFmpeg(config.endTime);

  await ffmpeg.writeFile('input.mp4', input);
  onLog(`[trimClip] 裁剪区间 ${config.startTime} → ${config.endTime}`);

  await ffmpeg.exec([
    '-y',
    '-i', 'input.mp4',
    '-ss', start,
    '-to', end,
    '-c', 'copy',
    '-avoid_negative_ts', 'make_zero',
    'output.mp4',
  ]);

  const data = await ffmpeg.readFile('output.mp4');
  await ffmpeg.deleteFile('input.mp4');
  await ffmpeg.deleteFile('output.mp4');
  onLog('[trimClip] 裁剪完成');
  return data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
}

export async function execStitchClips(
  inputs: Uint8Array[],
  config: StitchConfig,
  onLog: (msg: string) => void,
): Promise<Uint8Array> {
  if (inputs.length === 0) {
    throw new Error('No input clips provided');
  }

  if (inputs.length === 1) {
    onLog('[stitchClips] 仅检测到一个片段，跳过拼接并直接透传');
    return inputs[0];
  }

  const ffmpeg = await getFFmpeg();
  const shouldFallbackToConcat = config.transition !== 'none' && inputs.length > 2;

  if (shouldFallbackToConcat) {
    onLog('[stitchClips] 多于两个片段时暂不支持复杂转场，回退为无过渡拼接');
  }

  if (config.transition === 'none' || shouldFallbackToConcat) {
    // Concat demuxer — write a concat list
    const listContent = inputs.map((_, i) => `file 'clip${i}.mp4'`).join('\n');
    for (let i = 0; i < inputs.length; i++) {
      await ffmpeg.writeFile(`clip${i}.mp4`, inputs[i]);
    }
    await ffmpeg.writeFile('list.txt', new TextEncoder().encode(listContent));
    onLog('[stitchClips] 使用 concat demuxer 拼接');

    await ffmpeg.exec([
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', 'list.txt',
      '-c', 'copy',
      'output.mp4',
    ]);

    for (let i = 0; i < inputs.length; i++) {
      await ffmpeg.deleteFile(`clip${i}.mp4`);
    }
    await ffmpeg.deleteFile('list.txt');
  } else {
    // Fade or blur — requires re-encoding, use filter_complex xfade
    for (let i = 0; i < inputs.length; i++) {
      await ffmpeg.writeFile(`clip${i}.mp4`, inputs[i]);
    }
    const transition = config.transition === 'fade' ? 'fade' : 'hlblur';
    const dur = String(config.crossfade);

    if (inputs.length === 2) {
      onLog(`[stitchClips] 使用 ${config.transition} 过渡，时长 ${dur}s`);
      // xfade is video-only; pair it with acrossfade so audio doesn't disappear.
      await ffmpeg.exec([
        '-y',
        '-i', 'clip0.mp4', '-i', 'clip1.mp4',
        '-filter_complex',
        `[0:v][1:v]xfade=transition=${transition}:duration=${dur}:offset=${dur}[v];` +
          `[0:a][1:a]acrossfade=d=${dur}[a]`,
        '-map', '[v]',
        '-map', '[a]',
        '-c:v', 'mpeg4',
        '-b:v', '10M',
        '-c:a', 'aac',
        '-b:a', '192k',
        'output.mp4',
      ]);
    } else {
      onLog(`[stitchClips] 多段 ${config.transition} 过渡（含音频淡入淡出）`);
      const args = inputs.flatMap((_, i) => ['-i', `clip${i}.mp4`]);
      const videoSteps: string[] = [];
      const audioSteps: string[] = [];
      for (let i = 1; i < inputs.length; i++) {
        const prevV = i === 1 ? '[0:v]' : `[v${i - 1}]`;
        const prevA = i === 1 ? '[0:a]' : `[a${i - 1}]`;
        const outV = i === inputs.length - 1 ? '[v]' : `[v${i}]`;
        const outA = i === inputs.length - 1 ? '[a]' : `[a${i}]`;
        videoSteps.push(
          `${prevV}[${i}:v]xfade=transition=${transition}:duration=${dur}:offset=${dur}${outV}`,
        );
        audioSteps.push(`${prevA}[${i}:a]acrossfade=d=${dur}${outA}`);
      }
      const filterChain = [...videoSteps, ...audioSteps].join(';');
      await ffmpeg.exec([
        '-y',
        ...args,
        '-filter_complex', filterChain,
        '-map', '[v]',
        '-map', '[a]',
        '-c:v', 'mpeg4',
        '-b:v', '10M',
        '-c:a', 'aac',
        '-b:a', '192k',
        'output.mp4',
      ]);
    }

    for (let i = 0; i < inputs.length; i++) {
      await ffmpeg.deleteFile(`clip${i}.mp4`);
    }
  }

  const data = await ffmpeg.readFile('output.mp4');
  await ffmpeg.deleteFile('output.mp4');
  onLog('[stitchClips] 拼接完成');
  return data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
}

export async function execCompressVideo(
  input: Uint8Array,
  config: CompressConfig,
  onLog: (msg: string) => void,
): Promise<Uint8Array> {
  const ffmpeg = await getFFmpeg();
  const scale = resolutionToScale(config.resolution);
  const token = `compress-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const inputFile = `${token}-input.mp4`;
  const outputFile = `${token}-output.mp4`;

  await ffmpeg.writeFile(inputFile, input);
  onLog(`[compress] 缩放至 ${config.resolution}，码率 ${config.bitrate}`);
  onLog('[compress] 浏览器环境使用快速编码器 mpeg4，避免长时间卡在单线程 x264 编码');

  let lastProgress = -10;
  const stopProgress = onFFmpegProgress(ffmpeg, (progress) => {
    const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
    if (percent >= lastProgress + 10 || percent === 100) {
      lastProgress = percent;
      onLog(`[compress] 进度 ${percent}%`);
    }
  });

  try {
    await ffmpeg.exec([
      '-y',
      '-i', inputFile,
      '-vf', `scale=${scale}`,
      '-c:v', 'mpeg4',
      '-b:v', config.bitrate,
      '-c:a', 'aac',
      '-b:a', '128k',
      outputFile,
    ]);

    const data = await ffmpeg.readFile(outputFile);
    onLog('[compress] 压缩完成');
    return data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
  } finally {
    stopProgress();
    await Promise.all([
      ffmpeg.deleteFile(inputFile).catch(() => undefined),
      ffmpeg.deleteFile(outputFile).catch(() => undefined),
    ]);
  }
}

export async function execSubtitleBurn(
  input: Uint8Array,
  subtitleContent: string,
  config: SubtitleBurnConfig,
  onLog: (msg: string) => void,
): Promise<Uint8Array> {
  const ffmpeg = await getFFmpeg();
  await ensureSubtitleFont(ffmpeg, onLog);
  // Keep filenames short and free of special chars — the libavfilter `subtitles=`
  // parser treats `:` and `,` as argument separators and can silently fail to
  // load the .ass file when the name carries unexpected characters.
  const inputFile = 'sb_in.mp4';
  const subtitleFile = 'sb_subs.ass';
  const outputFile = 'sb_out.mp4';
  const assSubtitle = buildAssSubtitle(subtitleContent, config);
  const dialogueCount = countAssDialogueEvents(assSubtitle);

  await ffmpeg.writeFile(inputFile, input);
  await ffmpeg.writeFile(subtitleFile, new TextEncoder().encode(assSubtitle));
  onLog(`[subtitleBurn] 烧录 ${dialogueCount} 条字幕，字体 ${config.fontSize}px，位置 ${config.align}`);

  let lastProgress = -10;
  const stopProgress = onFFmpegProgress(ffmpeg, (progress) => {
    const percent = Math.max(0, Math.min(100, Math.round(progress * 100)));
    if (percent >= lastProgress + 10 || percent === 100) {
      lastProgress = percent;
      onLog(`[subtitleBurn] 进度 ${percent}%`);
    }
  });

  try {
    await ffmpeg.exec([
      '-y',
      '-i', inputFile,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-vf', `subtitles=${subtitleFile}:fontsdir=${SUBTITLE_FONT_VFS_DIR}`,
      '-c:v', 'mpeg4',
      '-b:v', '10M',
      '-c:a', 'aac',
      '-b:a', '192k',
      outputFile,
    ]);

    const data = await ffmpeg.readFile(outputFile);
    onLog('[subtitleBurn] 字幕烧录完成');
    return data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
  } finally {
    stopProgress();
    await Promise.all([
      ffmpeg.deleteFile(inputFile).catch(() => undefined),
      ffmpeg.deleteFile(subtitleFile).catch(() => undefined),
      ffmpeg.deleteFile(outputFile).catch(() => undefined),
    ]);
  }
}

export async function execExportVideo(
  input: Uint8Array,
  config: ExportConfig,
  onLog: (msg: string) => void,
): Promise<Uint8Array> {
  const ffmpeg = await getFFmpeg();
  const scale = resolutionToScale(config.resolution);
  const ext = config.format;

  await ffmpeg.writeFile('input.mp4', input);
  onLog(`[export] 导出 ${config.resolution} ${config.format.toUpperCase()}`);
  onLog('[export] 浏览器环境使用 mpeg4 编码（libx264 单线程在 wasm 中频繁卡死或丢音轨）');

  const videoBitrate =
    config.resolution === '720p' || config.resolution === '1280x720'
      ? '6M'
      : config.resolution === '4k' || config.resolution === '3840x2160'
      ? '20M'
      : '10M';

  const audioCodec = config.format === 'avi' ? 'mp3' : 'aac';

  await ffmpeg.exec([
    '-y',
    '-i', 'input.mp4',
    '-map', '0:v:0',
    '-map', '0:a:0?',
    '-vf', `scale=${scale}`,
    '-c:v', 'mpeg4',
    '-b:v', videoBitrate,
    '-c:a', audioCodec,
    '-b:a', '192k',
    `output.${ext}`,
  ]);

  const data = await ffmpeg.readFile(`output.${ext}`);
  await ffmpeg.deleteFile('input.mp4');
  await ffmpeg.deleteFile(`output.${ext}`);
  onLog(`[export] 导出完成：output.${config.format}`);
  return data instanceof Uint8Array ? data : new Uint8Array(data as unknown as ArrayBuffer);
}

// ---------------------------------------------------------------------------
// Progress listener setup
// ---------------------------------------------------------------------------

export function onFFmpegProgress(
  ffmpeg: FFmpeg,
  callback: (progress: number) => void,
): () => void {
  const handler = ({ progress }: { progress: number }) => callback(progress);
  ffmpeg.on('progress', handler);
  return () => ffmpeg.off('progress', handler);
}

// ---------------------------------------------------------------------------
// Generate a mock SRT string (used by subtitleBurn when subtitleRecognize is mocked)
// ---------------------------------------------------------------------------

export function generateMockSRT(durationSecs: number): string {
  const lines: string[] = [];
  const segmentCount = Math.max(1, Math.floor(durationSecs / 5));
  for (let i = 0; i < segmentCount; i++) {
    const start = formatSrtTime(i * 5);
    const end = formatSrtTime(Math.min((i + 1) * 5, durationSecs));
    lines.push(`${i + 1}\n${start} --> ${end}\n第 ${i + 1} 段字幕内容\n`);
  }
  return lines.join('\n');
}

function formatSrtTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  const ms = 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}
