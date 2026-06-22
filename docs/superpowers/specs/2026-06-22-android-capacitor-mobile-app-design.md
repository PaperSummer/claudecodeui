# Android 移动端 App 设计文档

## 概述

将 CloudCLI 前端打包为 Android APK，安装在手机上后通过内网穿透（frp/ZeroTier/Tailscale）连接公司电脑的后端服务，实现远程使用。

## 技术选型

| 维度 | 选择 | 理由 |
|------|------|------|
| 混合框架 | Ionic Capacitor 7.x | 用户选择，支持原生功能扩展 |
| 前端加载方式 | 内置 APK | 前端产物嵌入 APK，不依赖网络加载 UI |
| 后端地址配置 | App 内设置 | 启动引导 + 随时修改，持久化到 Preferences |
| WebSocket | Capacitor WebView 原生支持 | 无需额外插件 |
| HTTP | cleartext 明文 | 内网穿透场景，不强制 HTTPS |

## 架构

```
Android APK
 ┌─────────────────────────────────────────┐
 │  Capacitor WebView                       │
 │  ┌───────────────────────────────────┐  │
 │  │  React SPA (从 dist/ 本地加载)     │  │
 │  │                                    │  │
 │  │  API Layer ─── backendUrl 前缀 ────┼──┼──► http://<tunnel-ip>:3001
 │  │  WebSocket ─── backendUrl 前缀 ────┼──┼──► ws://<tunnel-ip>:3001
 │  │  shell WS ──── backendUrl 前缀 ────┼──┼──► ws://<tunnel-ip>:3001
 │  │                                    │  │
 │  │  连接设置页 (首次引导 + 随时可改)  │  │
 │  └───────────────────────────────────┘  │
 │                                         │
 │  Capacitor Preferences (URL 持久化)      │
 └─────────────────────────────────────────┘
```

### 连接流程

```
App 启动
 └→ 检测 Capacitor 模式？
      └→ 是 → Preferences 中是否有后端 URL？
           └→ 有 → initBaseUrl() → 进入主界面
           └→ 无 → 显示 ConnectionSetup 页面
                └→ 用户输入地址 → "测试连接" → /health 验证
                └→ 验证通过 → 保存 → 进入主界面
      └→ 否 → 正常加载（现有逻辑，相对 URL）
```

## 详细设计

### 1. Capacitor 项目配置

#### 新增文件：`capacitor.config.ts`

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

#### 新增/修改依赖

```json
{
  "devDependencies": {
    "@capacitor/android": "^7.0.0",
    "@capacitor/cli": "^7.0.0",
    "@capacitor/core": "^7.0.0",
    "@capacitor/preferences": "^7.0.0"
  },
  "scripts": {
    "build:capacitor": "vite build --mode capacitor && npx cap copy",
    "open:android": "npx cap open android"
  }
}
```

#### 新增文件：`.env.capacitor`

```
VITE_IS_CAPACITOR=true
VITE_IS_PLATFORM=false
```

### 2. 后端 URL 服务层

**新增文件：** `src/utils/backendUrl.ts`

职责：
- 检测 Capacitor 环境（`Capacitor.isNativePlatform()`）
- 运行时内存缓存后端 URL（避免每次 API 调用都异步读 Preferences）
- 提供同步的 `getBaseUrl()` 供 API 层和 WebSocket 层使用
- 提供异步的读/写/清 Preferences 方法

```
API:
- isCapacitor(): boolean           — 同步检测是否原生环境
- getBaseUrl(): string             — 从内存缓存同步读取
- initBaseUrlFromStorage(): Promise<void> — App 启动时异步加载 Preferences → 写入缓存
- setBackendUrl(url): Promise      — 保存 URL + 更新缓存
- clearBackendUrl(): Promise       — 清除 URL + 缓存
- buildApiUrl(path): string        — 同步合成完整 URL（缓存层 + 路径）
- buildWsUrl(path): string         — 同步合成 WebSocket URL

初始化流程：

```
App 启动 → isCapacitor()?
  └→ true → initBaseUrlFromStorage() (异步)
       └→ Preferences 有值 → 写入缓存 → 进入主界面
       └→ Preferences 无值 → 写入空字符串 → 引导页
  └→ false → 跳过（空字符串），正常渲染
```

初始化期间 WebSocket 不会建立（`buildWsUrl` 返回 null），API 调用使用相对路径（`getBaseUrl()` 返回空字符串），但 Capacitor 模式下 API 调用会因前缀为空而失效——因此必须等初始化完成才渲染主界面。
```

### 3. 连接层改造

#### 3a. `src/utils/api.js`

- `authenticatedFetch` 在发起 `fetch()` 前，通过 `getBaseUrl()` 获取前缀
- 如果 `getBaseUrl()` 返回非空字符串，则拼接到请求 URL 前
- **注意**：`api.auth.status()` 和 `api.auth.login()` 等直接使用 `fetch()` 而非 `authenticatedFetch()` 的方法同样需要 base URL 前缀
- **注意**：`api.searchConversationsUrl()` 返回 URL 字符串供前端直接使用，也需要补全 base URL
- 所有 `api.xxx` 方法保持返回 Promise 接口不变
- 解决方案：统一通过一个 `prefixUrl(url)` 工具函数包装所有 URL 产出，同步判断 `getBaseUrl()`

#### 3b. `src/constants/config.ts`

新增常量：

```typescript
export const IS_CAPACITOR = import.meta.env.VITE_IS_CAPACITOR === 'true';
```

#### 3c. `src/contexts/WebSocketContext.tsx`

`buildWebSocketUrl(token)`：

```
if (isCapacitor() && getBaseUrl())
  → ws://<backend-host>/ws?token=<token>
else
  → 原有逻辑（window.location.host）
```

#### 3d. `src/components/shell/utils/socket.ts`

`getShellWebSocketUrl()`：

```
if (isCapacitor() && getBaseUrl())
  → ws://<backend-host>/shell?token=<token>
else
  → 原有逻辑（window.location.host）
```

### 4. 连接设置 UI

#### 4a. 首次启动引导

**新增组件：** `src/components/mobile/ConnectionSetup.tsx`

- 全屏覆盖，阻止进入主界面（当无后端 URL 时）
- 输入框：后端地址（占位符 `http://192.168.1.100:3001`）
- 按钮："测试连接" → 调用 `/health` → 显示状态反馈
- 按钮："保存并连接" → `setBackendUrl()` → 调用 `initBaseUrl()` → 进入主界面
- 支持在设置中再次打开

#### 4b. 连接状态指示器

**新增组件：** `src/components/mobile/ConnectionStatus.tsx`

- 侧边栏底部显示小圆点（绿/红/灰）
- 显示当前连接的后端地址
- "重连"按钮

#### 4c. App 初始化修改

**修改：** `src/App.tsx`

- 在应用根组件挂载时检测 Capacitor 模式
- 异步加载 Preferences → 调用 `initBaseUrl()`
- 根据是否有 URL 决定显示 ConnectionSetup 还是正常界面
- **时序问题**：WebSocket 和 API 可能在 Preferences 加载完成前被调用。解决方案：
  - App 启动时增加一个 `isInitializing` 状态
  - Capacitor 模式下，等待 `initBaseUrlFromStorage()` 完成后才渲染主界面
  - 初始化期间显示加载中页面（带 App 名称/LOGO）
  - 非 Capacitor 模式保持现有行为（立即渲染）

### 5. 构建与打包

```bash
# 1. 安装 Capacitor 依赖
npm install @capacitor/core @capacitor/cli @capacitor/android @capacitor/preferences

# 2. 初始化 Capacitor（仅首次）
npx cap init CloudCLI com.cloudcli.mobile

# 3. 添加 Android 平台（仅首次）
npx cap add android

# 4. 构建前端 + 同步到 Android 项目
npm run build:capacitor
# 等效于：vite build --mode capacitor && npx cap copy

# 5. （可选）同步插件
npx cap sync

# 6. 打开 Android Studio 打包 APK
npm run open:android
# 等效于：npx cap open android
```

在 Android Studio 中：
1. Build → Build Bundle(s) / APK(s) → Build APK
2. 生成的 APK 位于 `android/app/build/outputs/apk/debug/`

### 6. 需修改/新增文件清单

| 文件 | 操作 |
|------|------|
| `capacitor.config.ts` | **新增** — Capacitor 配置 |
| `.env.capacitor` | **新增** — Capacitor 构建环境变量 |
| `src/utils/backendUrl.ts` | **新增** — 后端 URL 服务层 |
| `src/components/mobile/ConnectionSetup.tsx` | **新增** — 连接设置页面 |
| `src/components/mobile/ConnectionStatus.tsx` | **新增** — 连接状态指示器 |
| `src/components/mobile/index.ts` | **新增** — barrel export |
| `src/utils/api.js` | **修改** — 添加 base URL 拼接 |
| `src/constants/config.ts` | **修改** — 添加 IS_CAPACITOR |
| `src/contexts/WebSocketContext.tsx` | **修改** — Capacitor WebSocket URL |
| `src/components/shell/utils/socket.ts` | **修改** — Capacitor Shell WS URL |
| `src/App.tsx` | **修改** — Capacitor 初始化流程 |
| `package.json` | **修改** — 添加 Capacitor 脚本和依赖 |

### 7. 异常处理

| 场景 | 处理 |
|------|------|
| 未配置后端地址 | 显示 ConnectionSetup 引导页 |
| 后端连接超时/无响应 | UI 显示连接失败提示，3 秒自动重试 |
| WebSocket 断连 | 现有重连逻辑（3 秒间隔）继续生效 |
| 配置了无效地址 | "测试连接"返回失败，不清除已有配置 |
| Preferences 读取失败 | 回退到空字符串，显示引导页 |
| 后端地址变更 | 重新初始化 baseUrl 缓存，触发 WebSocket 重连 |
