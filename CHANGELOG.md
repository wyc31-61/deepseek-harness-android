# Changelog

## 1.2.1 — 2026-12-01

- 模型列表更新为 `deepseek-flash` / `deepseek-v4-pro`，移除已下线的 `deepseek-chat` / `deepseek-reasoner`。
- 默认模型改为 `deepseek-flash`；旧配置自动迁移。
- 思考等级对 `deepseek-flash` / `deepseek-v4-pro` 生效。
- 版本号更新为 1.2.1 / versionCode 4。

## 1.2.0 — 2026-12-01

新增与修复：

- 新增浅色主题，设置页可在「外观」中切换深色 / 浅色；配色、输入框、聊天气泡、工具卡片、终端、会话抽屉均适配。
- 新增 `KeepAliveService`：Harness 执行任务期间启动前台服务并持有屏幕唤醒锁，避免切到后台后屏幕熄灭、UI 自动化命令黑屏失败。
- 伴侣 APK 在任务结束、应用退到后台再回来时会主动恢复 WebView 绘制，减少黑屏/白屏。
- 亮色/暗色同步 Android 状态栏、导航栏与 WebView 背景色。
- README 新增「伴侣 APK 与 root 管理器 WebUI 的区别」，说明伴侣可独立安装使用。
- 版本号更新为 1.2.0 / versionCode 3。

## 1.1.0 — 2026-11-30

修复用户反馈的 10 个问题：

1. 工具调用后丢失 `reasoning_content` 导致 HTTP 400；支持出错后回复「继续」。
2. 新增思考等级（自动/关闭/低/高/最高）与对话内模型切换。
3. 设置页显示余额并支持刷新。
4. 输入栏支持文本文件附件（最多 5 个、单个 1MB）。
5. 多对话：会话抽屉可切换/删除，旧对话保留。
6. 悬浮窗整轮只显示一个，工具之间只更新内容，避免闪烁。
7. API Key 支持原生剪贴板「粘贴」按钮。
8. 命令行拦截交互式 `su`/`sh`/`bash` 与全屏程序，避免卡死。
9. 从 Harness 进入设置后，返回回到 Harness；Android 返回键一致。
10. 网络请求自动重试，错误提示更明确。

其他：

- 新增原生剪贴板桥 `readClipboard()`。
- 会话恢复时工具卡片显示真实工具名与参数摘要。
- 修复空文件读取、工作区权限、背景图可见性、markdown 链接转义等问题。
- 模块和伴侣版本号更新为 1.1.0 / versionCode 2。

## 1.0.0 — 2026-11-29

首个版本：

- KernelSU / KernelSU Next / SukiSU / APatch / Magisk 模块与 WebUI。
- DeepSeek 对话、工具调用、文件读写、root Shell、手机 UI 自动化。
- 伴侣 APK 与系统悬浮窗。
- `/sdcard/dsh` 工作区、API Key、权限模式、三张背景图。
- 命令行、会话保存、自动返回 Harness。
