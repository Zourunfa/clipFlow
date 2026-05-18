import { useCallback, useEffect, useRef, useState } from 'react';

import type { AssetItem } from '../types/workflow';

type TimelinePanelProps = {
  asset: AssetItem | null;
  startTime: string; // 'HH:MM:SS'
  endTime: string;   // 'HH:MM:SS'
  duration: number;   // seconds
  onChange: (startTime: string, endTime: string) => void;
};

function parseTime(ts: string): number {
  const parts = ts.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(ts) || 0;
}

function formatTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export default function TimelinePanel({
  asset,
  startTime,
  endTime,
  duration,
  onChange,
}: TimelinePanelProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [playheadPos, setPlayheadPos] = useState<number>(0); // 0-100 %

  // Thumbnail strip: divide duration into N equal segments
  const thumbCount = Math.min(12, Math.max(4, Math.ceil(duration / 5)));
  const thumbWidth = 100 / thumbCount; // percentage per thumbnail

  // Drag state: 'left' | 'right' | 'playhead' | null
  const [dragging, setDragging] = useState<'left' | 'right' | 'playhead' | null>(null);
  const dragStartXRef = useRef(0);
  const dragStartSecsRef = useRef(0);

  const startSecs = parseTime(startTime);
  const endSecs = parseTime(endTime);

  const leftPct = (startSecs / (duration || 1)) * 100;
  const rightPct = (endSecs / (duration || 1)) * 100;

  const handleMouseDown = useCallback(
    (handle: 'left' | 'right' | 'playhead', event: React.MouseEvent) => {
      event.preventDefault();
      setDragging(handle);
      dragStartXRef.current = event.clientX;
      dragStartSecsRef.current =
        handle === 'left' ? startSecs : handle === 'right' ? endSecs : playheadPos * duration / 100;
    },
    [startSecs, endSecs, playheadPos, duration],
  );

  useEffect(() => {
    if (!dragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const dx = e.clientX - dragStartXRef.current;
      const dt = (dx / rect.width) * duration;
      const current = dragStartSecsRef.current + dt;

      if (dragging === 'left') {
        const newStart = clamp(current, 0, endSecs - 1);
        onChange(formatTime(newStart), endTime);
      } else if (dragging === 'right') {
        const newEnd = clamp(current, startSecs + 1, duration);
        onChange(startTime, formatTime(newEnd));
      } else if (dragging === 'playhead') {
        const newPos = clamp((current / duration) * 100, 0, 100);
        setPlayheadPos(newPos);
      }
    };

    const handleMouseUp = () => setDragging(null);

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [dragging, duration, startSecs, endSecs, startTime, endTime, onChange]);

  if (!asset) {
    return (
      <div className="timeline-panel timeline-panel--empty">
        <span>选择 <strong>智能裁剪</strong> 节点后显示时间轴</span>
      </div>
    );
  }

  return (
    <div className="timeline-panel">
      {/* Header */}
      <div className="timeline-header">
        <span className="timeline-title">
          {asset.name}
        </span>
        <div className="timeline-timestamps">
          <span className="timeline-ts timeline-ts--in">{startTime}</span>
          <span className="timeline-arrow">→</span>
          <span className="timeline-ts timeline-ts--out">{endTime}</span>
          <span className="timeline-duration">
            {formatTime(endSecs - startSecs)} / {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Track */}
      <div className="timeline-track-wrap" ref={trackRef}>
        {/* Thumbnail strip */}
        <div className="timeline-thumbs">
          {Array.from({ length: thumbCount }).map((_, i) => {
            const secs = (i / thumbCount) * duration;
            return (
              <div
                key={i}
                className="timeline-thumb"
                style={{ left: `${i * thumbWidth}%`, width: `${thumbWidth}%` }}
                title={formatTime(secs)}
              >
                {asset.thumbnail ? (
                  <img
                    src={asset.thumbnail}
                    alt=""
                    style={{ objectPosition: `${-i * 80}px 0` }}
                  />
                ) : (
                  <div className="timeline-thumb-placeholder" />
                )}
              </div>
            );
          })}
        </div>

        {/* Playhead */}
        <div
          className="timeline-playhead"
          style={{ left: `${playheadPos}%` }}
          onMouseDown={(e) => handleMouseDown('playhead', e)}
        />

        {/* Selected range overlay */}
        <div
          className="timeline-range"
          style={{ left: `${leftPct}%`, width: `${rightPct - leftPct}%` }}
        >
          {/* Left handle */}
          <div
            className="timeline-handle timeline-handle--left"
            onMouseDown={(e) => handleMouseDown('left', e)}
          />
          {/* Right handle */}
          <div
            className="timeline-handle timeline-handle--right"
            onMouseDown={(e) => handleMouseDown('right', e)}
          />
        </div>
      </div>
    </div>
  );
}
