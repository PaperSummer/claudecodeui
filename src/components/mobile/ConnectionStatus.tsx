import { useState, useEffect } from 'react';
import { getBaseUrl, isCapacitor } from '../../utils/backendUrl';

export default function ConnectionStatus() {
  const [online, setOnline] = useState(false);
  const [checking, setChecking] = useState(true);
  const baseUrl = getBaseUrl();

  // Only check heartbeat in Capacitor mode
  const show = isCapacitor() && baseUrl;

  useEffect(() => {
    if (!show) return;

    let cancelled = false;
    const check = () => {
      setChecking(true);
      fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(3000) })
        .then((r) => { if (!cancelled) { setOnline(r.ok); setChecking(false); } })
        .catch(() => { if (!cancelled) { setOnline(false); setChecking(false); } });
    };

    check();
    const interval = setInterval(check, 30000);
    return () => { cancelled = true; clearInterval(interval); };
  }, [show, baseUrl]);

  if (!show) return null;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '8px 12px',
      borderTop: '1px solid #21262d',
      fontSize: '12px',
      color: '#8b949e',
    }}>
      <span style={{
        width: '8px',
        height: '8px',
        borderRadius: '50%',
        backgroundColor: checking ? '#8b949e' : online ? '#3fb950' : '#f85149',
        flexShrink: 0,
      }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {checking ? '检测中...' : online ? baseUrl : '未连接'}
      </span>
    </div>
  );
}
