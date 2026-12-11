# Qore Music

QQ 音乐原生曲库 × 1:1 Apple Music 逐字歌词动效桌面播放器（Windows 优先，跨端解耦架构）。

详细架构设计与分阶段路线图请查看：[docs/PLAN.md](./docs/PLAN.md)。

## 核心特性

- **QQ 音乐原生态曲库与一键扫码登录**：支持手机 QQ / 微信扫码自动同步「我喜欢」、自建歌单、巅峰榜、精选推荐歌单及会员音质权益（智能校验 CDN 流魔数并自动降级兜底）。
- **1:1 Apple Music 沉浸式全屏歌词（AMLL 引擎）**：支持弹簧物理滚动、逐字辉光上浮、对唱对齐、背景和声、景深模糊、60/30fps WebGL 动态流光背景，以及 **AMLL TTML DB → QQ 音乐原生 QRC 3DES 解密逐字 → LRC** 三级歌词自动融合管线。
- **可插拔自定义兜底音源沙箱**：无版权 / 30s 试听曲目自动按序请求用户导入的扩展音源；隔离沙箱同时兼容 **洛雪音乐（LX Music `lx.*`）自定义音源 `.js` 脚本** 与 Qpple 原生脚本。
- **Windows 原生桌面体验**：
  - **悬浮逐字桌面歌词**：透明置顶、逐字卡拉 OK 渐变高亮、支持鼠标点击穿透锁定与字号缩放。
  - **迷你悬浮窗（Mini Player）**：标题栏右上角一键切换紧凑置顶迷你窗。
  - **SMTC 与任务栏控制**：接入 Windows 系统媒体中心（键盘多媒体键、蓝牙耳机、音量浮窗）及任务栏缩略图切歌按钮。
  - **全局快捷键**：`Ctrl+Alt+Space`（播放/暂停）、`Ctrl+Alt+←/→`（上一首/下一首）、`Ctrl+Alt+L`（开关桌面悬浮歌词）。

## 目录结构

```text
Qpple Music/
├── docs/PLAN.md                 # 完整项目规划、架构图与 Phase 0-4 进度
├── start-dev.bat                # Windows 一键启动开发环境
├── src/
│   ├── core/                    # 跨端纯 TypeScript 核心层（零 Electron 依赖）
│   │   ├── adapters/            # HttpClient / StorageAdapter 平台抽象接口
│   │   ├── qqmusic/             # QQ 音乐协议、扫码/Cookie 凭证与流魔数校验
│   │   ├── lyrics/              # AMLL TTML DB + QRC 3DES 解密 + LRC 三级歌词管线
│   │   └── fallback/            # 可插拔外部兜底音源调度器
│   ├── main/                    # Electron 主进程（登录窗、桌面歌词窗、音源沙箱、Windows 原生控制）
│   ├── preload/                 # window.qppleAPI 类型安全桥接
│   ├── shared/types/            # 共享 TypeScript 类型定义
│   └── renderer/                # React + Tailwind + AMLL 全屏歌词 / 桌面歌词 / 迷你窗 / 设置页
└── tests/                       # Vitest 单元测试（歌词解析解密 + 双协议音源沙箱）
```

## 本地开发与构建命令

> 本机 Node.js v24.21.0 安装路径为 `D:\Node.js`。

### 一键启动开发模式
双击项目根目录下的 `start-dev.bat`，或在 PowerShell 中运行：
```powershell
cd "C:\Users\ABCD2\Documents\Qpple Music"
$env:PATH = "D:\Node.js;$env:PATH"
npm run dev
```

### 测试与构建打包
```powershell
$env:PATH = "D:\Node.js;$env:PATH"
npm run test        # 运行 Vitest 单元测试
npm run typecheck   # Node + Web 双配置 TypeScript 严格检查
npm run build       # 构建 Electron 生产产物 (out/)
npm run dist:win    # 打包 Windows 安装程序 + 单文件绿色版 + 免安装目录 (release/)
```
