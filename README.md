# Qore Music Desktop (`v1.1.0`)

采用 **Electron + React 19 + TypeScript** 从零 1:1 重构的桌面端音乐播放器（支持 **Windows** 与 **macOS**）。

## 核心特性

- **Glasmio 0.1.6 真实光学液态玻璃**：纯 TypeScript 移植连续圆角超椭圆 SDF 场、四分之一圆倒角折射（`1 - sqrt(u*(2-u))`）、2× HiDPI 线性 RGB 光谱色散与 45° 菲涅尔高光；底部 4 Tab 液态玻璃胶囊 + 独立搜索键，支持按住左右拖拽抬起 `0px` 模糊凸透镜水滴实时折射/色散下层图标。
- **`.meisource` 音源脚本运行时**：隔离 VM 沙箱原生加载并执行 `.meisource` 音源包，默认内置 `qq-music.meisource`，同时支持网易云音乐（含 QQ / 微信桌面网页登录自动提取 `MUSIC_U`）与多目录本地无损曲库扫描（MP3 / FLAC / M4A / WAV / OGG / AAC / OPUS）。
- **1:1 平板全屏播放器（`AppleMusicTabletLayout`）与 `v1.1.0` 逐字歌词引擎**：WebGL2 动态流体网格背景（支持 30fps / 60fps / 无限制 / 静态帧率控制）、居中 ↔ 双栏平滑切换、AMLL TTML / QRC / YRC / LRC 解析、首字 `250ms` 提前抬升、并行行最早未结束行锚定、独立和声与内嵌毛玻璃待播队列。
- **高品音频与桌面增强**：单调递增 VSync 插值时钟、10 段 Web Audio 实时均衡器（31Hz–16kHz）与 8 套预设、Crossfade 淡入淡出、桌面悬浮歌词（支持鼠标穿透锁定）、全局多媒体快捷键与系统托盘。

## 开发与打包

```bash
npm install
npm start          # 本地编译并启动 Electron
npm run typecheck  # TypeScript 类型检查
npm test           # 核心层单元测试
npm run dist:win   # 打包 Windows NSIS 安装包
npm run dist:mac   # 打包 macOS (arm64 / x64) DMG & ZIP
```
