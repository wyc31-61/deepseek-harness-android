# 构建指南

本项目不使用 Gradle。伴侣 APK 通过 Android SDK 的 `aapt2 / javac / d8 / zipalign / apksigner` 直接构建，模块 zip 由 PowerShell 打包。

## 1. 环境

- Windows 10/11
- JDK 17（需要 `javac.exe`、`jar.exe`、`keytool.exe`）
- Android SDK Build-Tools 34
- Android SDK Platform 34（`android.jar`）
- PowerShell 5.1+ 或 PowerShell 7

仓库**不包含** `sdk/`。在本地准备如下目录：

```text
sdk/
├─ bt/
│  └─ android-14/          # Build-Tools 34 解压后的内容
│     ├─ aapt2.exe
│     ├─ d8.bat
│     ├─ zipalign.exe
│     ├─ apksigner.bat
│     └─ core-lambda-stubs.jar
└─ plat/
   └─ android-34/
      └─ android.jar
```

下载地址（Google 官方仓库）：

- Build-Tools：<https://dl.google.com/android/repository/build-tools_r34-windows.zip>
- Platform 34：<https://dl.google.com/android/repository/platform-34-ext7_r03.zip>

解压后把 Build-Tools 的 `android-14/` 目录放到 `sdk/bt/android-14/`，把 platform 的 `android.jar` 放到 `sdk/plat/android-34/`。

## 2. 构建

在仓库根目录执行：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-apk.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-module.ps1
```

产物在 `dist/`：

```text
dist/dsh-companion.apk
dist/dsh-module-v1.2.0.zip
```

`build-module.ps1` 会自动先调用 `build-apk.ps1`。

## 3. 版本号

默认版本号在 `module/module.prop` 与两个构建脚本中保持一致。发布新版本时同时修改：

- `module/module.prop` 的 `version` / `versionCode`
- `scripts/build-apk.ps1` 的默认 `VersionName` / `VersionCode`
- `scripts/build-module.ps1` 的默认 `VersionName` / `VersionCode`
- `README.md` 的下载文件名与更新记录

也可以直接传参：

```powershell
.\scripts\build-module.ps1 -VersionName 1.2.0 -VersionCode 3
```

## 4. 签名

首次构建会自动生成 `build/dsh.keystore`：

- alias：`dsh`
- 默认口令：`dshandroid`（仅用于本地开发，请自行修改）
- 证书主题：`CN=DSH Companion, O=wyc3161, C=CN`

**不要提交 keystore。** `.gitignore` 已忽略 `*.keystore`、`*.jks`、`build/`。

自定义签名：

```powershell
.\scripts\build-apk.ps1 `
  -Keystore C:\keys\dsh-release.jks `
  -KeyAlias dsh `
  -StorePass "your-store-pass" `
  -KeyPass "your-key-pass"
```

更新已安装的伴侣 APK 时必须使用同一个签名，否则需要先卸载旧版。

## 5. 本地预览（可选）

```powershell
# 终端 1：静态服务器
node .\scripts\dev\serve.js .\webroot 8765

# 终端 2：DeepSeek 兼容 mock（可选，用于验证工具循环）
node .\scripts\dev\mock-api.js
```

打开 `http://127.0.0.1:8765/`。mock API 在 `http://127.0.0.1:8766`，把设置里的 API 地址改成它即可。

`scripts/dev/cdp-check.js` 和 `cdp-shot.js` 需要 Chrome 以 `--remote-debugging-port=9223` 启动，属于开发辅助脚本，不参与发布。

## 6. 校验

```powershell
# JS 语法
Get-ChildItem .\webroot\js\*.js | ForEach-Object { node --check $_.FullName }

# shell 语法
Get-ChildItem .\module\*.sh | ForEach-Object { bash -n $_.FullName }

# APK
sdk\bt\android-14\aapt2.exe dump badging dist\dsh-companion.apk
sdk\bt\android-14\apksigner.bat verify --print-certs dist\dsh-companion.apk
```
