# Contributing

感谢你愿意改进本项目。

## 维护者与 AI 声明

- 维护者：**wyc3161**
- 本项目在 AI 编程工具协助下开发，详见 [NOTICE.md](NOTICE.md)。
- 提交 PR 即表示你同意以 [MIT License](LICENSE) 授权你的贡献。

## 开发

1. 阅读 [docs/BUILD.md](docs/BUILD.md)，准备 JDK 17 与 Android SDK。
2. 构建：

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-module.ps1
   ```

3. WebUI 可以单独预览：

   ```powershell
   node .\scripts\dev\serve.js .\webroot 8765
   ```

## 代码约定

- WebUI 保持零前端依赖，直接可加载；不要引入构建链。
- 所有 Android 原生能力通过 `bridge.js` 收敛，root 管理器与伴侣共用同一套前端。
- 新增工具时同时更新 `webroot/js/tools.js` 的 `definitions`、权限检查和 `summary`。
- 不要提交 `build/`、`dist/`、`sdk/`、keystore、APK 或测试截图。
- 不要硬编码个人机器路径；脚本使用 `$PSScriptRoot` 推导仓库根目录。
- 修改涉及 root 命令、权限、文件路径时，请在 PR 中说明风险。

## 安全

- 不要在 Issue/PR 中粘贴真实 API Key、设备序列号、聊天记录或截图中的隐私信息。
- 完全权限模式会以 root 执行模型生成的命令；涉及权限默认值的改动需要特别说明。

## 提交

- 一个 PR 聚焦一件事。
- 描述改动、验证方式，以及是否影响已安装用户的升级/签名。
