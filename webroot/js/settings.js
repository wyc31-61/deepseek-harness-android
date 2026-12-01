/* global window, document, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;
  const API = global.DSH.api;
  const UI = global.DSH.ui;

  const S = {};

  function $(s) { return U.$(s); }

  function hint(text, cls) {
    const el = $('#verify-hint');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'hint' + (cls ? ' ' + cls : '');
  }

  S.init = function () {
    const key = $('#api-key');
    const toggle = $('#toggle-key');
    if (key && toggle) {
      toggle.addEventListener('click', function () {
        const show = !key.classList.contains('show-secret');
        key.classList.toggle('show-secret', show);
        toggle.textContent = show ? '隐藏' : '显示';
      });
    }

    const paste = $('#paste-key');
    if (paste && key) paste.addEventListener('click', async function () {
      try {
        let text = B.readClipboard();
        if (!text) {
          try { text = await navigator.clipboard.readText(); } catch (ignored) {}
        }
        if (!text) throw new Error('剪贴板为空');
        key.value = text.trim();
        C.set('apiKey', key.value, true);
        UI.applyAccount();
        hint('已从剪贴板粘贴', 'ok');
      } catch (e) {
        key.focus();
        if (key.setSelectionRange) key.setSelectionRange(key.value.length, key.value.length);
        U.toast(e && e.message === '剪贴板为空' ? '剪贴板是空的' : '无法直接读取剪贴板，请长按输入框选择“粘贴”', 'err', 3600);
      }
    });

    if (key) {
      key.addEventListener('input', U.debounce(function () {
        C.set('apiKey', key.value.trim(), true);
        UI.applyAccount();
        hint('');
      }, 500));
      key.addEventListener('change', function () {
        C.set('apiKey', key.value.trim(), true);
        UI.applyAccount();
      });
    }

    const model = $('#model-select');
    if (model) model.addEventListener('change', function () {
      C.set('model', model.value, true);
      UI.applySettings();
    });

    const effort = $('#effort-select');
    if (effort) effort.addEventListener('change', function () {
      C.set('effort', effort.value, true);
      UI.applySettings();
      U.toast('思考等级：' + effort.options[effort.selectedIndex].textContent, 'ok');
    });

    const refreshBalance = $('#refresh-balance');
    if (refreshBalance) refreshBalance.addEventListener('click', function () { S.refreshBalance(refreshBalance); });

    U.$$('[data-theme-choice]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        C.set('theme', btn.getAttribute('data-theme-choice'), true);
        C.applyTheme();
      });
    });

    const baseUrl = $('#base-url');
    if (baseUrl) {
      baseUrl.addEventListener('change', function () {
        let v = baseUrl.value.trim() || 'https://api.deepseek.com';
        v = v.replace(/\/+$/, '');
        baseUrl.value = v;
        C.set('baseUrl', v, true);
      });
    }

    const verify = $('#verify-account');
    if (verify) verify.addEventListener('click', S.verify);

    const clear = $('#clear-account');
    if (clear) clear.addEventListener('click', async function () {
      if (!(await U.confirm('清除账户？', '将删除保存在设备上的 API Key 和验证信息。', '清除', '取消'))) return;
      C.set('apiKey', '', true);
      C.set('account', { label: '', verified: false, balance: '' }, true);
      const k = $('#api-key'); if (k) k.value = '';
      UI.applyAccount();
      hint('已清除');
      U.toast('账户已清除', 'ok');
    });

    U.$$('#perm-grid .perm-option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        C.set('permission', btn.getAttribute('data-perm'), true);
        UI.applySettings();
        U.toast('权限已设为：' + btn.querySelector('b').textContent, 'ok');
      });
    });

    U.$$('.pick-bg').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const slot = btn.getAttribute('data-slot');
        const input = document.querySelector('input[data-file="' + slot + '"]');
        if (input) input.click();
      });
    });

    U.$$('input[data-file]').forEach(function (input) {
      input.addEventListener('change', async function () {
        const slot = input.getAttribute('data-file');
        const file = input.files && input.files[0];
        if (!file) return;
        try {
          U.toast('正在处理图片…');
          const img = await U.loadImage(file, 1600, 0.82);
          await C.saveBackground(slot, img.b64);
          S.refreshThumbs();
          U.toast('背景已保存（' + img.width + '×' + img.height + '）', 'ok', 2600);
        } catch (e) {
          U.toast(e.message || '图片保存失败', 'err');
        }
        input.value = '';
      });
    });

    U.$$('.clear-bg').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        const slot = btn.getAttribute('data-slot');
        await C.clearBackground(slot);
        S.refreshThumbs();
        U.toast('已恢复默认背景', 'ok');
      });
    });

    const ws = $('#workspace-input');
    if (ws) {
      ws.addEventListener('change', async function () {
        let v = ws.value.trim();
        if (!v) v = '/sdcard/dsh';
        if (v.charAt(0) !== '/') { U.toast('请填写绝对路径', 'err'); ws.value = C.get('workspace'); return; }
        C.set('workspace', v, true);
        B.workspace = v;
        UI.applySettings();
        try {
          await B.ensureWorkspace(v);
          U.toast('工作区已切换：' + v, 'ok');
        } catch (e) { U.toast('工作区初始化失败：' + e.message, 'err'); }
      });
    }

    const resetWs = $('#reset-workspace');
    if (resetWs) resetWs.addEventListener('click', function () {
      C.resetWorkspace();
      UI.applySettings();
      U.toast('已恢复默认工作区', 'ok');
    });

    const initWs = $('#init-workspace');
    if (initWs) initWs.addEventListener('click', async function () {
      try {
        const ok = await B.ensureWorkspace(C.get('workspace', '/sdcard/dsh'));
        U.toast(ok ? '工作区已就绪' : '没有 root，无法创建工作区', ok ? 'ok' : 'err');
      } catch (e) { U.toast('创建失败：' + e.message, 'err'); }
    });

    const overlay = $('#overlay-switch');
    if (overlay) overlay.addEventListener('click', function () {
      const v = !C.get('overlay', true);
      C.set('overlay', v, true);
      UI.applySettings();
      U.toast(v ? '已开启悬浮窗' : '已关闭悬浮窗', 'ok');
    });

    const ret = $('#return-switch');
    if (ret) ret.addEventListener('click', function () {
      const v = !C.get('autoReturn', true);
      C.set('autoReturn', v, true);
      UI.applySettings();
      U.toast(v ? '命令完成后将自动返回 Harness' : '已关闭自动返回', 'ok');
    });

    const install = $('#install-companion');
    if (install) install.addEventListener('click', async function () {
      install.disabled = true;
      install.textContent = '正在安装…';
      try {
        const res = await B.installCompanion();
        U.toast(res.ok ? '伴侣应用已安装' : ('安装失败：' + res.message), res.ok ? 'ok' : 'err', 3600);
        if (res.ok) {
          await UI.fillEnv();
          const open = await U.confirm('安装完成', '伴侣应用提供真正的系统悬浮窗，并能在手机操控结束后自动回到 Harness。现在打开？', '打开', '稍后');
          if (open) await B.openCompanion();
        }
      } catch (e) {
        U.toast('安装失败：' + e.message, 'err', 3600);
      } finally {
        install.disabled = false;
        install.textContent = '安装/打开悬浮窗伴侣';
      }
    });

    const grant = $('#grant-overlay');
    if (grant) grant.addEventListener('click', async function () {
      const ok = await B.requestOverlayPermission();
      U.toast(ok ? '已打开悬浮窗授权页，请允许「DSH 伴侣」显示在其他应用上层' : '无法打开授权页，请先在伴侣应用中操作', ok ? 'ok' : 'err', 3600);
      if (ok) setTimeout(function () { UI.fillEnv(); }, 1200);
    });

    S.refreshThumbs();
  };

  S.verify = async function () {
    const key = ($('#api-key') && $('#api-key').value.trim()) || '';
    if (!key) { hint('请先填写 API Key', 'err'); $('#api-key').focus(); return; }
    const base = ($('#base-url') && $('#base-url').value.trim()) || 'https://api.deepseek.com';
    C.set('apiKey', key, true);
    C.set('baseUrl', base.replace(/\/+$/, ''), true);
    const btn = $('#verify-account');
    btn.disabled = true;
    const old = btn.textContent;
    btn.textContent = '验证中…';
    hint('正在连接 DeepSeek…');
    try {
      const r = await API.verify(key);
      const models = r.models || [];
      if (models.length) {
        const current = C.get('model', 'deepseek-chat');
        const wanted = ['deepseek-chat', 'deepseek-reasoner'];
        const list = Array.from(new Set(wanted.concat(models)));
        UI.setModelOptions(list, list.indexOf(current) >= 0 ? current : (models[0] || current));
        C.set('model', ($('#model-select') && $('#model-select').value) || current, true);
      }
      let balanceText = '—';
      let label = 'API Key ····' + key.slice(-4);
      if (r.balance) {
        const b = r.balance;
        balanceText = (b.currency === 'CNY' ? '¥' : (b.currency === 'USD' ? '$' : (b.currency ? b.currency + ' ' : ''))) + b.total;
        if (b.available === false) balanceText += '（不可用）';
      }
      const acc = { label: label, verified: true, balance: balanceText };
      UI.setAccount(acc);
      if (r.balanceError) {
        hint('连接成功，但余额查询失败：' + r.balanceError, 'err');
        U.toast('账号已连接，余额暂时无法查询', 'ok', 3600);
      } else {
        hint('连接成功 · ' + (models.length ? models.length + ' 个模型' : '已验证') + ' · 余额 ' + balanceText, 'ok');
        U.toast('DeepSeek 账号已连接', 'ok');
      }
    } catch (e) {
      C.set('account', { label: '', verified: false, balance: '' }, true);
      UI.applyAccount();
      hint(e.message || '验证失败', 'err');
      U.toast(e.message || '验证失败', 'err', 4200);
    } finally {
      btn.disabled = false;
      btn.textContent = old;
    }
  };

  S.refreshBalance = async function (btn) {
    const key = C.get('apiKey', '');
    if (!key) { U.toast('请先填写 API Key', 'err'); return; }
    if (btn) { btn.disabled = true; btn.textContent = '查询中…'; }
    try {
      const b = await API.balance(key);
      const text = (b.currency === 'CNY' ? '¥' : (b.currency === 'USD' ? '$' : (b.currency ? b.currency + ' ' : ''))) + b.total + (b.available === false ? '（不可用）' : '');
      const acc = C.get('account', {}) || {};
      acc.balance = text;
      acc.verified = true;
      C.set('account', acc, true);
      UI.applyAccount();
      hint('余额：' + text + (b.topped != null ? ' · 赠送 ' + b.granted + ' / 充值 ' + b.topped : ''), 'ok');
      U.toast('余额已刷新', 'ok');
    } catch (e) {
      hint('余额查询失败：' + (e.message || e), 'err');
      U.toast('余额查询失败：' + (e.message || e), 'err', 3800);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '刷新'; }
    }
  };

  S.refreshThumbs = function () {
    ['home', 'settings', 'harness'].forEach(function (slot) {
      const row = document.querySelector('.bg-row[data-slot="' + slot + '"]');
      if (!row) return;
      const thumb = row.querySelector('.bg-thumb');
      const layer = document.querySelector('.bg-layer[data-bg="' + slot + '"]');
      const img = C.get('backgrounds.' + slot, false) && layer && layer.style.backgroundImage;
      if (thumb) {
        if (img) {
          thumb.style.backgroundImage = img;
          thumb.classList.add('has');
        } else {
          thumb.style.backgroundImage = '';
          thumb.classList.remove('has');
        }
      }
      const clear = row.querySelector('.clear-bg');
      if (clear) clear.disabled = !C.get('backgrounds.' + slot, false);
    });
  };

  S.apply = function () {
    UI.applySettings();
    S.refreshThumbs();
  };

  global.DSH.settings = S;
})(window);
