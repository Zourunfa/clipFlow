import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';

import { createAssetPreviewUrl } from '../lib/asset-session';
import { formatDuration } from '../lib/video-thumbnail';
import type { AssetItem } from '../types/workflow';

type VideoPreviewModalProps = {
  asset: AssetItem | null;
  onClose: () => void;
};

export default function VideoPreviewModal({ asset, onClose }: VideoPreviewModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [previewReady, setPreviewReady] = useState<boolean>(false);

  useEffect(() => {
    let mounted = true;
    if (!asset) return;

    // Revoke previous blob URL
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setPreviewReady(false);

    void createAssetPreviewUrl(asset).then((previewUrl) => {
      if (!mounted) {
        if (previewUrl) {
          URL.revokeObjectURL(previewUrl);
        }
        return;
      }

      objectUrlRef.current = previewUrl;
      setPreviewReady(Boolean(previewUrl));
    });

    return () => {
      mounted = false;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, [asset]);

  // ESC key to close
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function handleOverlayClick(event: React.MouseEvent<HTMLDivElement>) {
    if (event.target === overlayRef.current) {
      onClose();
    }
  }

  if (!asset) return null;

  return (
    <div
      className="video-preview-overlay"
      ref={overlayRef}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label={`预览 ${asset.name}`}
    >
      <div className="video-preview-modal">
        <header className="video-preview-header">
          <div className="video-preview-title">
            <strong>{asset.name}</strong>
            <span>{asset.sizeLabel}</span>
          </div>
          <button
            className="video-preview-close"
            onClick={onClose}
            type="button"
            aria-label="关闭"
          >
            <X size={20} />
          </button>
        </header>

        <div className="video-preview-player">
          {previewReady ? (
            <video controls src={objectUrlRef.current ?? undefined} key={asset.id}>
              <track kind="captions" />
            </video>
          ) : (
            <div className="empty-state">
              <strong>当前素材源不可直接预览</strong>
              <p>如果你刚刷新过页面，请重新导入该视频；在 Electron 模式下会优先尝试从原始文件路径恢复。</p>
            </div>
          )}
        </div>

        <footer className="video-preview-footer">
          {asset.duration != null && (
            <span className="video-preview-duration">
              {formatDuration(asset.duration)}
            </span>
          )}
          <span>{asset.format}</span>
        </footer>
      </div>
    </div>
  );
}
