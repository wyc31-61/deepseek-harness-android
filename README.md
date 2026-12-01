# DeepSeek Harness for Android

把 DeepSeek 的对话、文件、Shell 和手机屏幕操控放进 Android root 模块。

模块包含一个在 root 管理器里打开的 WebUI，以及一个轻量伴侣 APK（系统悬浮窗 + 独立界面）。对话由 DeepSeek Chat Completions + Function Calling 驱动，工具通过 root 桥接在手机上执行，不需要 Node、Termux 或 100MB+ 的桌面运行时。

> **AI 协助声明**：本项目由 **wyc3161** 维护。代码、文档、测试和打包脚本有相当一部分是在 AI 编程工具（DeepSeek Harness / DeepSeek 模型）协助下完成的；维护者负责需求、审查、安全取舍与验证。详见 [NOTICE.md](NOTICE.md)。
>
> **安全提醒**：完全权限模式下，模型可以以 root 执行任意命令。请只在个人、可恢复数据的设备上使用。

---

## 截图

<p align="center">
  <img src="docs/screenshots/home.png" width="250" alt="首页">
  <img src="docs/screenshots/harness.png" width="250" alt="Harness">
</p>
<p align="center">
  <img src="docs/screenshots/settings.png" width="250" alt="设置">
  <img src="docs/screenshots/conversation.png" width="250" alt="工具调用与继续">
</p>
<p align="center">
  <img src="docs/screenshots/light.png" width="250" alt="浅色主题">
</p>

---

## 功能

- **首页**：进入 Harness、命令行入口、运行环境与工作区状态。
- **Harness**：流式对话、推理内容折叠、工具调用卡片、停止/继续、多对话历史、对话内切换模型与思考等级、文本文件附件、本地保存。
- **命令行**：以 root 身份执行 Shell，保留历史，常用命令一键填入；交互式 `su`/全屏程序会被拦截。
- **手机操控**：读取 UI 层级、点按、滑动、输入、按键、打开 App/URL、截图、返回 Harness。
- **悬浮窗**：命令执行时在屏幕顶部显示当前对话/命令；整轮只显示一个，结束后自动收起。
- **自动返回**：操控完手机后自动把 Harness 拉回前台（需要安装伴侣 APK）。
- **设置**：
  - 深色 / 浅色主题切换
  - DeepSeek API Key 登录与校验（模型列表 + 余额，可刷新）
  - 模型、思考等级、API 地址
  - 权限：完全权限（默认）/ 仅工作区 / 只读 / 每次询问
  - 首页、设置、Harness 三张背景图（自动压缩，root 私有目录保存）
  - 工作区路径、初始化工作区
  - 悬浮窗与自动返回开关、伴侣安装、悬浮窗授权
- **工作区**：第一次进入 Harness 自动创建内部存储 `dsh` 文件夹（`/sdcard/dsh`）。
- **模块卸载**：删除配置与伴侣，但保留 `/sdcard/dsh` 里的用户文件。

### 1.2.1 修复

- 模型列表更新为当前官方模型：`deepseek-flash`、`deepseek-v4-pro`。
- 默认模型改为 `deepseek-flash`；旧配置里的 `deepseek-chat` / `deepseek-reasoner` 会自动迁移到 `deepseek-flash`。
- 修正思考参数判断：`deepseek-flash` / `deepseek-v4-pro` 的思考等级现在会正确发送。

### 1.2.0 新增

- **浅色主题**：设置 → 外观，可在深色 / 浅色之间切换；所有页面、聊天气泡、工具卡片、终端和会话抽屉均已适配。
- **任务保活**：Harness 执行任务期间启动前台服务并保持屏幕常亮，避免切到后台后屏幕熄灭、UI 自动化黑屏；任务结束后自动释放。
- **黑屏恢复**：伴侣从后台回到前台时会主动重绘 WebView，减少黑屏/白屏。
- **伴侣独立使用说明**：README 新增与 root 管理器 WebUI 的区别对照。

### 1.1.0 修复

- 修复带工具调用时丢失 `reasoning_content` 导致的 HTTP 400；出错后可直接回复「继续」。
- 新增思考等级和对话内模型切换。
- 设置页显示并刷新账户余额。
- 输入栏支持文本文件附件（最多 5 个、单个 1MB）。
- 多对话：可切换/删除，旧对话不会被清空。
- 悬浮窗整轮只显示一个，工具之间只更新内容。
- API Key 支持原生剪贴板「粘贴」按钮。
- 命令行拒绝交互式 `su`/`sh`/`bash` 和全屏程序。
- 从 Harness 进入设置，返回会回到 Harness。
- 网络请求自动重试，错误提示更明确。

---

## 兼容性

| 环境 | root 管理器内 WebUI | 伴侣界面 | 系统悬浮窗 | 说明 |
|---|---|---|---|---|
| KernelSU | ✅ | ✅ | ✅ | 通过 `window.ksu` 桥接 |
| KernelSU Next | ✅ | ✅ | ✅ | 兼容同步/异步 `exec` 返回 |
| SukiSU / 其他 KSU 分支 | ✅（同 KSU API） | ✅ | ✅ | 以实际分支的 WebUI API 为准 |
| APatch | ✅ | ✅ | ✅ | `window.APatch` / `window.apatch` |
| Magisk | ⚠️ 取决于管理器 | ✅ | ✅ | 官方 Magisk 没有 WebUI；可用模块 Action 打开伴侣 |
| 临时 root（提供 `su`） | 需管理器支持 WebUI | ✅ | ✅ | 伴侣通过 `su -c` 执行；临时 root 失效后命令会失败 |
| 免解 BL / 伪回锁环境 | 取决于 root 方案 | ✅ | ✅ | 本模块不提供解锁、root 或隐藏本身 |

### 关于“免解 root / 临时 root / 伪回锁”

这些能力来自你使用的 root 方案（漏洞提权、KernelSU/Magisk 的隐藏与回锁工具等），**不是本模块实现的**。本模块只做三件事：提供 WebUI、通过 `su` 执行命令、提供伴侣 APK。

- root 还在时，模块就能用；临时 root 掉线后，Harness 的 shell/文件/UI 工具会失败，但页面仍可打开。
- “伪回锁”可能影响模块目录挂载、WebUI 读取和伴侣调用；如果 WebUI 打不开，请先用模块 Action 打开伴侣。
- 不要在有银行/支付/企业 MDM 的设备上使用完全权限模式。

最低系统：Android 6.0（API 23）；目标 API 34。推荐 Android 10+。界面依赖较新的系统 WebView（建议 Chrome/WebView 100+）；白屏时先更新“Android System WebView”。

---

## 安装

### 1. 下载

从 GitHub Releases 下载：

- `dsh-module-v1.2.1.zip`：模块包（已包含伴侣 APK）
- `dsh-companion.apk`：伴侣 APK（可选，单独安装）

### 2. 刷入模块

在 KernelSU / KernelSU Next / SukiSU / APatch / Magisk 管理器中：

1. 模块 → 从本地安装 → 选择 `dsh-module-v1.2.1.zip`。
2. 安装脚本会释放 WebUI、创建 `/data/adb/dsh` 与 `/sdcard/dsh`，并尝试自动安装伴侣。
3. 重启（WebUI 通常不重启也能用；悬浮窗/伴侣建议重启一次）。

### 3. 打开

- **KernelSU / KSU 分支 / APatch**：模块页 → 打开 WebUI。
- **Magisk**：模块页 → Action 按钮 → 打开伴侣；或手动打开「DSH 伴侣」。
- **没有 WebUI 的管理器**：直接打开伴侣 APK。

### 伴侣 APK 与 root 管理器 WebUI 的区别

两者加载的是同一套 `webroot/` 界面和同一套 Harness 逻辑，配置、会话、工作区也共用：

- 配置：`/data/adb/dsh/config.json`
- 背景：`/data/adb/dsh/backgrounds/`
- 工作区：`/sdcard/dsh`

区别只在“运行宿主”和系统能力：

| 能力 | 伴侣 APK | root 管理器 WebUI |
|---|---|---|
| 安装方式 | 独立安装 APK，可不刷模块 | 必须刷入模块，在管理器模块页打开 |
| 入口 | 桌面图标 / 通知 / Magisk Action | KernelSU、SukiSU、APatch 等模块 WebUI |
| root 执行 | 伴侣内 `su -c` | 管理器的 `ksu.exec` / `APatch` 桥 |
| 系统悬浮窗 | ✅ 可在其他 App 上方显示 | ⚠️ 需安装伴侣，通过 root 命令启动 |
| 后台保活/屏幕常亮 | ✅ 任务期间启动前台服务并保持屏幕 | ⚠️ 需安装伴侣，通过 root 命令启动 |
| 文件选择 | ✅ 系统文件选择器，支持多选 | ⚠️ 取决于管理器 WebView |
| 原生剪贴板 | ✅ 支持一键粘贴 API Key | ⚠️ 取决于管理器 WebView |
| 自动回到 Harness | ✅ 回到伴侣页面 | ⚠️ 伴侣已安装时可通过 root 拉起 |
| 独立使用 | ✅ 只装 APK 即可 | ❌ 必须依赖模块和 root 管理器 |

**伴侣可以单独使用**：设备已 root 时，直接安装 `dsh-companion.apk`，打开后授予 root，填写 API Key 即可对话、执行 Shell、读写文件、操控手机界面。第一次保存配置时会自动创建 `/data/adb/dsh`，第一次进入 Harness 时会自动创建 `/sdcard/dsh`，不需要先刷模块。

**模块 WebUI 借用伴侣能力**：模块页面本身不能直接创建系统悬浮窗或持有屏幕唤醒锁；安装伴侣后，WebUI 会通过 root 命令启动伴侣的 `OverlayService` / `KeepAliveService`，所以表格里标为“需安装伴侣”。

**什么时候需要模块**：

- 想在 KernelSU / SukiSU / APatch 的模块页里直接打开 WebUI；
- 想用模块方式统一安装、卸载、更新 WebUI；
- 想用 Magisk 的 Action 按钮打开伴侣。

**什么时候只装伴侣就够了**：

- 只需要一个独立的 root Harness App；
- 需要系统悬浮窗、后台保活、文件上传、原生剪贴板和自动返回；
- 不需要 root 管理器里的模块页面。

> 只装伴侣时，卸载模块不会影响它；但卸载伴侣会删除 App 本身。卸载模块会删除 `/data/adb/dsh`（含 API Key 和背景），保留 `/sdcard/dsh`。

### 4. 首次配置

1. 设置 → 填 DeepSeek API Key → 保存并验证。
2. 设置 → 安装/打开悬浮窗伴侣。
3. 设置 → 授权悬浮窗 → 允许「DSH 伴侣」显示在其他应用上层。
4. 回首页 → 进入 Harness。第一次进入会自动建立 `/sdcard/dsh`。

> DeepSeek 官方以 API Key 鉴权。本项目不做账号密码/OAuth 登录，也不会要求你提供 DeepSeek 账号密码。

---

## 使用

### Harness

在输入框描述任务，例如：

- `看看手机配置，然后告诉我 Android 版本`
- `在 /sdcard/dsh 下建一个 notes 文件夹，写一个 todo.md`
- `打开设置，找到“关于手机”，截图给我`
- `打开微信，点搜索框，输入“文件传输助手”`
- `跑一下 dumpsys battery，看看温度`

执行时：

- Harness 页面顶部出现命令条；
- 安装伴侣并授权后，系统屏幕顶部出现悬浮窗（标题 + 最近对话 + 当前命令）；
- 需要操控别的 App 时，Harness 会切到后台，悬浮窗继续显示；
- 任务结束（或模型不再调用工具）后，自动收起悬浮窗并回到 Harness。

**中文输入限制**：`ui_type` 使用 Android `input text`，对中文/emoji 支持不稳定。需要输入中文时，可以让模型先复制到剪贴板再粘贴，或改用 ADB/输入法方案。

### 命令行

- 所有命令以 root 执行，当前目录默认是工作区。
- 支持历史记录（↑/↓）和快捷命令。
- 命令行**不受** Harness 权限模式限制；这是有意的“高级用户”入口。

### 权限模式

| 模式 | Shell | 文件 | 手机 UI | 说明 |
|---|---|---|---|---|
| 完全权限（默认） | 任意 | 任意 | 任意 | 最方便，风险最高 |
| 仅工作区 | 仅工作区内 | 仅 `/sdcard/dsh` | 允许 | 适合日常文件整理 |
| 只读 | 禁止 | 只读 | 只读/截图 | 适合查看 |
| 每次询问 | 弹窗确认 | 弹窗确认 | 弹窗确认 | 最安全，但会频繁打断 |

> 权限是**客户端约束**，不是 Android 沙箱。模型一旦被提示注入诱导，完全权限模式下仍可能执行危险命令。不要把不可信网页/聊天内容直接粘给 Harness 执行。

---

## 架构

```text
root 管理器 WebUI ──┐
                    ├── webroot/ (HTML/CSS/JS)
DSH 伴侣 APK ───────┘        │
                             ├── bridge.js  → ksu.exec / APatch / DSHNative
                             ├── api.js     → api.deepseek.com (SSE)
                             ├── agent.js   → function-calling 工具循环
                             ├── tools.js   → shell / 文件 / uiautomator / input / screencap
                             ├── ui.js      → 页面、对话、命令条、系统悬浮窗
                             └── config.js  → /data/adb/dsh/config.json
```

- **WebUI**：`webroot/`，不依赖前端构建工具，直接加载。
- **伴侣 APK**：`android/` 源码构建，提供 `WebView` + `DSHNative` 桥 + `OverlayService` + `KeepAliveService`。
- **系统悬浮窗**：`TYPE_APPLICATION_OVERLAY`，只能由 APK 创建；root 管理器 WebView 本身不能画系统悬浮窗。
- **root 执行**：伴侣用 `su -c`；KSU/APatch 用管理器的 `exec` 回调。
- **配置**：`/data/adb/dsh/config.json`（目录 0700、文件 0600），背景图在 `/data/adb/dsh/backgrounds/`。
- **工作区**：`/sdcard/dsh`，卸载模块不删除。

### 工具清单

| 工具 | 作用 |
|---|---|
| `shell` | 以 root 执行 shell，返回 stdout/stderr/退出码 |
| `read_file` / `write_file` / `list_dir` | 读写/列目录（base64 传输，二进制安全） |
| `phone_info` | 型号、Android 版本、SDK、ABI、root uid |
| `ui_dump` | `uiautomator dump`，返回可点击节点 |
| `ui_tap` / `ui_swipe` / `ui_type` / `ui_key` | 点按、滑动、输入、返回/Home/最近任务 |
| `open_app` / `open_url` | 打开 App / 浏览器链接 |
| `screenshot` | `screencap` 截图并显示在对话里 |
| `return_to_harness` | 主动回到 Harness |

---

## 目录结构

```text
android/                伴侣 APK 源码（Java + Manifest + res）
module/                 模块模板（module.prop、安装/卸载脚本、update-binary）
webroot/                WebUI（index.html / css / js）
scripts/
  build-apk.ps1         构建并签名伴侣 APK
  build-module.ps1      打包模块 zip
  dev/                  本地预览、mock API、CDP 检查脚本
docs/
  BUILD.md              构建环境与命令
  screenshots/          README 截图
LICENSE                 MIT
NOTICE.md               AI 协助声明
```

`build/`、`dist/`、`sdk/`、keystore 与 APK 产物均已被 `.gitignore` 忽略，不会进入仓库。

---

## 构建

需要 Windows + JDK 17 + Android SDK Build-Tools 34 + Platform 34。仓库不附带 SDK，准备方式见 [docs/BUILD.md](docs/BUILD.md)。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-module.ps1
```

产物：

- `dist/dsh-companion.apk`（签名，包名 `com.deepseek.dsh`）
- `dist/dsh-module-v1.2.1.zip`（刷入用）

首次构建会在 `build/dsh.keystore` 生成本地签名密钥（不要提交）。更新已安装的伴侣时必须使用同一签名，否则先卸载旧版。

维护者发布的 1.2.1 构建使用以下证书指纹（SHA-256）：

```text
1f49f39adbdac763f65c722ae4e1ec1eebf3f6d4f8abeb404d48160f60d1f514
```

自己构建会生成不同指纹，这是正常的。

---

## 安全说明

- 完全权限模式 = **模型可以以 root 执行任意命令**。请只在个人设备、可恢复数据的设备上使用。
- API Key 只保存在 root 私有目录，但任何拿到 root 的应用都能读；不要共用设备。
- 对话内容会发送给 DeepSeek API；截图、UI 层级、文件内容都可能进入上下文。敏感信息请先脱敏。
- 模块不做遥测、不内置第三方统计、不上传配置。
- 悬浮窗是 `NOT_TOUCHABLE` 的，15 分钟无更新会自动消失；需要立刻收起可执行 `return_to_harness` 或结束任务。
- 任务执行期间会持有屏幕唤醒锁（最多 30 分钟），耗电会明显增加；任务结束后自动释放。
- 卸载模块会删除 `/data/adb/dsh`（含 API Key 和背景），保留 `/sdcard/dsh`。
- 本项目使用 MIT License，按“现状”提供，不附带任何担保。

---

## 已知限制

- **没有在真机上做完整回归**：当前验证覆盖无头 Chrome 的页面/交互和 APK 构建；不同厂商的 `su`、`uiautomator`、后台限制可能有差异。
- **官方 Magisk 没有 WebUI**：请用 Action 按钮或伴侣；Kitsune Mask 等分支若有 WebUI，可能可用但未逐一验证。
- **自动返回**：回到的是伴侣 APK，不是 root 管理器页面；KSU WebUI 无法把管理器自身拉到前台。要让“手机操控后回到 Harness”完整生效，请安装伴侣。
- **中文输入**：`input text` 对中文支持有限，见上文。
- **长命令**：伴侣的原生桥是同步调用，超长命令执行期间 WebView 可能短暂无响应；悬浮窗仍在。
- **桌面 DSH 的完整工具生态**（skills、subagent、workflow、Office 等）没有搬进来；本模块聚焦手机上的对话、Shell、文件和 UI 自动化。

---

## 故障排查

| 现象 | 处理 |
|---|---|
| WebUI 显示“未连接（预览模式）” | 确认从 root 管理器 WebUI 打开，或安装伴侣；检查管理器是否注入了 `ksu`/`APatch` |
| 伴侣安装失败 | 设置 → 安装/打开悬浮窗伴侣；或 root 终端 `cp /data/adb/modules/dsh/companion/dsh-companion.apk /data/local/tmp/ && pm install -r /data/local/tmp/dsh-companion.apk` |
| 没有系统悬浮窗 | 设置 → 授权悬浮窗；检查系统“显示在其他应用上层”；MIUI/ColorOS 还需允许后台弹出界面 |
| 命令执行了但没自动回来 | 确认已安装伴侣、开启“完成后返回 Harness”；国产 ROM 需允许自启动/后台 |
| `uiautomator dump` 失败 | 部分 ROM 限制 shell 访问；可改用 `screenshot` + 模型判断，或授予更多权限 |
| 中文输入失败 | 用英文/数字，或先写剪贴板再粘贴 |
| 更新后伴侣签名冲突 | 用同一 keystore 重新签名，或先卸载旧伴侣再装 |

---

## 作者与许可

- 维护者：**wyc3161**
- AI 协助：DeepSeek Harness / DeepSeek 模型（见 [NOTICE.md](NOTICE.md)）
- 许可证：[MIT](LICENSE)
- 更新记录：[CHANGELOG.md](CHANGELOG.md)
- 参与贡献：[CONTRIBUTING.md](CONTRIBUTING.md)

这是一个面向已 root Android 设备的实验性项目。请自行承担使用风险，并遵守当地法律法规与 DeepSeek 的服务条款。
