/* global window, document, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;
  const MD = global.DSH.markdown;

  const UI = {};
  let cmdTimer = null;
  let cmdHideTimer = null;
  let cmdStarted = 0;
  let lastOverlayPush = 0;
  let cmdVisible = false;
  let cmdSystem = false;
  UI.settingsFrom = 'home';
  UI.sessionOpen = false;

  function $(s) { return U.$(s); }

  UI.init = function () {
    U.$$('[data-nav]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        const page = el.getAttribute('data-nav');
        if (page) UI.navigate(page);
      });
    });
    U.$$('[data-close]').forEach(function (el) {
      el.addEventListener('click', function () {
        UI.close(el.getAttribute('data-close'));
      });
    });
    U.$$('[data-back]').forEach(function (el) {
      el.addEventListener('click', function (e) {
        e.preventDefault();
        UI.back();
      });
    });
    const history = $('#history-btn');
    if (history) history.addEventListener('click', UI.openSessions);
    const sNew = $('#session-new');
    if (sNew) sNew.addEventListener('click', function () {
      if (global.DSH.agent && global.DSH.agent.newChat()) UI.closeSessions();
    });
    ['#session-close', '#session-backdrop'].forEach(function (sel) {
      const el = $(sel);
      if (el) el.addEventListener('click', UI.closeSessions);
    });
    const sList = $('#session-list');
    if (sList) sList.addEventListener('click', function (e) {
      const del = e.target.closest && e.target.closest('[data-del-session]');
      if (del) {
        e.stopPropagation();
        if (global.DSH.agent) global.DSH.agent.deleteSession(del.getAttribute('data-del-session'));
        return;
      }
      const row = e.target.closest && e.target.closest('[data-session]');
      if (row && global.DSH.agent) {
        if (global.DSH.agent.switchTo(row.getAttribute('data-session'))) UI.closeSessions();
      }
    });
    const chatModel = $('#chat-model');
    if (chatModel) chatModel.addEventListener('change', function () {
      C.set('model', chatModel.value, true);
      UI.applySettings();
      U.toast('模型已切换为 ' + chatModel.value, 'ok');
    });
    const chatEffort = $('#chat-effort');
    if (chatEffort) chatEffort.addEventListener('change', function () {
      C.set('effort', chatEffort.value, true);
      UI.applySettings();
      U.toast('思考等级：' + (chatEffort.options[chatEffort.selectedIndex] || {}).text, 'ok');
    });
    document.addEventListener('click', function (e) {
      const copy = e.target.closest && e.target.closest('[data-copy]');
      if (copy) {
        const block = copy.closest('.code-block');
        const code = block && block.querySelector('code');
        if (code) {
          const text = code.textContent;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () { U.toast('已复制', 'ok'); });
          } else {
            const ta = document.createElement('textarea');
            ta.value = text; document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); U.toast('已复制', 'ok'); } catch (err) {}
            ta.remove();
          }
        }
      }
    });
    window.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (!$('#modal').hidden) return;
        if (UI.sessionOpen) { UI.closeSessions(); return; }
        const open = U.$('.page-overlay.is-open');
        if (open) UI.close(open.getAttribute('data-view'));
      }
    });
    UI.applySettings();
  };

  UI.navigate = function (page, opts) {
    if (page === 'harness') { UI.openHarness(); return; }
    if (page === 'terminal') { UI.openTerminal(); return; }
    const wasPage = document.body.getAttribute('data-page') || 'home';
    if (page === 'settings') {
      const from = opts && opts.from;
      UI.settingsFrom = from || (wasPage === 'harness' ? 'harness' : 'home');
    }
    U.$$('.page-overlay.is-open').forEach(function (p) {
      p.classList.remove('is-open');
      p.setAttribute('aria-hidden', 'true');
    });
    UI.closeSessions();
    const view = U.$('#view-' + page);
    if (!view) return;
    U.$$('.view').forEach(function (v) { v.classList.toggle('is-active', v === view); });
    U.$$('.tab').forEach(function (t) { t.classList.toggle('is-active', t.getAttribute('data-nav') === page); });
    const tabbar = U.$('#tabbar');
    if (tabbar) tabbar.setAttribute('data-active', page);
    U.setPage(page);
    const sc = view.querySelector('.scroll');
    if (sc) sc.scrollTop = 0;
    if (page === 'settings') UI.applySettings();
  };

  UI.openSettings = function (from) {
    UI.navigate('settings', { from: from || 'home' });
  };

  // Android back / header back: close the topmost layer, and return to Harness
  // when Settings was opened from inside a conversation.
  UI.back = function () {
    if (UI.sessionOpen) { UI.closeSessions(); return true; }
    const open = U.$('.page-overlay.is-open');
    if (open) {
      const name = open.getAttribute('data-view');
      if (name === 'harness' && UI.settingsFrom === 'harness' && document.body.getAttribute('data-page') === 'settings') {
        UI.openHarness();
        return true;
      }
      UI.close(name);
      return true;
    }
    const page = document.body.getAttribute('data-page') || 'home';
    if (page === 'settings' && UI.settingsFrom === 'harness') {
      UI.openHarness();
      return true;
    }
    if (page !== 'home') {
      UI.navigate('home');
      return true;
    }
    return false;
  };

  UI.openHarness = async function () {
    const ws = C.get('workspace', '/sdcard/dsh');
    B.workspace = ws;
    UI.closeSessions();
    const page = U.$('#view-harness');
    page.classList.add('is-open');
    page.setAttribute('aria-hidden', 'false');
    U.setPage('harness');
    C.applyBackground('harness');
    $('#chat-empty').style.display = $('#messages').children.length ? 'none' : '';
    $('#harness-sub').textContent = 'DEEPSEEK · ' + ws;
    setTimeout(function () { $('#composer').focus(); }, 320);
    try {
      const ok = await B.ensureWorkspace(ws);
      if (ok) {
        const el = $('#env-workspace');
        if (el) el.textContent = ws;
      }
    } catch (e) {
      U.toast('工作区创建失败：' + e.message, 'err', 3200);
    }
    if (global.DSH.agent) global.DSH.agent.resume();
  };

  UI.openTerminal = async function () {
    const page = U.$('#view-terminal');
    page.classList.add('is-open');
    page.setAttribute('aria-hidden', 'false');
    U.setPage('terminal');
    $('#term-sub').textContent = 'root@android · ' + C.get('workspace', '/sdcard/dsh');
    if (global.DSH.terminal) global.DSH.terminal.resume();
    setTimeout(function () { $('#term-input').focus(); }, 260);
  };

  UI.close = function (name) {
    if (!name) return;
    UI.closeSessions();
    const page = U.$('#view-' + name);
    if (page) {
      page.classList.remove('is-open');
      page.setAttribute('aria-hidden', 'true');
    }
    U.setPage('home');
    UI.navigate('home');
  };

  UI.applySettings = function () {
    if (!C.loaded) return;
    const permNames = { full: '完全权限', workspace: '仅工作区', readonly: '只读', ask: '每次询问' };
    const ws = C.get('workspace', '/sdcard/dsh');
    B.workspace = ws;
    ['#home-workspace', '#env-workspace'].forEach(function (s) {
      const el = $(s); if (el) el.textContent = ws;
    });
    const hm = $('#home-model'); if (hm) hm.textContent = C.get('model', 'deepseek-flash');
    const hp = $('#home-permission'); if (hp) hp.textContent = permNames[C.get('permission', 'full')] || '完全权限';
    const cm = $('#composer-mode'); if (cm) cm.textContent = (permNames[C.get('permission', 'full')] || '完全权限') + ' · root';
    const chatModel = $('#chat-model');
    if (chatModel) {
      const model = C.get('model', 'deepseek-flash');
      if (!Array.prototype.some.call(chatModel.options, function (o) { return o.value === model; })) {
        const o = document.createElement('option'); o.value = model; o.textContent = model;
        chatModel.appendChild(o);
      }
      chatModel.value = model;
      chatModel.disabled = !!global.DSH.agent && global.DSH.agent.running;
    }
    const chatEffort = $('#chat-effort');
    if (chatEffort) {
      chatEffort.value = C.get('effort', 'auto');
      chatEffort.disabled = !!global.DSH.agent && global.DSH.agent.running;
    }
    const effortSel = $('#effort-select');
    if (effortSel) effortSel.value = C.get('effort', 'auto');
    const hs = $('#harness-sub'); if (hs) hs.textContent = 'DEEPSEEK · ' + ws;
    UI.applyAccount();
    const wi = $('#workspace-input');
    if (wi && document.activeElement !== wi) wi.value = ws;
    const key = $('#api-key');
    if (key && document.activeElement !== key) key.value = C.get('apiKey', '');
    const bu = $('#base-url');
    if (bu && document.activeElement !== bu) bu.value = C.get('baseUrl', 'https://api.deepseek.com');
    const ms = $('#model-select');
    if (ms) {
      const model = C.get('model', 'deepseek-flash');
      if (!Array.prototype.some.call(ms.options, function (o) { return o.value === model; })) {
        const o = document.createElement('option');
        o.value = model; o.textContent = model;
        ms.appendChild(o);
      }
      ms.value = model;
    }
    U.$$('#perm-grid .perm-option').forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-perm') === C.get('permission', 'full'));
    });
    const os = $('#overlay-switch');
    if (os) { os.classList.toggle('is-on', !!C.get('overlay', true)); os.setAttribute('aria-checked', C.get('overlay', true) ? 'true' : 'false'); }
    const rs = $('#return-switch');
    if (rs) { rs.classList.toggle('is-on', !!C.get('autoReturn', true)); rs.setAttribute('aria-checked', C.get('autoReturn', true) ? 'true' : 'false'); }
    UI.applyAccount();
    const mgr = $('#manager-name'); if (mgr) mgr.textContent = B.manager || 'ROOT';
    const rb = $('#root-badge'); if (rb) rb.textContent = B.root ? 'ROOT' : 'PREVIEW';
    const fm = $('#foot-mode'); if (fm) fm.textContent = B.native ? 'COMPANION APP' : (B.root ? 'ROOT MANAGER' : 'BROWSER PREVIEW');
    const sb = $('#set-bridge');
    if (sb) sb.textContent = B.root ? (B.mode.toUpperCase() + ' · uid 0') : '未连接（预览模式）';
    const sm = $('#set-module'); if (sm) sm.textContent = B.moduleDir;
  };

  UI.applyAccount = function () {
    const acc = C.get('account', {}) || {};
    const key = C.get('apiKey', '');
    const signed = !!(key && acc.verified);
    const avatar = $('#account-avatar');
    const title = $('#account-title');
    const desc = $('#account-desc');
    const pill = $('#account-pill');
    const env = $('#env-account');
    const bal = $('#account-balance');
    if (avatar) avatar.textContent = signed ? 'DS' : 'DS';
    if (title) title.textContent = signed ? ('已登录 · ' + (acc.label || 'DeepSeek')) : (key ? 'API Key 未验证' : '未登录 DeepSeek');
    if (desc) {
      desc.textContent = signed
        ? ('余额 ' + (acc.balance || '—') + ' · ' + C.get('model', 'deepseek-flash'))
        : (key ? '点击“保存并验证”检查 Key 是否有效' : '填写 API Key 后即可开始对话');
    }
    if (bal) bal.textContent = signed ? (acc.balance || '—') : '—';
    if (pill) {
      pill.textContent = signed ? '已连接' : (key ? '待验证' : '未连接');
      pill.classList.toggle('ok', signed);
    }
    if (env) {
      env.textContent = signed ? ('已登录 · ' + (acc.label || 'DeepSeek')) : (key ? '未验证' : '未登录');
      env.classList.toggle('ok', signed);
    }
  };

  UI.setAccount = function (info) {
    C.set('account', info || { label: '', verified: false, balance: '' }, true);
    UI.applyAccount();
  };

  UI.setModelOptions = function (models, current) {
    const list = Array.from(new Set((models || []).concat(['deepseek-flash', 'deepseek-v4-pro'])));
    ['#model-select', '#chat-model'].forEach(function (sel) {
      const el = $(sel);
      if (!el) return;
      el.innerHTML = '';
      list.forEach(function (m) {
        const o = document.createElement('option');
        o.value = m; o.textContent = m;
        el.appendChild(o);
      });
      el.value = list.indexOf(current) >= 0 ? current : list[0];
    });
  };

  UI.renderSessions = function (list, activeId) {
    const box = $('#session-list');
    if (!box) return;
    const items = list || [];
    if (!items.length) {
      box.innerHTML = '<div class="session-empty">还没有对话</div>';
      return;
    }
    box.innerHTML = items.map(function (s) {
      const active = s.id === activeId;
      const n = (s.messages || []).length;
      return '<div class="session-row' + (active ? ' is-active' : '') + '" data-session="' + U.escapeHtml(s.id) + '">' +
        '<div class="session-main"><b>' + U.escapeHtml(s.title || '新对话') + '</b>' +
        '<small>' + U.timeAgo(s.updated) + ' · ' + n + ' 条</small></div>' +
        '<button class="session-del" data-del-session="' + U.escapeHtml(s.id) + '" aria-label="删除">×</button>' +
        '</div>';
    }).join('');
  };

  UI.openSessions = function () {
    UI.sessionOpen = true;
    const d = $('#session-drawer');
    const b = $('#session-backdrop');
    if (d) { d.hidden = false; d.setAttribute('aria-hidden', 'false'); d.classList.add('open'); }
    if (b) b.hidden = false;
    if (global.DSH.agent) UI.renderSessions(global.DSH.agent.sessions, global.DSH.agent.activeId);
  };

  UI.closeSessions = function () {
    UI.sessionOpen = false;
    const d = $('#session-drawer');
    const b = $('#session-backdrop');
    if (d) { d.classList.remove('open'); d.hidden = true; d.setAttribute('aria-hidden', 'true'); }
    if (b) b.hidden = true;
  };

  UI.toast = U.toast;

  UI.addUser = function (text) {
    $('#chat-empty').style.display = 'none';
    const el = document.createElement('div');
    el.className = 'msg user';
    el.innerHTML = '<div class="msg-body"><div class="msg-name">你</div><div class="bubble">' +
      MD.render(text) + '</div></div>';
    $('#messages').appendChild(el);
    UI.scrollChat();
    return el;
  };

  UI.addAssistant = function () {
    $('#chat-empty').style.display = 'none';
    const el = document.createElement('div');
    el.className = 'msg assistant';
    el.innerHTML = '<div class="msg-avatar">DS</div><div class="msg-body">' +
      '<div class="msg-name">DEEPSEEK</div><div class="bubble"><span class="stream-cursor"></span></div></div>';
    $('#messages').appendChild(el);
    const bubble = el.querySelector('.bubble');
    let text = '';
    let reasoning = '';
    const api = {
      el: el,
      append: function (d) {
        text += d;
        bubble.innerHTML = MD.render(text) + '<span class="stream-cursor"></span>';
        UI.scrollChat(true);
      },
      set: function (d) {
        text = d;
        bubble.innerHTML = MD.render(text) + '<span class="stream-cursor"></span>';
        UI.scrollChat(true);
      },
      reasoning: function (d) {
        reasoning += d;
        let box = bubble.querySelector('.thinking');
        if (!box) {
          box = document.createElement('details');
          box.className = 'thinking';
          box.open = false;
          box.innerHTML = '<summary>思考过程</summary><div class="think-body"></div>';
          bubble.insertBefore(box, bubble.firstChild);
        }
        box.querySelector('.think-body').textContent = reasoning.slice(-4000);
      },
      done: function (finalText) {
        text = finalText == null ? text : finalText;
        bubble.innerHTML = text ? MD.render(text) : '<span class="muted">（无文字回复）</span>';
        UI.scrollChat(true);
        UI.bindCodeCopy();
      },
      hide: function () {
        el.style.display = 'none';
        UI.scrollChat(true);
      },
      fail: function (msg) {
        el.classList.add('error');
        bubble.innerHTML = U.escapeHtml(msg);
        UI.scrollChat(true);
      },
      text: function () { return text; }
    };
    return api;
  };

  UI.addTool = function (name, summary, state) {
    const el = document.createElement('div');
    el.className = 'msg assistant tool-msg';
    el.innerHTML =
      '<div class="msg-avatar">DS</div><div class="msg-body"><div class="tool-card">' +
      '<div class="tool-head"><div class="tool-ic">&gt;_</div><div class="tool-meta"><b>' +
      U.escapeHtml(global.DSH.tools.displayName(name)) + '</b><small>' + U.escapeHtml(summary || '') +
      '</small></div><span class="tool-state">' + U.escapeHtml(state || '运行中') + '</span></div>' +
      '<details class="tool-body"><summary>查看输出</summary><pre class="tool-output"></pre></details>' +
      '</div></div>';
    $('#messages').appendChild(el);
    UI.scrollChat(true);
    return {
      el: el,
      update: function (ok, output, screenshot) {
        const st = el.querySelector('.tool-state');
        st.textContent = ok ? '完成' : '失败';
        st.classList.add(ok ? 'ok' : 'err');
        const pre = el.querySelector('.tool-output');
        pre.textContent = String(output || '').slice(0, 30000);
        if (screenshot) {
          const img = document.createElement('img');
          img.className = 'tool-image';
          img.src = 'data:image/png;base64,' + screenshot;
          el.querySelector('.tool-body').appendChild(img);
        }
        UI.scrollChat(true);
      }
    };
  };

  UI.bindCodeCopy = function () {};

  UI.scrollChat = function (smooth) {
    U.scrollBottom($('#chat-scroll'), smooth);
  };

  UI.clearChat = function () {
    $('#messages').innerHTML = '';
    $('#chat-empty').style.display = '';
    U.scrollBottom($('#chat-scroll'));
  };

  UI.setBusy = function (busy) {
    const send = $('#send-btn');
    const stop = $('#stop-btn');
    const ta = $('#composer');
    if (send) send.hidden = busy;
    if (stop) stop.hidden = !busy;
    if (ta) ta.disabled = busy;
    ['#chat-model', '#chat-effort'].forEach(function (sel) {
      const el = $(sel); if (el) el.disabled = !!busy;
    });
    try { B.keepAlive(!!busy); } catch (e) {}
  };

  UI.showCommand = function (title, text, system) {
    const box = $('#cmd-overlay');
    if (!box) return;
    if (!cmdVisible) {
      cmdVisible = true;
      cmdStarted = Date.now();
      lastOverlayPush = 0;
    }
    clearTimeout(cmdHideTimer);
    cmdHideTimer = null;
    const alreadySystem = cmdSystem;
    if (system) cmdSystem = true;
    box.classList.add('show');
    box.classList.remove('done');
    $('#cmd-title').textContent = title || '正在执行';
    $('#cmd-text').textContent = text || '';
    if (!cmdTimer) {
      cmdTimer = setInterval(function () {
        $('#cmd-time').textContent = U.fmtDuration(Date.now() - cmdStarted);
      }, 500);
    }
    $('#cmd-time').textContent = U.fmtDuration(Date.now() - cmdStarted);
    // One system overlay per turn: show once, then update in place. This is
    // what stops the top banner from flickering between tool calls.
    if (cmdSystem && C.get('overlay', true)) {
      const now = Date.now();
      if (now - lastOverlayPush > 900) {
        lastOverlayPush = now;
        const conv = UI.lastConversation();
        const payload = (conv ? conv + '\n' : '') + (text || '');
        B.overlay(alreadySystem ? 'update' : 'show', title || 'DEEPSEEK HARNESS', payload).catch(function () {});
      }
    }
  };

  UI.updateCommand = function (title, text) {
    const box = $('#cmd-overlay');
    if (!box || !cmdVisible) { UI.showCommand(title, text, cmdSystem); return; }
    if (title) $('#cmd-title').textContent = title;
    if (text) $('#cmd-text').textContent = text;
    if (cmdSystem && C.get('overlay', true)) {
      const now = Date.now();
      if (now - lastOverlayPush > 900) {
        lastOverlayPush = now;
        const conv = UI.lastConversation();
        B.overlay('update', title || 'DEEPSEEK HARNESS', (conv ? conv + '\n' : '') + (text || '')).catch(function () {});
      }
    }
  };

  UI.hideCommand = function (done) {
    const box = $('#cmd-overlay');
    if (!box) return;
    cmdVisible = false;
    clearInterval(cmdTimer);
    clearTimeout(cmdHideTimer);
    cmdTimer = null;
    const hadSystem = cmdSystem;
    cmdSystem = false;
    if (done) {
      box.classList.add('done');
      $('#cmd-title').textContent = done === true ? '已完成' : String(done);
      cmdHideTimer = setTimeout(function () {
        box.classList.remove('show');
        box.classList.remove('done');
      }, 650);
    } else {
      box.classList.remove('show');
      box.classList.remove('done');
    }
    // Always clear the native banner. Leaving it up when a previous non-system
    // call reset cmdSystem is what made it get stuck on screen.
    if (hadSystem || B.native) B.overlay('hide').catch(function () {});
  };

  UI.lastConversation = function () {
    if (!global.DSH.agent) return '';
    const msgs = global.DSH.agent.messages || [];
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.role === 'user' && m.content) return '你：' + MD.plain(m.content).slice(0, 80);
      if (m.role === 'assistant' && m.content) return 'DS：' + MD.plain(m.content).slice(0, 80);
    }
    return '';
  };

  UI.showBoot = function () {
    const b = $('#boot-screen');
    if (b) b.classList.remove('hide');
  };

  UI.hideBoot = function () {
    const b = $('#boot-screen');
    if (!b) return;
    b.classList.add('hide');
    setTimeout(function () { b.style.display = 'none'; }, 500);
  };

  UI.fillEnv = async function () {
    try {
      const d = await B.deviceInfo();
      const ed = $('#env-device'); if (ed) ed.textContent = d.model + ' · Android ' + d.android;
      const em = $('#env-manager'); if (em) em.textContent = B.manager + (B.root ? ' · root' : ' · 无 root');
      const ea = $('#set-android'); if (ea) ea.textContent = 'Android ' + d.android + ' (SDK ' + d.sdk + ')';
      const ec = $('#set-companion');
      if (ec) {
        const inst = await B.companionInstalled();
        ec.textContent = inst ? '已安装' : '未安装';
        ec.classList.toggle('ok', inst);
      }
      const eo = $('#set-overlay-perm');
      if (eo) {
        const granted = await B.overlayGranted();
        eo.textContent = granted === true ? '已授权' : granted === false ? '未授权' : '在伴侣内授权';
        eo.classList.toggle('ok', granted === true);
      }
      const envl = $('#env-line');
      if (envl) envl.textContent = B.root ? 'ROOT READY' : 'PREVIEW';
    } catch (e) {
      const em = $('#env-manager'); if (em) em.textContent = '检测失败';
    }
  };

  global.DSH.ui = UI;
})(window);
