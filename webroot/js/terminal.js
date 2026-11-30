/* global window, document, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;

  const T = { running: false, history: [], hi: -1 };

  function out() { return U.$('#term-output'); }

  function append(text, cls) {
    const el = document.createElement('div');
    el.className = 'term-line' + (cls ? ' ' + cls : '');
    el.textContent = text;
    out().appendChild(el);
    out().scrollTop = out().scrollHeight;
  }

  T.init = function () {
    const input = U.$('#term-input');
    if (!input) return;
    U.$('#term-send').addEventListener('click', function () { T.run(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        T.run(input.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (!T.history.length) return;
        T.hi = Math.min(T.history.length - 1, T.hi + 1);
        input.value = T.history[T.history.length - 1 - T.hi] || '';
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (T.hi <= 0) { T.hi = -1; input.value = ''; return; }
        T.hi--;
        input.value = T.history[T.history.length - 1 - T.hi] || '';
      }
    });
    U.$$('#term-quick button').forEach(function (b) {
      b.addEventListener('click', function () {
        input.value = b.getAttribute('data-cmd') || '';
        input.focus();
      });
    });
    U.$('#term-clear').addEventListener('click', function () {
      out().innerHTML = '';
      append('DSH Terminal · root@android', 'dim');
    });
    append('DSH Terminal · root@android', 'dim');
    append('工作区：' + C.get('workspace', '/sdcard/dsh'), 'dim');
    append('输入命令，回车执行。命令以 root 身份运行。', 'dim');
  };

  T.resume = function () {
    const input = U.$('#term-input');
    if (input) setTimeout(function () { input.focus(); }, 150);
    U.$('#term-sub').textContent = 'root@android · ' + C.get('workspace', '/sdcard/dsh');
  };

  T.run = async function (cmd) {
    cmd = String(cmd || '').trim();
    if (!cmd || T.running) return;
    const input = U.$('#term-input');
    input.value = '';
    T.running = true;
    T.history.push(cmd);
    T.hi = -1;
    append('# ' + cmd, 'cmd');
    if (cmd === 'clear' || cmd === 'cls') {
      out().innerHTML = '';
      T.running = false;
      return;
    }
    if (!B.root) {
      append('当前没有 root 桥接，无法执行命令。请在 root 管理器或伴侣应用中打开。', 'err');
      T.running = false;
      return;
    }
    // Each command is a single `su -c` invocation. An interactive shell has no
    // stdin and would block until the native timeout, so reject it up front.
    if (/^su(\s|$)/.test(cmd) && !/\s-c(\s|$)/.test(cmd)) {
      append('这里是单次命令模式，不能进入交互式 su。请直接运行需要的命令，例如：su -c "id"', 'err');
      T.running = false;
      input.focus();
      return;
    }
    if (/^(sh|bash)(\s+-i)?\s*$/.test(cmd)) {
      append('不支持交互式 shell；请直接输入要执行的命令。', 'err');
      T.running = false;
      input.focus();
      return;
    }
    if (/^(vi|vim|nano|less|more|top|htop|watch|tmux|screen)\b/.test(cmd) && !/--help|\s-n\s*1\b/.test(cmd)) {
      append('该命令需要全屏交互，命令行页面无法显示。请改用非交互参数，例如 top -n 1。', 'err');
      T.running = false;
      input.focus();
      return;
    }
    const ws = C.get('workspace', '/sdcard/dsh');
    const start = Date.now();
    try {
      const r = await B.exec('cd ' + U.shq(ws) + ' 2>/dev/null; ' + cmd, { timeout: 180000 });
      if (r.stdout) append(r.stdout.replace(/\n$/, ''), 'stdout');
      if (r.stderr) append(r.stderr.replace(/\n$/, ''), 'stderr');
      append('退出码 ' + r.code + ' · ' + U.fmtDuration(Date.now() - start), r.code === 0 ? 'dim' : 'err');
    } catch (e) {
      append(e.message || String(e), 'err');
    } finally {
      T.running = false;
      input.focus();
    }
  };

  global.DSH.terminal = T;
})(window);
