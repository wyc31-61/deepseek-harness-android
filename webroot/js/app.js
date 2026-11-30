/* global window, document, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;
  const UI = global.DSH.ui;
  const A = global.DSH.agent;
  const T = global.DSH.terminal;
  const S = global.DSH.settings;
  const attachments = [];

  function renderAttachments() {
    const box = U.$('#attach-list');
    if (!box) return;
    box.hidden = attachments.length === 0;
    box.innerHTML = attachments.map(function (f, i) {
      return '<span class="attach-chip"><span>' + U.escapeHtml(f.name) + '</span>' +
        '<button type="button" data-remove-attach="' + i + '" aria-label="移除">×</button></span>';
    }).join('');
  }

  function addFiles(files) {
    Array.prototype.forEach.call(files || [], function (file) {
      if (attachments.length >= 5) { U.toast('最多附加 5 个文件', 'err'); return; }
      if (file.size > 1024 * 1024) { U.toast(file.name + ' 超过 1MB，已跳过', 'err'); return; }
      if (/^image\//.test(file.type)) { U.toast('暂不支持图片附件，请用“读文件”工具或截图', 'err'); return; }
      const reader = new FileReader();
      reader.onload = function () {
        const text = String(reader.result || '');
        attachments.push({ name: file.name, text: text.slice(0, 20000) });
        renderAttachments();
      };
      reader.readAsText(file);
    });
  }

  async function boot() {
    try {
      await B.init();
      await C.load();
      B.workspace = C.get('workspace', '/sdcard/dsh');
      UI.init();
      S.init();
      T.init();
      A.init();
      UI.applySettings();
      UI.applyAccount();
      C.applyAllBackgrounds().then(function () { S.refreshThumbs(); });
      await UI.fillEnv();
      if (B.root) {
        try { await B.ensureWorkspace(B.workspace); } catch (e) {}
      }
      bindComposer();
      bindGlobal();
      const appEl = document.getElementById('app');
      if (appEl) appEl.hidden = false;
      UI.hideBoot();
      if (!B.root) {
        U.toast('未检测到 root 桥接，当前为预览模式', 'err', 4200);
      }
      const ver = document.querySelectorAll('[data-version]');
      ver.forEach(function (v) { v.textContent = '1.1.0'; });
    } catch (e) {
      console.error(e);
      const appEl = document.getElementById('app');
      if (appEl) appEl.hidden = false;
      UI.hideBoot();
      U.toast('启动失败：' + (e.message || e), 'err', 5000);
    }
  }

  function bindComposer() {
    const ta = U.$('#composer');
    const send = U.$('#send-btn');
    const stop = U.$('#stop-btn');
    if (ta) {
      ta.addEventListener('input', function () { U.autoGrow(ta, 120); });
      ta.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          e.preventDefault();
          submit();
        }
      });
    }
    if (send) send.addEventListener('click', submit);
    if (stop) stop.addEventListener('click', function () { A.stop(); });
    const attachBtn = U.$('#attach-btn');
    const attachInput = U.$('#attach-input');
    if (attachBtn && attachInput) {
      attachBtn.addEventListener('click', function () { attachInput.click(); });
      attachInput.addEventListener('change', function () {
        addFiles(attachInput.files);
        attachInput.value = '';
      });
    }
    const attachList = U.$('#attach-list');
    if (attachList) attachList.addEventListener('click', function (e) {
      const btn = e.target.closest && e.target.closest('[data-remove-attach]');
      if (!btn) return;
      attachments.splice(Number(btn.getAttribute('data-remove-attach')), 1);
      renderAttachments();
    });
    U.$$('[data-suggest]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (ta) { ta.value = b.getAttribute('data-suggest'); U.autoGrow(ta, 120); }
        submit();
      });
    });
  }

  function submit() {
    const ta = U.$('#composer');
    if (!ta) return;
    let text = ta.value.trim();
    if (!text && attachments.length) text = '请查看附件。';
    if (!text) return;
    if (attachments.length) {
      text += '\n\n' + attachments.map(function (f) {
        return '--- 附件：' + f.name + ' ---\n' + f.text + '\n--- 附件结束 ---';
      }).join('\n\n');
      attachments.length = 0;
      renderAttachments();
    }
    ta.value = '';
    U.autoGrow(ta, 120);
    A.send(text);
  }

  function bindGlobal() {
    const nc = U.$('#new-chat');
    if (nc) nc.addEventListener('click', async function () {
      if (A.messages.length) {
        const ok = await U.confirm('开始新对话？', '当前对话会保留在历史里，工作区文件不会删除。', '新对话', '取消');
        if (!ok) return;
      }
      A.newChat();
      UI.closeSessions();
      U.toast('已开始新对话', 'ok');
    });

    const hs = U.$('#harness-settings');
    if (hs) hs.addEventListener('click', function () {
      UI.openSettings('harness');
    });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        UI.fillEnv();
        if (!A.running) UI.hideCommand();
      } else {
        A.save();
      }
    });

    window.addEventListener('pagehide', function () { A.save(); });
    window.addEventListener('error', function (e) {
      if (e && e.message) console.error('[DSH]', e.message);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
