# Qore Music Android 全机型适配架构说明

## 1. 设计目标与架构概览

Android 端采用 **Capacitor 9 + 原生 Android 插件 + 响应式 React/AMLL UI** 混合架构，在不破坏 Electron 桌面端的前提下，完整复用 `src/core`（QQ 音乐协议、QRC 3DES 解密、TTML/QRC/LRC 三级歌词管线）与 `src/renderer`（AMLL 1:1 逐字流光渲染引擎）。

```text
React + Tailwind + AMLL (src/renderer)
  ├── useViewportLayout      -> 实时响应式断点 (compact / medium / expanded / landscapeShort)
  ├── useAndroidBackHandler  -> 分层手势/物理返回键消费（不误杀后台音乐）
  └── window.qppleAPI        -> 桌面由 Electron preload 注入；安卓由 src/mobile/capacitor-bridge.ts 注入
        ├── CapacitorHttpClient      (绕过 CORS，注入 Referer / Cookie)
        ├── CapacitorStorageAdapter  (带 80 首歌词 LRU 淘汰保护)
        ├── browser-plugin-sandbox   (无 Node vm 运行 LX / Qore 兜底音源脚本)
        └── Native Capacitor Plugins (android/app/src/main/java/com/qoremusic/app/)
              ├── SystemInsetsPlugin      (WindowInsetsCompat 实时同步 & 状态栏亮暗)
              ├── QqLoginPlugin / Activity (内置安全区 WebView 捕获 QQ 登录态)
              └── MediaPlaybackPlugin / MusicForegroundService (MediaSession 后台保活与通知栏)
```

---

## 2. 彻底解决「与系统 UI 挤压」的双保险机制

针对此前原型 APK 的 5 类挤压问题，本方案做了全链路重构：

1. **统一 CSS 安全区变量**：`MainActivity` 通过 `ViewCompat.setOnApplyWindowInsetsListener` 读取 `WindowInsetsCompat.Type.systemBars() | displayCutout()` 与 `ime()`，换算为向上取整的 CSS dp 后通过 `SystemInsetsPlugin` 写入 `--native-inset-*` 与 `--safe-area-inset-*`（同时保留 `WebViewListener.onPageCommitVisible` 冷启动重注入，消除白屏竞态）。Web 端使用 `max(var(--native-inset-*), var(--safe-area-inset-*), env(safe-area-inset-*))` 统一求值。
2. **禁止给 `decorView` 叠加系统栏 Padding**：原生层仅对 `ime()`（软键盘）调整底边距；系统状态栏、挖孔、小白条与三键导航栏全部交由 Web 端安全区工具类精确避让，避免「原生 + Web 双重内边距」或「固定 `h-11` 与 `padding-top` 打架」。
3. **加法语义工具类**：[index.css](file:///Users/luxinyu/PythonProjects/qore-music/src/renderer/src/index.css) 使用 `.safe-pt-2`、`.safe-pb-2`、`.safe-px-3` 等 `calc(...)` 加法工具类，不再被 Tailwind 工具类覆盖或清零。
4. **结构级防撞顶与防遮挡**：`MobileTopBar` 与 `MobileBottomDock` 位于根 `h-[100dvh] flex-col` 弹性容器的顶部与底部，脱离滚动容器（彻底根除 `sticky top-0` 撞进状态栏的 Bug 与固定 `pb-[156px]` 魔数）。

---

## 3. 全机型自适应断点与布局形态

| 形态分类 | 触发条件 | 导航与主界面 | 全屏歌词页 (`FullscreenLyricsView`) |
| :--- | :--- | :--- | :--- |
| **Compact 竖屏** | `width < 600dp`（直板机 / 折叠屏外屏 / `<360dp` 小屏） | `MobileTopBar` + 双行触控歌单卡片 + `MobileBottomDock`（软键盘弹出自动折叠） | 顶栏安全区 + 支持「封面控制」与「AMLL 全屏逐字歌词」切换 + 触控拖拽进度条 |
| **Compact 横屏矮屏** | `height < 520dp && width > height` | 紧凑顶栏（`h-10`）+ 自适应内容区 | 自动切换左右紧凑分栏（左 38% 封面控制 + 右 62% AMLL 歌词），左右避让挖孔 |
| **Medium** | `600 <= width < 840dp`（折叠屏展开 / 小平板） | 无窗口按钮 `TitleBar` + 左侧 `NavigationRail` + 响应式 `PlayerBar` | 竖屏可切封面/歌词；横屏足够高时切双栏 |
| **Expanded** | `width >= 840dp`（大平板 / Electron 桌面） | 完整侧边栏 + 三列曲目表 + 桌面 `PlayerBar` | 1:1 Apple Music 42% / 58% 宽屏双栏舞台 |

---

## 4. 构建与获取 APK

### 本地构建命令

```bash
npm run test            # Vitest 单元测试（含沙箱与多机型断点测试）
npm run typecheck       # Node + Web 双 TS 严格类型检查
npm run build           # Electron 桌面端构建验证
npm run cap:sync        # 构建 dist-android 并同步至 android/ 工程
```

### 通过 GitHub Actions 自动产出 APK

仓库已配置 [.github/workflows/android-apk.yml](file:///Users/luxinyu/PythonProjects/qore-music/.github/workflows/android-apk.yml)：

1. 推送代码到 `main`（或在 GitHub Actions 页面手动点击 `Run workflow`）。
2. 流水线会自动安装 Node 24、Java 21 与 Android SDK，依次执行测试、类型检查、`npm run cap:sync` 与 `./gradlew assembleDebug`。
3. 构建完成后，在对应 Workflow Run 底部的 **Artifacts** 中下载 `Qore-Music-android-debug` 即可安装真机测试。
