/* global window, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;

  const APP_MAP = {
    '设置': 'com.android.settings',
    'settings': 'com.android.settings',
    '相机': 'com.android.camera2',
    'camera': 'com.android.camera2',
    '电话': 'com.android.dialer',
    '拨号': 'com.android.dialer',
    '短信': 'com.android.mms',
    '浏览器': 'com.android.chrome',
    'chrome': 'com.android.chrome',
    '微信': 'com.tencent.mm',
    'wechat': 'com.tencent.mm',
    'qq': 'com.tencent.mobileqq',
    '支付宝': 'com.eg.android.AlipayGphone',
    'alipay': 'com.eg.android.AlipayGphone',
    'bilibili': 'tv.danmaku.bili',
    '哔哩哔哩': 'tv.danmaku.bili',
    '抖音': 'com.ss.android.ugc.aweme',
    '淘宝': 'com.taobao.taobao',
    '京东': 'com.jingdong.app.mall',
    '网易云音乐': 'com.netease.cloudmusic',
    '高德地图': 'com.autonavi.minimap',
    '百度地图': 'com.baidu.BaiduMap',
    '文件管理': 'com.android.documentsui',
    'files': 'com.android.documentsui'
  };

  const KEYMAP = {
    home: 'KEYCODE_HOME', back: 'KEYCODE_BACK', recents: 'KEYCODE_APP_SWITCH',
    menu: 'KEYCODE_MENU', power: 'KEYCODE_POWER', volume_up: 'KEYCODE_VOLUME_UP',
    volume_down: 'KEYCODE_VOLUME_DOWN', enter: 'KEYCODE_ENTER', delete: 'KEYCODE_DEL',
    tab: 'KEYCODE_TAB', escape: 'KEYCODE_ESCAPE', search: 'KEYCODE_SEARCH',
    wake: 'KEYCODE_WAKEUP', sleep: 'KEYCODE_SLEEP', camera: 'KEYCODE_CAMERA'
  };

  const T = {};
  T.definitions = [
    {
      type: 'function',
      function: {
        name: 'shell',
        description: '在 Android 设备上以 root 身份执行 Shell 命令。工作目录默认是当前工作区。返回 stdout、stderr 和退出码。',
        parameters: {
          type: 'object',
          properties: {
            command: { type: 'string', description: '要执行的完整 Shell 命令' },
            cwd: { type: 'string', description: '可选的工作目录' },
            timeout: { type: 'number', description: '超时秒数，默认 120，最大 600' }
          },
          required: ['command']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'read_file',
        description: '读取设备上的文本文件。返回文件内容（大文件会被截断）。',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '绝对路径，例如 /sdcard/dsh/README.md' },
            max_bytes: { type: 'number', description: '最多读取字节数，默认 120000' }
          },
          required: ['path']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'write_file',
        description: '写入或覆盖设备上的文本文件，会自动创建父目录。',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '绝对路径' },
            content: { type: 'string', description: '完整文件内容' }
          },
          required: ['path', 'content']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'list_dir',
        description: '列出目录内容（含权限、大小、修改时间）。',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: '目录绝对路径，默认当前工作区' }
          }
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'phone_info',
        description: '获取手机型号、Android 版本、SDK、屏幕分辨率、电池和 root 状态。',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'ui_dump',
        description: '导出当前屏幕的 UI 层级（uiautomator XML），用于找到按钮的文字、resource-id 和坐标。',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'ui_tap',
        description: '点击屏幕上的坐标。通常先用 ui_dump 找到控件坐标。',
        parameters: {
          type: 'object',
          properties: {
            x: { type: 'number', description: '横坐标像素' },
            y: { type: 'number', description: '纵坐标像素' }
          },
          required: ['x', 'y']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'ui_swipe',
        description: '在屏幕上滑动。',
        parameters: {
          type: 'object',
          properties: {
            x1: { type: 'number' }, y1: { type: 'number' },
            x2: { type: 'number' }, y2: { type: 'number' },
            duration: { type: 'number', description: '滑动时长毫秒，默认 300' }
          },
          required: ['x1', 'y1', 'x2', 'y2']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'ui_type',
        description: '向当前焦点输入框输入文字（支持英文、数字和常见符号；中文输入可能受输入法限制）。',
        parameters: {
          type: 'object',
          properties: { text: { type: 'string', description: '要输入的文字' } },
          required: ['text']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'ui_key',
        description: '发送按键事件，例如 back、home、recents、enter、volume_up。',
        parameters: {
          type: 'object',
          properties: { key: { type: 'string', description: '按键名称或 KEYCODE_xxx' } },
          required: ['key']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'open_app',
        description: '按包名或常见应用名打开 App，例如 com.android.settings、设置、相机、微信。',
        parameters: {
          type: 'object',
          properties: { app: { type: 'string', description: '包名或应用名' } },
          required: ['app']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'open_url',
        description: '用系统浏览器打开网页链接。',
        parameters: {
          type: 'object',
          properties: { url: { type: 'string', description: 'http/https 链接' } },
          required: ['url']
        }
      }
    },
    {
      type: 'function',
      function: {
        name: 'screenshot',
        description: '截取当前屏幕并保存到工作区 .dsh/screen.png，返回路径。适合让用户查看结果。',
        parameters: { type: 'object', properties: {} }
      }
    },
    {
      type: 'function',
      function: {
        name: 'return_to_harness',
        description: '结束手机界面操作后，把 Harness 页面切回前台。',
        parameters: { type: 'object', properties: {} }
      }
    }
  ];

  function abs(p) {
    p = String(p || '').trim();
    if (!p) return B.workspace;
    if (p.charAt(0) === '/') return p;
    return B.workspace.replace(/\/+$/, '') + '/' + p;
  }

  function norm(p) {
    const out = [];
    String(p).split('/').forEach(function (part) {
      if (!part || part === '.') return;
      if (part === '..') out.pop(); else out.push(part);
    });
    return '/' + out.join('/');
  }

  function inWorkspace(p) {
    const ws = norm(B.workspace);
    const q = norm(abs(p));
    return q === ws || q.indexOf(ws + '/') === 0;
  }

  function allowReadonly(name) {
    return ['read_file', 'list_dir', 'phone_info', 'ui_dump', 'screenshot'].indexOf(name) >= 0;
  }

  T.check = async function (name, args) {
    const perm = C.get('permission', 'full');
    if (perm === 'full') return { ok: true };
    if (perm === 'readonly') {
      if (!allowReadonly(name)) return { ok: false, reason: '当前是只读权限，不能执行 ' + name };
      return { ok: true };
    }
    if (perm === 'workspace') {
      if (name === 'read_file' || name === 'write_file' || name === 'list_dir') {
        if (!inWorkspace(args.path || B.workspace)) {
          return { ok: false, reason: '当前权限限制在工作区 ' + B.workspace + ' 内，不能访问 ' + (args.path || '') };
        }
        return { ok: true };
      }
      if (allowReadonly(name)) return { ok: true };
      return { ok: false, reason: '当前是“仅工作区”权限：不能执行 Shell 或操控手机界面' };
    }
    // ask
    if (['read_file', 'list_dir', 'phone_info', 'ui_dump'].indexOf(name) >= 0) return { ok: true };
    let detail = '';
    if (name === 'shell') detail = '命令：' + args.command;
    else if (name === 'write_file') detail = '写入：' + args.path + '\n内容长度：' + String(args.content || '').length + ' 字符';
    else if (name === 'ui_tap') detail = '点击坐标 ' + args.x + ', ' + args.y;
    else if (name === 'open_app') detail = '打开 ' + args.app;
    else if (name === 'open_url') detail = '打开链接 ' + args.url;
    else detail = JSON.stringify(args).slice(0, 400);
    const yes = await U.confirm('允许这次操作？', name + '\n' + detail, '允许', '拒绝');
    return yes ? { ok: true } : { ok: false, reason: '用户拒绝了这次操作' };
  };

  function truncate(s, n) {
    s = String(s == null ? '' : s);
    if (s.length <= n) return s;
    return s.slice(0, n) + '\n…（已截断，共 ' + s.length + ' 字符）';
  }

  function result(meta) {
    return meta;
  }

  T.run = async function (name, args, ctx) {
    args = args || {};
    ctx = ctx || {};
    const perm = await T.check(name, args);
    if (!perm.ok) return { ok: false, output: '权限拒绝：' + perm.reason };

    if (name === 'shell') {
      const cmd = String(args.command || '').trim();
      if (!cmd) return { ok: false, output: '命令为空' };
      // A bare `su`/`sh` opens an interactive shell that never receives stdin
      // from the WebView and would block the native bridge until timeout.
      const first = cmd.split(/\s+/)[0].replace(/^.*\//, '');
      if ((first === 'su' || first === 'sh' || first === 'bash') && !/(^|\s)-c(\s|$)/.test(cmd)) {
        return { ok: false, output: '这里不能执行交互式 ' + first + '；请直接用普通命令（需要 root 时模块本身已以 root 运行）。' };
      }
      const cwd = args.cwd ? abs(args.cwd) : B.workspace;
      const timeout = Math.min(600, Math.max(5, Number(args.timeout) || 120)) * 1000;
      if (ctx.onCommand) ctx.onCommand('执行 Shell', cmd);
      const r = await B.exec('cd ' + U.shq(cwd) + ' 2>/dev/null; ' + cmd, { timeout: timeout });
      const out = [
        'exit code: ' + r.code,
        r.stdout ? 'stdout:\n' + truncate(r.stdout, 30000) : '',
        r.stderr ? 'stderr:\n' + truncate(r.stderr, 12000) : ''
      ].filter(Boolean).join('\n');
      return { ok: r.code === 0, output: out, code: r.code, openedApp: false };
    }

    if (name === 'read_file') {
      const p = abs(args.path);
      const max = Math.min(500000, Math.max(1024, Number(args.max_bytes) || 120000));
      if (ctx.onCommand) ctx.onCommand('读取文件', p);
      const chk = await B.exec('test -f ' + U.shq(p) + ' && echo yes', { timeout: 8000 });
      if (String(chk.stdout).trim() !== 'yes') return { ok: false, output: '读取失败：文件不存在或不是普通文件：' + p };
      const r = await B.exec('head -c ' + max + ' ' + U.shq(p) + ' | base64', { timeout: 30000 });
      if (r.code !== 0) return { ok: false, output: '读取失败：' + (r.stderr || p) };
      const text = U.b64decode(r.stdout.replace(/\s+/g, ''));
      const st = await B.exec('wc -c < ' + U.shq(p), { timeout: 8000 });
      return {
        ok: true,
        output: '文件：' + p + '\n' + truncate(text, 60000) +
          (Number(String(st.stdout).trim()) > max ? '\n（只显示了前 ' + max + ' 字节）' : '')
      };
    }

    if (name === 'write_file') {
      const p = abs(args.path);
      const content = String(args.content == null ? '' : args.content);
      if (content.length > 800000) return { ok: false, output: '内容太大（超过 800KB），请拆分写入' };
      if (ctx.onCommand) ctx.onCommand('写入文件', p);
      await B.must('mkdir -p ' + U.shq(p.replace(/\/[^/]*$/, '') || '/'), { timeout: 15000 });
      await B.writeText(p, content);
      return { ok: true, output: '已写入 ' + p + '（' + content.length + ' 字符）' };
    }

    if (name === 'list_dir') {
      const p = abs(args.path || B.workspace);
      if (ctx.onCommand) ctx.onCommand('列出目录', p);
      const r = await B.exec('ls -la ' + U.shq(p), { timeout: 20000 });
      if (r.code !== 0) return { ok: false, output: '无法列出 ' + p + '\n' + (r.stderr || '') };
      return { ok: true, output: '目录：' + p + '\n' + truncate(r.stdout, 30000) };
    }

    if (name === 'phone_info') {
      if (ctx.onCommand) ctx.onCommand('读取设备信息', 'getprop / wm size / battery');
      const r = await B.exec(
        'echo model=$(getprop ro.product.model); echo brand=$(getprop ro.product.brand); ' +
        'echo android=$(getprop ro.build.version.release); echo sdk=$(getprop ro.build.version.sdk); ' +
        'echo abi=$(getprop ro.product.cpu.abi); echo root=$(id -u); wm size; dumpsys battery | grep -E "level|status|temperature"',
        { timeout: 20000 }
      );
      return { ok: true, output: truncate(r.stdout || r.stderr, 6000) };
    }

    if (name === 'ui_dump') {
      if (ctx.onCommand) ctx.onCommand('分析当前屏幕', 'uiautomator dump');
      const r = await B.exec('uiautomator dump /sdcard/.dsh-ui.xml >/dev/null 2>&1; cat /sdcard/.dsh-ui.xml; rm -f /sdcard/.dsh-ui.xml', { timeout: 30000 });
      if (r.code !== 0 || !r.stdout) return { ok: false, output: 'UI 导出失败：' + (r.stderr || 'uiautomator 无输出') };
      let xml = r.stdout;
      // Keep the useful attributes and strip noise to fit the context.
      xml = xml.replace(/<node /g, '\n<node ').replace(/ (index|package|checkable|checked|clickable|enabled|focusable|focused|scrollable|long-clickable|password|selected|bounds)="[^"]*"/g, function (m) {
        return / (clickable|enabled|bounds)="/.test(m) ? m : '';
      });
      return { ok: true, output: '当前屏幕 UI：\n' + truncate(xml, 24000) };
    }

    if (name === 'ui_tap') {
      const x = Math.round(Number(args.x)), y = Math.round(Number(args.y));
      if (!isFinite(x) || !isFinite(y)) return { ok: false, output: '坐标无效' };
      if (ctx.onCommand) ctx.onCommand('点击屏幕', x + ', ' + y);
      await B.must('input tap ' + x + ' ' + y, { timeout: 15000 });
      return { ok: true, output: '已点击 (' + x + ', ' + y + ')', openedApp: true };
    }

    if (name === 'ui_swipe') {
      const x1 = Math.round(Number(args.x1)), y1 = Math.round(Number(args.y1));
      const x2 = Math.round(Number(args.x2)), y2 = Math.round(Number(args.y2));
      const d = Math.max(50, Number(args.duration) || 300);
      if ([x1, y1, x2, y2].some(function (v) { return !isFinite(v); })) return { ok: false, output: '坐标无效' };
      if (ctx.onCommand) ctx.onCommand('滑动屏幕', x1 + ',' + y1 + ' → ' + x2 + ',' + y2);
      await B.must('input swipe ' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + ' ' + d, { timeout: 20000 });
      return { ok: true, output: '已滑动', openedApp: true };
    }

    if (name === 'ui_type') {
      let text = String(args.text == null ? '' : args.text);
      if (!text) return { ok: false, output: '文字为空' };
      if (ctx.onCommand) ctx.onCommand('输入文字', text);
      const escaped = text.replace(/ /g, '%s').replace(/'/g, "'\\''");
      await B.must("input text '" + escaped + "'", { timeout: 20000 });
      return { ok: true, output: '已输入文字（中文可能需要切换输入法）', openedApp: true };
    }

    if (name === 'ui_key') {
      const raw = String(args.key || '').trim();
      const code = KEYMAP[raw.toLowerCase()] || (/^KEYCODE_/.test(raw) ? raw : 'KEYCODE_' + raw.toUpperCase());
      if (ctx.onCommand) ctx.onCommand('按键', code);
      await B.must('input keyevent ' + U.shq(code), { timeout: 15000 });
      return { ok: true, output: '已发送按键 ' + code, openedApp: true };
    }

    if (name === 'open_app') {
      let app = String(args.app || '').trim();
      if (!app) return { ok: false, output: '应用为空' };
      let pkg = APP_MAP[app] || APP_MAP[app.toLowerCase()] || app;
      if (!/^[a-zA-Z0-9_.]+$/.test(pkg)) {
        return { ok: false, output: '请提供应用包名，或常见名称：' + Object.keys(APP_MAP).slice(0, 12).join('、') };
      }
      if (ctx.onCommand) ctx.onCommand('打开应用', pkg);
      const r = await B.exec('monkey -p ' + U.shq(pkg) + ' -c android.intent.category.LAUNCHER 1 2>&1', { timeout: 30000 });
      const out = (r.stdout || '') + (r.stderr || '');
      const ok = r.code === 0 && !/No activities found|monkey aborted/i.test(out);
      return { ok: ok, output: ok ? '已打开 ' + pkg : '打开失败：' + truncate(out, 2000), openedApp: ok };
    }

    if (name === 'open_url') {
      const url = String(args.url || '').trim();
      if (!/^https?:\/\//i.test(url)) return { ok: false, output: '只允许 http/https 链接' };
      if (ctx.onCommand) ctx.onCommand('打开链接', url);
      await B.must('am start -a android.intent.action.VIEW -d ' + U.shq(url) + ' >/dev/null 2>&1', { timeout: 20000 });
      return { ok: true, output: '已打开 ' + url, openedApp: true };
    }

    if (name === 'screenshot') {
      const p = B.workspace + '/.dsh/screen.png';
      if (ctx.onCommand) ctx.onCommand('截取屏幕', p);
      await B.must('mkdir -p ' + U.shq(B.workspace + '/.dsh') + ' && screencap -p ' + U.shq(p), { timeout: 30000 });
      let b64 = '';
      try { b64 = await B.readBase64(p); } catch (e) {}
      return { ok: true, output: '截图已保存：' + p, screenshot: b64, openedApp: false };
    }

    if (name === 'return_to_harness') {
      const ok = await B.bringHarnessFront();
      return {
        ok: ok,
        output: ok ? '已返回 Harness' : '无法打开 Harness 伴侣，请确认已安装并授权悬浮窗'
      };
    }

    return { ok: false, output: '未知工具：' + name };
  };

  T.displayName = function (name) {
    const map = {
      shell: 'Shell', read_file: '读取文件', write_file: '写入文件', list_dir: '列出目录',
      phone_info: '设备信息', ui_dump: '分析界面', ui_tap: '点击', ui_swipe: '滑动',
      ui_type: '输入', ui_key: '按键', open_app: '打开应用', open_url: '打开链接',
      screenshot: '截图', return_to_harness: '返回 Harness'
    };
    return map[name] || name;
  };

  T.summary = function (name, args) {
    args = args || {};
    if (name === 'shell') return String(args.command || '');
    if (name === 'read_file' || name === 'write_file' || name === 'list_dir') return String(args.path || '');
    if (name === 'ui_tap') return args.x + ', ' + args.y;
    if (name === 'ui_swipe') return args.x1 + ',' + args.y1 + ' → ' + args.x2 + ',' + args.y2;
    if (name === 'ui_type') return String(args.text || '');
    if (name === 'ui_key') return String(args.key || '');
    if (name === 'open_app') return String(args.app || '');
    if (name === 'open_url') return String(args.url || '');
    return '';
  };

  global.DSH.tools = T;
})(window);
