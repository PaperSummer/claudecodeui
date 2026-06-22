# Android Capacitor 移动端 App 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将 CloudCLI 前端打包为 Android APK，手机通过内网穿透远程连接公司电脑后端

**Architecture:** 使用 Ionic Capacitor 7.x 将 Vite 构建产物（`dist/`）嵌入 APK，新增后端 URL 服务层（`src/utils/backendUrl.ts`）统一管理连接目标，修改现有 API/WebSocket 连接层以支持可配置后端地址，新增连接设置 UI

**Tech Stack:** React 18, Capacitor 7.x, TypeScript, Preferences 插件, Android SDK

## 全局约束

- Capacitor appId: `com.cloudcli.mobile`
- Capacitor webDir: `dist`
- Capacitor server.cleartext: `true`（内网穿透场景允许 HTTP）
- 前端产物嵌入 APK，APK 启动时从本地加载 UI
- 后端地址存储在 `@capacitor/preferences` 中，key 为 `cloudcli_backend_url`
- 非 Capacitor 模式（浏览器开发）保持现有行为不变

---

### Task 1: Capacitor 项目脚手架搭建

**Files:**
- Create: `capacitor.config.ts`
- Create: `.env.capacitor`
- Modify: `package.json`（添加依赖和脚本）

**Interfaces:**
- Consumes: 无
- Produces: Capacitor 项目配置、构建脚本、Android 原生项目目录

- [ ] **Step 1: 安装 Capacitor 依赖**

```bash
cd D:/WebStromProjects/claudecodeui
npm install @capacitor/core@^7.0.0 @capacitor/cli@^7.0.0 @capacitor/android@^7.0.0 @capacitor/preferences@^7.0.0
```

- [ ] **Step 2: 创建 `capacitor.config.ts`**

```typescript
import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cloudcli.mobile',
  appName: 'CloudCLI',
  webDir: 'dist',
  server: {
    allowNavigation: ['*'],
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
```

- [ ] **Step 3: 创建 `.env.capacitor`**

```
VITE_IS_CAPACITOR=true
VITE_IS_PLATFORM=false
```

- [ ] **Step 4: 修改 `package.json` 添加 Capacitor 脚本**

在 `scripts` 字段中追加：

```json
{
  "build:capacitor": "vite build --mode capacitor && npx cap copy",
  "open:android": "npx cap open android"
}
```

- [ ] **Step 5: 初始化 Capacitor 并添加 Android 平台**

```bash
cd D:/WebStromProjects/claudecodeui
npx cap init CloudCLI com.cloudcli.mobile
npx cap add android
```

- [ ] **Step 6: 验证 Capacitor 项目生成**

```bash
ls android/  # 应看到 app/ build.gradle settings.gradle 等文件
```

- [ ] **Step 7: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add capacitor.config.ts .env.capacitor package.json android/
git commit -m "feat(mobile): add Capacitor project scaffolding for Android"
```

---

### Task 2: 后端 URL 服务层

**Files:**
- Create: `src/utils/backendUrl.ts`

**Interfaces:**
- Consumes: 无
- Produces:
  - `isCapacitor(): boolean` — 检测是否 Capacitor 原生环境
  - `getBaseUrl(): string` — 从内存缓存同步读后端地址，无地址返回 `''`
  - `initBaseUrlFromStorage(): Promise<void>` — 异步从 Preferences 加载地址到缓存
  - `setBackendUrl(url: string): Promise<void>` — 保存地址到 Preferences + 更新缓存
  - `clearBackendUrl(): Promise<void>` — 清除地址 + 缓存

- [ ] **Step 1: 创建 `src/utils/backendUrl.ts`**

```typescript
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const STORAGE_KEY = 'cloudcli_backend_url';

/**
 * Runtime memory cache for the backend URL.
 * - `undefined` = not initialized yet
 * - `string` = initialized (may be empty if no URL saved)
 */
let cachedUrl: string | undefined = undefined;

export function isCapacitor(): boolean {
  try {
    return !!Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Synchronously get the current backend URL.
 * Returns empty string if running in browser mode or not configured.
 * NEVER returns undefined after initBaseUrlFromStorage() completes.
 */
export function getBaseUrl(): string {
  return cachedUrl ?? '';
}

/**
 * Load the saved backend URL from Capacitor Preferences into the sync cache.
 * Must be called once at app startup before any API/WebSocket calls.
 * Safe to call in non-Capacitor mode — returns immediately.
 */
export async function initBaseUrlFromStorage(): Promise<void> {
  if (!isCapacitor()) {
    cachedUrl = '';
    return;
  }
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    cachedUrl = value?.replace(/\/+$/, '') || '';
  } catch {
    cachedUrl = '';
  }
}

/**
 * Save a new backend URL and update the sync cache.
 */
export async function setBackendUrl(url: string): Promise<void> {
  const cleanUrl = url.replace(/\/+$/, '');
  await Preferences.set({ key: STORAGE_KEY, value: cleanUrl });
  cachedUrl = cleanUrl;
}

/**
 * Clear the saved backend URL from storage and cache.
 */
export async function clearBackendUrl(): Promise<void> {
  await Preferences.remove({ key: STORAGE_KEY });
  cachedUrl = '';
}
```

- [ ] **Step 2: 运行 TypeScript 类型检查**

```bash
cd D:/WebStromProjects/claudecodeui
npx tsc --noEmit -p tsconfig.json 2>&1 | head -30
```
Expected: 没有关于 `backendUrl.ts` 的类型错误（或者项目已有的其他类型错误，但至少不新增）

- [ ] **Step 3: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/utils/backendUrl.ts
git commit -m "feat(mobile): add backend URL service layer with Capacitor Preferences persistence"
```

---

### Task 3: 配置常量 + API 层改造

**Files:**
- Modify: `src/constants/config.ts`
- Modify: `src/utils/api.js`

**Interfaces:**
- Consumes: `getBaseUrl()` from `src/utils/backendUrl.ts`
- Produces:
  - `IS_CAPACITOR: boolean` export from `config.ts`
  - `api.xxx` methods in `api.js` — all now prepend base URL when in Capacitor mode

- [ ] **Step 1: 修改 `src/constants/config.ts`**

在 `IS_PLATFORM` 常量下方添加：

```typescript
/**
 * Environment Flag: Is Capacitor
 * Indicates if the app is running as a Capacitor native app (Android/iOS).
 */
export const IS_CAPACITOR = import.meta.env.VITE_IS_CAPACITOR === 'true';
```

- [ ] **Step 2: 修改 `src/utils/api.js`**

在文件顶部添加两个工具函数，并修改所有 URL 产出位置：

```javascript
import { IS_PLATFORM } from "../constants/config";
import { getBaseUrl, isCapacitor } from "./backendUrl";

/**
 * Prepend configured backend base URL to the given path.
 * In browser mode (non-Capacitor) or when no URL configured, returns the path as-is.
 */
const prefixUrl = (url) => {
  if (!isCapacitor()) return url; // browser mode — use relative URLs
  const base = getBaseUrl();
  if (!base) return url;
  return `${base}${url.startsWith('/') ? url : `/${url}`}`;
};
```

然后修改所有 `fetch()` 和 `authenticatedFetch()` 调用的 URL 参数使用 `prefixUrl()`：

```javascript
// auth endpoints (no token required)
auth: {
  status: () => fetch(prefixUrl('/api/auth/status')),
  login: (username, password) => fetch(prefixUrl('/api/auth/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  }),
  register: (username, password) => fetch(prefixUrl('/api/auth/register'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  }),
  user: () => authenticatedFetch(prefixUrl('/api/auth/user')),
  logout: () => authenticatedFetch(prefixUrl('/api/auth/logout'), { method: 'POST' }),
},
```

```javascript
// 修改 authenticatedFetch 内部从 fetch(url) 改为 fetch(prefixUrl(url))
// 但更好的方式：在传参时就已经 prefixUrl，所以 authenticatedFetch 本身不需要改
```

实际上，最干净的改法是让 `api.js` 中所有 `api.xxx` 方法在调用 `fetch()` 或 `authenticatedFetch()` 时，URL 参数已经经过 `prefixUrl()` 处理。这样 `authenticatedFetch` 内部实现不需要改动。

完整修改清单（`api.js` 内的每一处 URL 产出）：

| 位置 | 修改 |
|------|------|
| `auth.status` | `fetch('/api/auth/status')` → `fetch(prefixUrl('/api/auth/status'))` |
| `auth.login` | `fetch('/api/auth/login', ...)` → `fetch(prefixUrl('/api/auth/login'), ...)` |
| `auth.register` | `fetch('/api/auth/register', ...)` → `fetch(prefixUrl('/api/auth/register'), ...)` |
| `auth.user` | `authenticatedFetch('/api/auth/user')` → `authenticatedFetch(prefixUrl('/api/auth/user'))` |
| `auth.logout` | `authenticatedFetch('/api/auth/logout', ...)` → `authenticatedFetch(prefixUrl('/api/auth/logout'), ...)` |
| `projects()` | `authenticatedFetch('/api/projects')` → `authenticatedFetch(prefixUrl('/api/projects'))` |
| `archivedProjects()` | `authenticatedFetch('/api/projects/archived')` → `authenticatedFetch(prefixUrl('/api/projects/archived'))` |
| `projectSessions(...)` | `authenticatedFetch(\`/api/projects/...\`)` → `authenticatedFetch(prefixUrl(\`/api/projects/...\`))` |
| (以此类推，每个方法都加上 `prefixUrl()`) |
| `searchConversationsUrl(...)` | `return \`/api/providers/...\`` → `return prefixUrl(\`/api/providers/...\`)` |
| `get:` | `authenticatedFetch(\`/api${endpoint}\`)` → `authenticatedFetch(prefixUrl(\`/api${endpoint}\`))` |
| `post:` | 同上 |
| `put:` | 同上 |
| `delete:` | 同上 |

- [ ] **Step 3: 验证配置和 API 模块**

```bash
cd D:/WebStromProjects/claudecodeui
# 检查 TypeScript（js 文件会被 tsc 跳过，但 config.ts 中的新导出需要）
npx tsc --noEmit -p tsconfig.json 2>&1 | head -20
```

Expected: 没有因本次修改新增的类型错误

- [ ] **Step 4: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/constants/config.ts src/utils/api.js
git commit -m "feat(mobile): add IS_CAPACITOR config and prefixUrl to API layer"
```

---

### Task 4: WebSocket 连接层改造

**Files:**
- Modify: `src/contexts/WebSocketContext.tsx`
- Modify: `src/components/shell/utils/socket.ts`

**Interfaces:**
- Consumes: `isCapacitor()`, `getBaseUrl()` from `src/utils/backendUrl.ts`
- Produces: Capacitor 模式下 WebSocket 连接使用配置的后端地址

- [ ] **Step 1: 修改 `src/contexts/WebSocketContext.tsx`**

修改 `buildWebSocketUrl` 函数：

```typescript
import { isCapacitor, getBaseUrl } from '../utils/backendUrl';

const buildWebSocketUrl = (token: string | null) => {
  // Capacitor 模式：使用配置的后端地址
  if (isCapacitor()) {
    const base = getBaseUrl();
    if (!base) return null;
    const protocol = base.startsWith('https') ? 'wss:' : 'ws:';
    const host = base.replace(/^https?:\/\//, '');
    if (!token) return null;
    return `${protocol}//${host}/ws?token=${encodeURIComponent(token)}`;
  }

  // 原有逻辑（非 Capacitor 模式）
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (IS_PLATFORM) return `${protocol}//${window.location.host}/ws`;
  if (!token) return null;
  return `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
};
```

- [ ] **Step 2: 修改 `src/components/shell/utils/socket.ts`**

```typescript
import { isCapacitor, getBaseUrl } from '../../../../utils/backendUrl';

export function getShellWebSocketUrl(): string | null {
  // Capacitor 模式：使用配置的后端地址
  if (isCapacitor()) {
    const base = getBaseUrl();
    if (!base) return null;
    const protocol = base.startsWith('https') ? 'wss:' : 'ws:';
    const host = base.replace(/^https?:\/\//, '');
    const token = localStorage.getItem('auth-token');
    if (!token) return null;
    return `${protocol}//${host}/shell?token=${encodeURIComponent(token)}`;
  }

  // 原有逻辑（非 Capacitor 模式）
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  if (IS_PLATFORM) {
    return `${protocol}//${window.location.host}/shell`;
  }
  const token = localStorage.getItem('auth-token');
  if (!token) {
    console.error('No authentication token found for Shell WebSocket connection');
    return null;
  }
  return `${protocol}//${window.location.host}/shell?token=${encodeURIComponent(token)}`;
}
```

- [ ] **Step 3: 验证 WebSocket 改造**

```bash
cd D:/WebStromProjects/claudecodeui
npx tsc --noEmit -p tsconfig.json 2>&1 | head -20
```

Expected: 没有因本次修改新增的类型错误

- [ ] **Step 4: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/contexts/WebSocketContext.tsx src/components/shell/utils/socket.ts
git commit -m "feat(mobile): add Capacitor WebSocket URL resolution in chat and shell"
```

---

### Task 5: ConnectionSetup 连接设置组件

**Files:**
- Create: `src/components/mobile/ConnectionSetup.tsx`
- Create: `src/components/mobile/index.ts`

**Interfaces:**
- Consumes: `isCapacitor()`, `setBackendUrl()`, `getBaseUrl()` from `src/utils/backendUrl.ts`
- Produces: `ConnectionSetup` 组件 — 全屏连接配置界面

- [ ] **Step 1: 创建 `src/components/mobile/ConnectionSetup.tsx`**

```tsx
import { useState } from 'react';
import { setBackendUrl, getBaseUrl } from '../../utils/backendUrl';

interface ConnectionSetupProps {
  onConnected: () => void;
}

export default function ConnectionSetup({ onConnected }: ConnectionSetupProps) {
  const [url, setUrl] = useState(() => getBaseUrl() || 'http://');
  const [status, setStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleTestConnection = async () => {
    setStatus('testing');
    setErrorMsg('');
    try {
      const testUrl = url.replace(/\/+$/, '');
      const resp = await fetch(`${testUrl}/health`, {
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        setStatus('success');
      } else {
        setStatus('error');
        setErrorMsg(`服务器返回状态码 ${resp.status}`);
      }
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : '连接失败');
    }
  };

  const handleSave = async () => {
    if (!url.trim()) return;
    setStatus('testing');
    setErrorMsg('');
    try {
      const testUrl = url.replace(/\/+$/, '');
      const resp = await fetch(`${testUrl}/health`, {
        signal: AbortSignal.timeout(5000),
      });
      if (!resp.ok) throw new Error(`服务器返回状态码 ${resp.status}`);
      await setBackendUrl(testUrl);
      setStatus('success');
      onConnected();
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : '连接失败');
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
```

- [ ] **Step 2: 创建 `src/components/mobile/index.ts`**

```typescript
export { default as ConnectionSetup } from './ConnectionSetup';
```

- [ ] **Step 3: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/components/mobile/
git commit -m "feat(mobile): add ConnectionSetup component for backend URL configuration on first launch"
```

---

### Task 6: ConnectionStatus 连接状态指示器

**Files:**
- Create: `src/components/mobile/ConnectionStatus.tsx`
- Modify: `src/components/mobile/index.ts`

**Interfaces:**
- Consumes: `getBaseUrl()`, `isCapacitor()` from `src/utils/backendUrl.ts`
- Produces: ConnectionStatus 组件 — 侧边栏底部显示连接状态

- [ ] **Step 1: 创建 `src/components/mobile/ConnectionStatus.tsx`**

```tsx
import { useState, useEffect } from 'react';
import { getBaseUrl, isCapacitor } from '../../utils/backendUrl';

export default function ConnectionStatus() {
  const [online, setOnline] = useState(false);
  const [checking, setChecking] = useState(true);
  const baseUrl = getBaseUrl();

  // 只在 Capacitor 模式下需要检测心跳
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
```

- [ ] **Step 2: 更新 `src/components/mobile/index.ts`**

```typescript
export { default as ConnectionSetup } from './ConnectionSetup';
export { default as ConnectionStatus } from './ConnectionStatus';
```

- [ ] **Step 3: 在 SidebarFooter 中集成 ConnectionStatus**

修改 `src/components/sidebar/view/subcomponents/SidebarFooter.tsx`：

在文件顶部添加 import：

```typescript
import ConnectionStatus from '../../../mobile/ConnectionStatus';
```

在 return 语句的 `</div>`（闭合外层 flex-shrink-0 div）之前添加：

```tsx
{/* Mobile connection status — Capacitor only */}
<ConnectionStatus />
```

- [ ] **Step 4: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/components/mobile/ src/components/sidebar/
git commit -m "feat(mobile): add ConnectionStatus and integrate into SidebarFooter"
```

---

### Task 7: App 初始化流程改造

**Files:**
- Modify: `src/App.tsx`

**Interfaces:**
- Consumes:
  - `initBaseUrlFromStorage()`, `getBaseUrl()`, `isCapacitor()` from `src/utils/backendUrl.ts`
  - `ConnectionSetup` from `src/components/mobile/ConnectionSetup.tsx`

- [ ] **Step 1: 修改 `src/App.tsx`**

在文件头添加 imports，并修改 `App` 组件：

```typescript
import { useState, useEffect } from 'react';
import { initBaseUrlFromStorage, getBaseUrl, isCapacitor } from './utils/backendUrl';
import ConnectionSetup from './components/mobile/ConnectionSetup';
```

将 `App` 函数本体改为：

```typescript
export default function App() {
  const routerBasename = detectRouterBasename();
  const [isInitializing, setIsInitializing] = useState(isCapacitor());
  const [hasBackendUrl, setHasBackendUrl] = useState(false);

  useEffect(() => {
    if (!isCapacitor()) {
      setIsInitializing(false);
      return;
    }

    initBaseUrlFromStorage().then(() => {
      const url = getBaseUrl();
      setHasBackendUrl(!!url);
      setIsInitializing(false);
    });
  }, []);

  // Capacitor 初始化中 — 显示加载屏
  if (isInitializing) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        backgroundColor: '#0d1117',
        color: '#c9d1d9',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}>
        <h1 style={{ fontSize: '28px', color: '#58a6ff', marginBottom: '16px' }}>
          CloudCLI
        </h1>
        <p style={{ color: '#8b949e' }}>初始化中...</p>
      </div>
    );
  }

  // Capacitor 模式但未配置后端地址 — 显示连接设置
  if (isCapacitor() && !hasBackendUrl) {
    return (
      <ConnectionSetup
        onConnected={() => {
          setHasBackendUrl(true);
        }}
      />
    );
  }

  // 正常渲染主应用
  return (
    <I18nextProvider i18n={i18n}>
      <ThemeProvider>
        <AuthProvider>
          <WebSocketProvider>
            <PluginsProvider>
              <TasksSettingsProvider>
                <TaskMasterProvider>
                <ProtectedRoute>
                  <Router basename={routerBasename}>
                    <Routes>
                      <Route path="/" element={<AppContent />} />
                      <Route path="/session/:sessionId" element={<AppContent />} />
                    </Routes>
                  </Router>
                </ProtectedRoute>
                </TaskMasterProvider>
              </TasksSettingsProvider>
            </PluginsProvider>
          </WebSocketProvider>
        </AuthProvider>
      </ThemeProvider>
    </I18nextProvider>
  );
}
```

- [ ] **Step 2: 验证 TypeScript 类型**

```bash
cd D:/WebStromProjects/claudecodeui
npx tsc --noEmit -p tsconfig.json 2>&1 | head -20
```

Expected: 没有新增类型错误

- [ ] **Step 3: 提交**

```bash
cd D:/WebStromProjects/claudecodeui
git add src/App.tsx
git commit -m "feat(mobile): add Capacitor init flow with ConnectionSetup gate in App.tsx"
```

---

### Task 8: 构建 APK 并验证

**Files:** （无需修改代码，运行构建流程）

- [ ] **Step 1: 构建前端产物（Capacitor 模式）**

```bash
cd D:/WebStromProjects/claudecodeui
npm run build:capacitor
```

Expected:
- `vite build --mode capacitor` 成功输出到 `dist/`
- `npx cap copy` 成功同步到 `android/app/src/main/assets/public/`

- [ ] **Step 2: 打开 Android Studio**

```bash
cd D:/WebStromProjects/claudecodeui
npm run open:android
```

Expected: Android Studio 打开并加载 `android/` 项目

- [ ] **Step 3: 在 Android Studio 中构建 APK**

在 Android Studio 中：
1. Build → Build Bundle(s) / APK(s) → Build APK
2. 等待构建完成

Expected: 生成 `android/app/build/outputs/apk/debug/app-debug.apk`

- [ ] **Step 4: 安装 APK 到手机并验证**

```bash
# 如果手机通过 adb 连接
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

验证项目:
1. 首次启动显示连接设置页面
2. 输入合法的后端地址（如 `http://<内网穿透域名>:3001`）
3. 点击"保存并连接"
4. 正常进入主界面，展示项目列表

- [ ] **Step 5: 提交构建产物配置**

```bash
cd D:/WebStromProjects/claudecodeui
git add android/
git commit -m "feat(mobile): add Android platform files and first APK build configuration"
```
