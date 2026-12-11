# Qore Music 项目规划与架构设计

> **核心定位**：打造一款**优先适配 Windows** 的独立桌面音乐播放器，深度融合 **QQ 音乐原生曲库与账号体系**，并通过 **AMLL 引擎 + TTML/QRC 双源逐字歌词管线** 实现 **1:1 还原 Apple Music 的沉浸式歌词动效与视觉美学**；同时支持无版权/受限曲目的**可插拔扩展音源兜底**。

---

## 1. 技术栈选型

| 模块 | 方案 | 说明 |
| :--- | :--- | :--- |
| **桌面框架** | **Electron + electron-vite** | 内置统一版本 Chromium，保证 AMLL WebGL 流光背景与毛玻璃表现一致；主进程运行 Node.js，方便实现 `musicu.fcg`、QRC 解密及加载第三方 JS 音源插件。 |
| **前端框架** | **React 18 + TypeScript + Tailwind CSS** | 与 AMLL 官方 React 绑定深度契合，UI 层零 Electron 直调，方便后续跨端复用。 |
| **歌词与视觉引擎** | **`@applemusic-like-lyrics/core` + `@applemusic-like-lyrics/react` + `@applemusic-like-lyrics/lyric`** | 1:1 还原 Apple Music 弹簧物理滚动、逐字辉光、对唱左右对齐、背景和声行、景深模糊与流体专辑背景。 |
| **音频播放引擎** | **HTML5 Audio + rAF 高精度时钟** | 60/120fps 驱动 AMLL 逐字渲染，并内置虚拟时钟演示模式。 |
| **状态与本地存储** | **Zustand + 本地 JSON 存储** | 轻量响应式播放状态管理；持久化保存登录态 Cookie 与本地歌词缓存。 |

### 跨端兼容架构策略（Windows 优先 -> macOS / Linux / Android 复用）
- 协议层与歌词管线（`src/core`）和前端 UI/AMLL 层（`src/renderer`）与 Electron 彻底解耦：通过抽象 `HttpClient`、`StorageAdapter` 接口注入平台实现。
- Windows / macOS / Linux 可直接用 Electron 打包；未来移植 Android 时可用 Capacitor / Tauri Mobile 包裹同一套 `src/core` + `src/renderer` 复用 90%+ 代码。

---

## 2. 系统总体架构

```mermaid
flowchart TD
    subgraph Renderer["Renderer 渲染进程 (React + TypeScript)"]
        UI["主界面 (搜索 / 歌单 / 曲库 / 播放栏)"]
        AMLL["1:1 全屏歌词页 (AMLL LyricPlayer + BackgroundRender)"]
        Audio["音频引擎 (Audio + rAF 高精度时间轴)"]
        Store["Zustand 状态中心 (播放队列 / 登录态 / 设置)"]
    end

    subgraph IPC["IPC 安全桥接 (Preload)"]
        Bridge["window.qppleAPI"]
    end

    subgraph Main["Main 主进程 (Node.js 薄壳层)"]
        QQ["QQMusicAdapter (扫码登录 / Cookie / musicu.fcg)"]
        Fallback["FallbackSourceManager (可插拔外部 JS 音源兜底)"]
        LyricPipe["LyricPipeline (TTML DB + QRC 解密 + LRC 降级)"]
        Native["WindowsNativeService (SMTC / 全局热键 / 窗口特效)"]
        Cache["本地持久化 (凭证 / 歌词缓存 / 音频缓存)"]
    end

    UI <--> Store
    AMLL <--> Store
    Audio --> AMLL
    Store <--> Bridge
    Bridge <--> QQ
    Bridge <--> Fallback
    Bridge <--> LyricPipe
    Bridge <--> Native
    QQ --> Cache
    LyricPipe --> Cache
```

---

## 3. 核心模块设计

### 3.1 QQ 音乐接入与可插拔兜底音源
1. **官方账号体系（`src/core/qqmusic/adapter.ts`）**：
   - 支持手动导入 Cookie（已完成）及 QQ/微信扫码登录（Phase 2）。
   - 封装 `musicu.fcg` 聚合接口（搜索、曲目直链、歌单同步），按账号权益自动回落音质（HR → SQ → HQ → Standard）。
2. **无版权/受限曲目兜底（`src/core/fallback/manager.ts`）**：
   - 当官方接口返回无版权、仅试听片段或直链为空时，按优先级调用用户导入的外部 JS 音源插件；主程序本身不内置侵权直链。

### 3.2 三级逐字歌词融合管线（`src/core/lyrics/pipeline.ts`）
- **缓存层**：按 `songId` / `mid` 命中本地缓存后 0 延迟渲染。
- **L1（最佳效果）**：优先拉取 `amll-ttml-db` 的 `qq-lyrics/{songId}.ttml`，原生支持对唱（`isDuet`）、背景和声（`isBG`）、逐字时间戳、翻译与罗马音。
- **L2（主力覆盖）**：QQ 音乐原生 QRC 逐字歌词解析（`src/core/lyrics/qrc-parser.ts` + `qrc-decrypt.ts`），对齐翻译与罗马音。
- **L3（保底降级）**：标准 LRC 逐行歌词（`src/core/lyrics/lrc-parser.ts`）。

---

## 4. 分阶段实施路线图与当前进度

- [x] **Phase 0：环境准备与工程脚手架**
  - 初始化 `electron-vite` + React 18 + TypeScript + Tailwind CSS + AMLL (`0.7.2`) + PixiJS v7。
  - 验证单元测试（Vitest）、类型检查（`tsc`）与生产构建（`electron-vite build`）。
- [x] **Phase 1：MVP 核心闭环（核心播放 + 1:1 全屏歌词页）**
  - 完成 `QQMusicAdapter`（搜索、封面、播放直链、Cookie 导入持久化）。
  - 完成 `LyricPipeline`（本地缓存 + AMLL TTML DB + QRC 解析 + LRC 降级）及单元测试。
  - 完成 1:1 Apple Music 全屏歌词页（AMLL `BackgroundRender` 流体背景 + `LyricPlayer` 弹簧物理逐字动效、翻译/罗马音切换、60/30fps/静态性能切换、点击歌词跳转、内置 AMLL 演示模式）。
- [x] **Phase 2：QQ 音乐账号与完整曲库管理**
  - 已实现 QQ / 微信一键扫码登录窗口（自动点击登录、自动捕获 `y.qq.com` 授权 Cookie 并关闭窗口，同时保留手动粘贴 Cookie 兜底）。
  - 已实现个人资料（头像/昵称）、「我喜欢」红心曲库、自建歌单同步，以及免登录「发现与巅峰榜 / 精选推荐歌单 / 歌单详情页」。
  - 已补全 QQ 音乐原生加密 QRC（自定义 S-box 3DES-ECB + zlib）完整逐字歌词、翻译、QRC-XML 罗马音解密与对齐，覆盖 `amll-ttml-db` 未收录曲目。
  - 已完善播放队列抽屉、播放模式（列表循环 / 单曲循环 / 随机播放）、音质切换（标准 / HQ / SQ 无损 / 臻品）、最近播放记录及窗口最小化自动暂停流光渲染。
- [x] **Phase 3：兜底音源插件 & Windows 原生体验打磨**
  - 已实现隔离 Node `vm` 沙箱音源引擎（同时兼容 **洛雪 LX Music `lx.*` 自定义音源脚本** 与 **Qpple 原生脚本**），支持设置页本地 `.js` 文件导入、URL 导入、粘贴代码导入、启停与移除。
  - 已接入 Windows SMTC（`navigator.mediaSession`，支持键盘媒体键、蓝牙耳机、系统音量浮窗控制）、Windows 任务栏缩略图播放按钮与全局快捷键（`Ctrl+Alt+Space`、`Ctrl+Alt+←/→`、`Ctrl+Alt+L`）。
  - 已完成透明置顶**逐字卡拉 OK 桌面悬浮歌词窗口**（支持鼠标穿透锁定与字号调节）以及**迷你悬浮窗（Mini Player）模式**。
- [ ] **Phase 4（远期）：多端扩展**
  - 打包 macOS / Linux 桌面端；复用 `src/core` + `src/renderer` 评估 Android 端移植。
