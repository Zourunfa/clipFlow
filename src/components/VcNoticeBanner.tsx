import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

type VcNoticeBannerProps = {
  onInstallClick: () => void;
};

const STORAGE_KEY = 'clipflow_vc_notice_dismissed';

export default function VcNoticeBanner({ onInstallClick }: VcNoticeBannerProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Check if previously dismissed
    const dismissed = localStorage.getItem(STORAGE_KEY);
    if (dismissed) return;

    // Listen for VideoCaptioner status from Electron main process
    if (!window.electronAPI) return;

    const unsub = window.electronAPI.onVcStatus(({ available }) => {
      if (!available) {
        setVisible(true);
      } else {
        setVisible(false);
      }
    });

    return unsub;
  }, []);

  function handleDismiss() {
    setVisible(false);
    localStorage.setItem(STORAGE_KEY, 'true');
  }

  if (!visible) return null;

  return (
    <div className="vc-notice-banner" role="alert">
      <div className="vc-notice-content">
        <AlertTriangle size={15} />
        <span>
          <strong>videocaptioner</strong> 未安装，字幕识别/校对功能将使用模拟执行。
        </span>
        <button className="vc-notice-link" onClick={onInstallClick} type="button">
          了解如何安装 →
        </button>
      </div>
      <button className="vc-notice-close" onClick={handleDismiss} type="button" aria-label="关闭提示">
        <X size={14} />
      </button>
    </div>
  );
}
