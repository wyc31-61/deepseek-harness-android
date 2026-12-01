/* global window, document, DSH */
/*
 * Root bridge.
 * Supports:
 *   - KernelSU / KernelSU Next / SukiSU / APatch WebUI (JavascriptInterface)
 *   - DSH companion APK (DSHNative)
 *   - desktop browser preview (no root)
 */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = {
    mode: 'preview',
    manager: 'PREVIEW',
    moduleDir: '/data/adb/modules/dsh',
    root: false,
    native: null,
    _seq: 0
  };

  const MODULE_DIRS = [
    '/data/adb/modules/dsh',
    '/data/adb/modules_update/dsh',
    '/data/adb/modules/deepseek-harness',
    '/data/adb/modules_update/deepseek-harness'
  ];

  function jsonCall(fn, args) {
    try {
      const raw = fn.apply(null, args || []);
      if (typeof raw !== 'string') return raw;
      try { return JSON.parse(raw); } catch (e) { return raw; }
    } catch (e) {
      return { error: String(e && e.message || e) };
    }
  }

  B.init = async function () {
    const w = global;
    if (w.DSHNative && typeof w.DSHNative.execRoot === 'function') {
      B.native = w.DSHNative;
      B.mode = 'native';
      B.root = true;
      B.manager = 'DSH 伴侣';
      B.moduleDir = (function () {
        try { return w.DSHNative.getModuleDir() || B.moduleDir; } catch (e) { return B.moduleDir; }
      })();
    } else if (w.ksu && typeof w.ksu.exec === 'function') {
      B.mode = 'ksu';
      B.root = true;
      B.manager = 'KernelSU';
      let info = null;
      try { info = JSON.parse(w.ksu.moduleInfo ? w.ksu.moduleInfo() : '{}'); } catch (e) {}
      if (info && info.moduleDir) B.moduleDir = info.moduleDir;
      if (info && info.name) B.manager = 'KernelSU · ' + info.name;
      if (w.ksu.version) B.manager += ' ' + w.ksu.version;
    } else if (w.APatch && typeof w.APatch.exec === 'function') {
      B.mode = 'apatch'; B.root = true; B.manager = 'APatch';
    } else if (w.apatch && typeof w.apatch.exec === 'function') {
      B.mode = 'apatch'; B.root = true; B.manager = 'APatch';
    } else if (w.webui && typeof w.webui.exec === 'function') {
      B.mode = 'webui'; B.root = true; B.manager = 'ROOT WEBUI';
    } else if (w.magisk && typeof w.magisk.exec === 'function') {
      B.mode = 'magisk'; B.root = true; B.manager = 'Magisk';
    }

    if (B.root) {
      // Probe: if any bridge is present but there is no root, fall back to preview.
      try {
        const r = await B.exec('id -u', { timeout: 8000 });
        if (String(r.stdout).trim() !== '0') {
          B.root = false;
          B.mode = 'preview';
          B.manager = 'NO ROOT';
        }
      } catch (e) {
        B.root = false;
        B.mode = 'preview';
        B.manager = 'NO ROOT';
      }
    }

    if (B.root) {
      for (let i = 0; i < MODULE_DIRS.length; i++) {
        const r = await B.exec('test -f ' + U.shq(MODULE_DIRS[i] + '/module.prop') + ' && echo yes', { timeout: 6000 });
        if (String(r.stdout).trim() === 'yes') { B.moduleDir = MODULE_DIRS[i]; break; }
      }
    }
    return B;
  };

  function nativeExec(cmd, timeoutMs) {
    const secs = Math.max(5, Math.min(600, Math.round((timeoutMs || 60000) / 1000)));
    let raw;
    if (B.native && typeof B.native.execRootTimeout === 'function') {
      try { raw = B.native.execRootTimeout(String(cmd), secs); }
      catch (e) { raw = B.native.execRoot(String(cmd)); }
    } else {
      raw = B.native.execRoot(String(cmd));
    }
    const obj = typeof raw === 'string' ? U.parseJSON(raw, null) : raw;
    if (!obj || typeof obj !== 'object') throw new Error('原生桥返回异常');
    return {
      code: Number(obj.code == null ? (obj.errno == null ? 0 : obj.errno) : obj.code),
      stdout: String(obj.stdout == null ? '' : obj.stdout),
      stderr: String(obj.stderr == null ? '' : obj.stderr)
    };
  }

  function ksuExec(cmd, timeout) {
    return new Promise(function (resolve, reject) {
      const api = global.ksu || global.APatch || global.apatch || global.webui || global.magisk;
      const cbName = '__dsh_cb_' + (++B._seq) + '_' + Date.now().toString(36);
      let settled = false;
      const timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        try { delete global[cbName]; } catch (e) { global[cbName] = undefined; }
        reject(new Error('命令超时（' + Math.round((timeout || 60000) / 1000) + 's）'));
      }, timeout || 60000);

      function finish(v) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { delete global[cbName]; } catch (e) { global[cbName] = undefined; }
        resolve(v);
      }

      global[cbName] = function (code, stdout, stderr) {
        finish({
          code: Number(code == null ? 0 : code),
          stdout: String(stdout == null ? '' : stdout),
          stderr: String(stderr == null ? '' : stderr)
        });
      };

      let ret;
      try {
        // KernelSU's JavaScriptInterface has both exec(cmd):String and
        // exec(cmd, callback):void overloads. Passing a callback name selects
        // the asynchronous overload and gives us stdout, stderr and exit code.
        ret = api.exec(String(cmd), cbName);
      } catch (e) {
        try { ret = api.exec(String(cmd)); }
        catch (e2) { clearTimeout(timer); reject(e2); return; }
      }

      if (typeof ret === 'string') {
        const obj = U.parseJSON(ret, null);
        if (obj && typeof obj === 'object') {
          finish({
            code: Number(obj.code == null ? (obj.errno == null ? 0 : obj.errno) : obj.code),
            stdout: String(obj.stdout == null ? ret : obj.stdout),
            stderr: String(obj.stderr == null ? '' : obj.stderr)
          });
        } else {
          // Synchronous KernelSU-Next style API returns stdout directly.
          finish({ code: 0, stdout: ret, stderr: '' });
        }
      } else if (ret && typeof ret === 'object') {
        finish({
          code: Number(ret.code == null ? (ret.errno == null ? 0 : ret.errno) : ret.code),
          stdout: String(ret.stdout == null ? '' : ret.stdout),
          stderr: String(ret.stderr == null ? '' : ret.stderr)
        });
      }
      // Otherwise wait for the injected callback.
    });
  }

  B.exec = function (cmd, opts) {
    opts = opts || {};
    const timeout = opts.timeout || 60000;
    if (B.native) {
      return new Promise(function (resolve, reject) {
        try { resolve(nativeExec(cmd, timeout)); } catch (e) { reject(e); }
      });
    }
    if (B.mode === 'ksu' || B.mode === 'apatch' || B.mode === 'webui' || B.mode === 'magisk') {
      return ksuExec(cmd, timeout);
    }
    return Promise.reject(new Error('当前页面没有 root 桥接（浏览器预览模式）'));
  };

  /** Run a command and throw when it fails. */
  B.must = async function (cmd, opts) {
    const r = await B.exec(cmd, opts);
    if (r.code !== 0) {
      throw new Error((r.stderr || r.stdout || ('命令失败，退出码 ' + r.code)).trim());
    }
    return r;
  };

  B.readBase64 = async function (path) {
    if (B.native && typeof B.native.readBase64 === 'function') {
      const v = B.native.readBase64(String(path));
      if (v == null) throw new Error('无法读取 ' + path);
      return String(v);
    }
    const r = await B.exec('base64 ' + U.shq(path) + ' 2>/dev/null', { timeout: 60000 });
    if (r.code !== 0 || !r.stdout) throw new Error('无法读取 ' + path);
    return r.stdout.replace(/\s+/g, '');
  };

  B.writeBase64 = async function (path, b64) {
    if (B.native && typeof B.native.writeBase64 === 'function') {
      const ok = B.native.writeBase64(String(path), String(b64));
      if (!ok) throw new Error('无法写入 ' + path);
      return true;
    }
    const dir = path.replace(/\/[^/]+$/, '');
    await B.exec('mkdir -p ' + U.shq(dir), { timeout: 10000 });
    const chunkSize = 24000;
    const data = String(b64).replace(/\s+/g, '');
    const tmp = path + '.dsh-tmp';
    await B.must(': > ' + U.shq(tmp), { timeout: 10000 });
    for (let i = 0; i < data.length; i += chunkSize) {
      const part = data.slice(i, i + chunkSize);
      await B.must("printf '%s' " + U.shq(part) + ' | base64 -d >> ' + U.shq(tmp), { timeout: 30000 });
    }
    await B.must('chmod 600 ' + U.shq(tmp) + ' && mv -f ' + U.shq(tmp) + ' ' + U.shq(path), { timeout: 10000 });
    return true;
  };

  B.readText = async function (path) {
    const b64 = await B.readBase64(path);
    return U.b64decode(b64);
  };

  B.writeText = async function (path, text) {
    return B.writeBase64(path, U.b64encode(text));
  };

  B.exists = async function (path) {
    const r = await B.exec('test -e ' + U.shq(path) + ' && echo yes', { timeout: 5000 });
    return String(r.stdout).trim() === 'yes';
  };

  B.remove = async function (path) {
    return B.exec('rm -f ' + U.shq(path), { timeout: 10000 });
  };

  B.overlay = async function (action, title, text) {
    if (B.native && typeof B.native.overlay === 'function') {
      try { return B.native.overlay(String(action), String(title || ''), String(text || '')); }
      catch (e) { return false; }
    }
    if (!B.root) return false;
    // Companion overlay service can be driven from any root WebUI.
    const svc = ' -n com.deepseek.dsh/.OverlayService';
    let cmd;
    if (action === 'hide') {
      // Do not start the service just to hide it: on Android 8+ a
      // startForegroundService() call must be followed by startForeground(),
      // and the hide path stops immediately.
      cmd = 'am stopservice' + svc;
    } else {
      const args = ' --es dsh_action ' + (action === 'update' ? 'update' : 'show') +
        ' --es dsh_title ' + U.shq(title || 'DEEPSEEK HARNESS') +
        ' --es dsh_text ' + U.shq(text || '');
      // start-foreground-service exists on Android 8+; use the legacy command
      // on older releases so the same module works down to Android 6.
      cmd = 'if [ "$(getprop ro.build.version.sdk)" -ge 26 ]; then ' +
        'am start-foreground-service' + svc + args + '; else am startservice' + svc + args + '; fi';
    }
    try {
      const r = await B.exec(cmd, { timeout: 8000 });
      return r.code === 0;
    } catch (e) { return false; }
  };

  B.bringHarnessFront = async function () {
    if (B.native && typeof B.native.bringToFront === 'function') {
      try { B.native.bringToFront(); return true; } catch (e) {}
    }
    if (!B.root) return false;
    // Companion app is the reliable harness host while doing GUI automation.
    const candidates = [
      'com.deepseek.dsh/.MainActivity'
    ];
    for (let i = 0; i < candidates.length; i++) {
      try {
        const r = await B.exec('am start -n ' + candidates[i] + ' 2>&1', { timeout: 8000 });
        const out = String(r.stdout || '') + '\n' + String(r.stderr || '');
        if (r.code === 0 && !/(Error|Exception|not found|does not exist|Unable to find)/i.test(out)) return true;
      } catch (e) {}
    }
    return false;
  };

  B.overlayGranted = async function () {
    if (B.native && typeof B.native.isOverlayGranted === 'function') {
      try { return !!B.native.isOverlayGranted(); } catch (e) { return false; }
    }
    if (!B.root) return null;
    try {
      const r = await B.exec('appops get com.deepseek.dsh SYSTEM_ALERT_WINDOW 2>/dev/null', { timeout: 8000 });
      const out = String(r.stdout || '') + ' ' + String(r.stderr || '');
      if (/\ballow\b/i.test(out)) return true;
      if (/\b(deny|ignore)\b/i.test(out)) return false;
    } catch (e) {}
    return null;
  };

  B.setSystemTheme = function (mode) {
    if (B.native && typeof B.native.setSystemTheme === 'function') {
      try { B.native.setSystemTheme(String(mode)); } catch (e) {}
    }
  };

  B.keepAlive = async function (on) {
    if (B.native && typeof B.native.setBusy === 'function') {
      try { B.native.setBusy(!!on); return true; } catch (e) { return false; }
    }
    if (!B.root) return false;
    try {
      if (!on) {
        const r = await B.exec('am stopservice -n com.deepseek.dsh/.KeepAliveService', { timeout: 8000 });
        return r.code === 0;
      }
      const r = await B.exec('am start-foreground-service -n com.deepseek.dsh/.KeepAliveService --es dsh_action start', { timeout: 8000 });
      return r.code === 0;
    } catch (e) {
      return false;
    }
  };

  B.requestOverlayPermission = async function () {
    if (B.native && typeof B.native.requestOverlayPermission === 'function') {
      try { B.native.requestOverlayPermission(); return true; } catch (e) { return false; }
    }
    if (!B.root) return false;
    try {
      await B.exec('am start -a android.settings.action.MANAGE_OVERLAY_PERMISSION -d ' +
        U.shq('package:com.deepseek.dsh') + ' >/dev/null 2>&1', { timeout: 8000 });
      return true;
    } catch (e) { return false; }
  };

  B.readClipboard = function () {
    try {
      if (B.native && typeof B.native.readClipboard === 'function') {
        return String(B.native.readClipboard() || '');
      }
    } catch (e) {}
    return null;
  };

  B.installCompanion = async function () {
    if (B.native) return { ok: true, message: '当前已在伴侣应用中运行' };
    const apk = B.moduleDir + '/companion/dsh-companion.apk';
    // Copy out of /data/adb: some package installers cannot read the module
    // partition's SELinux label directly.
    const tmp = '/data/local/tmp/dsh-companion.apk';
    const r = await B.exec(
      'cp ' + U.shq(apk) + ' ' + U.shq(tmp) + ' && chmod 644 ' + U.shq(tmp) +
      ' && pm install -r ' + U.shq(tmp),
      { timeout: 120000 }
    );
    const out = (r.stdout || '') + '\n' + (r.stderr || '');
    return { ok: r.code === 0 && !/Failure/i.test(out), message: out.trim() || ('退出码 ' + r.code) };
  };

  B.companionInstalled = async function () {
    if (B.native) return true;
    if (!B.root) return false;
    try {
      const r = await B.exec('pm list packages com.deepseek.dsh', { timeout: 8000 });
      return String(r.stdout).indexOf('package:com.deepseek.dsh') >= 0;
    } catch (e) { return false; }
  };

  B.openCompanion = async function () {
    if (B.native) return true;
    try {
      const r = await B.exec('am start -n com.deepseek.dsh/.MainActivity 2>&1', { timeout: 8000 });
      const out = String(r.stdout || '') + '\n' + String(r.stderr || '');
      return r.code === 0 && !/(Error|Exception|not found|does not exist|Unable to find)/i.test(out);
    } catch (e) { return false; }
  };

  B.deviceInfo = async function () {
    if (!B.root) {
      return { model: '浏览器预览', android: '—', sdk: '—', abi: '—', root: '无' };
    }
    const cmd = 'getprop ro.product.model; getprop ro.build.version.release; getprop ro.build.version.sdk; getprop ro.product.cpu.abi; id -u';
    const r = await B.exec(cmd, { timeout: 10000 });
    const lines = String(r.stdout).split('\n').map(function (s) { return s.trim(); });
    return {
      model: lines[0] || 'Android',
      android: lines[1] || '—',
      sdk: lines[2] || '—',
      abi: lines[3] || '—',
      root: lines[4] === '0' ? 'root' : (lines[4] || '—')
    };
  };

  B.workspace = '/sdcard/dsh';
  B.ensureWorkspace = async function (ws) {
    B.workspace = ws || B.workspace || '/sdcard/dsh';
    if (!B.root) return false;
    const readme = 'README.md';
    const script = [
      'mkdir -p ' + U.shq(B.workspace),
      'mkdir -p ' + U.shq(B.workspace + '/.dsh'),
      'test -f ' + U.shq(B.workspace + '/' + readme) + ' || cat > ' + U.shq(B.workspace + '/' + readme) + ' <<\'DSH_EOF\'\n' +
        '# DeepSeek Harness 工作区\n\n' +
        '这个文件夹由 DSH Android 模块自动创建，是 Harness 的默认工作区。\n\n' +
        '- 在 Harness 里可以让 DeepSeek 读写这里的文件、执行 root 命令。\n' +
        '- 在命令行页面也可以直接操作这个目录。\n' +
        '- 路径：`/sdcard/dsh`\n\n' +
        '> 注意：完全权限模式下，模型可以操作系统里的任意文件。\n' +
        'DSH_EOF',
      'chmod -R 0771 ' + U.shq(B.workspace) + ' 2>/dev/null || true'
    ].join('\n');
    const r = await B.exec(script, { timeout: 30000 });
    return r.code === 0;
  };

  global.DSH.bridge = B;
})(window);
