import { useState } from 'react';
import { setBackendUrl, getBaseUrl } from '../../utils/backendUrl';

interface ConnectionSetupProps {
  onConnected: () => void;
}

export default function ConnectionSetup({ onConnected }: ConnectionSetupProps) {
  const [url, setUrl] = useState(() => getBaseUrl() || 'http://');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const ensureProtocol = (input: string) => {
    const trimmed = input.replace(/\/+$/, '');
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
      return `http://${trimmed}`;
    }
    return trimmed;
  };

  const handleTestConnection = async () => {
    setStatus('testing');
    setErrorMsg('');
    try {
      const testUrl = ensureProtocol(url);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(`${testUrl}/health`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (resp.ok) {
          setStatus('success');
        } else {
          setStatus('error');
          setErrorMsg(`服务器返回状态码 ${resp.status}`);
        }
      } catch (fetchErr) {
        clearTimeout(timeoutId);
        throw fetchErr;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连接失败';
      setStatus('error');
      // Show more detail for network errors
      setErrorMsg(msg.includes('abort') ? '连接超时' : msg);
    }
  };

  const handleSave = async () => {
    if (!url.trim()) return;
    setStatus('testing');
    setErrorMsg('');
    try {
      const testUrl = ensureProtocol(url);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const resp = await fetch(`${testUrl}/health`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!resp.ok) throw new Error(`服务器返回状态码 ${resp.status}`);
      } catch (fetchErr) {
        clearTimeout(timeoutId);
        throw fetchErr;
      }
      await setBackendUrl(testUrl);
      setStatus('success');
      onConnected();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '连接失败';
      setStatus('error');
      setErrorMsg(msg.includes('abort') ? '连接超时' : msg);
    }
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '24px',
      backgroundColor: '#0d1117',
      color: '#c9d1d9',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    }}>
      <div style={{ maxWidth: '400px', width: '100%' }}>
        <h1 style={{ fontSize: '24px', marginBottom: '8px', color: '#58a6ff' }}>
          CloudCLI
        </h1>
        <p style={{ marginBottom: '24px', color: '#8b949e', fontSize: '14px' }}>
          连接你的后端服务器
        </p>

        <label style={{ display: 'block', marginBottom: '8px', fontSize: '14px', fontWeight: 500 }}>
          后端地址
        </label>
        <input
          type="text"
          value={url}
          onChange={(e) => { setUrl(e.target.value); setStatus('idle'); }}
          placeholder="http://192.168.1.100:3001"
          style={{
            width: '100%',
            padding: '10px 12px',
            borderRadius: '6px',
            border: '1px solid #30363d',
            backgroundColor: '#161b22',
            color: '#c9d1d9',
            fontSize: '16px',
            marginBottom: '16px',
            boxSizing: 'border-box',
          }}
        />

        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
          <button
            onClick={handleTestConnection}
            disabled={status === 'testing' || !url.trim()}
            style={{
              flex: 1,
              padding: '10px 16px',
              borderRadius: '6px',
              border: '1px solid #30363d',
              backgroundColor: '#21262d',
              color: '#c9d1d9',
              cursor: status === 'testing' ? 'not-allowed' : 'pointer',
              fontSize: '14px',
            }}
          >
            {status === 'testing' ? '测试中...' : '测试连接'}
          </button>

          <button
            onClick={handleSave}
            disabled={status === 'testing' || !url.trim()}
            style={{
              flex: 1,
              padding: '10px 16px',
              borderRadius: '6px',
              border: 'none',
              backgroundColor: '#238636',
              color: '#ffffff',
              cursor: status === 'testing' ? 'not-allowed' : 'pointer',
              fontSize: '14px',
            }}
          >
            保存并连接
          </button>
        </div>

        {status === 'testing' && (
          <p style={{ color: '#8b949e', fontSize: '14px' }}>正在连接...</p>
        )}
        {status === 'success' && (
          <p style={{ color: '#3fb950', fontSize: '14px' }}>✓ 连接成功</p>
        )}
        {status === 'error' && (
          <p style={{ color: '#f85149', fontSize: '14px' }}>✗ {errorMsg}</p>
        )}
      </div>
    </div>
  );
}
