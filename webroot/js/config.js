/* global window, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;

  const DEFAULTS = {
    version: 1,
    apiKey: '',
    model: 'deepseek-flash',
    effort: 'auto',
    theme: 'dark',
    baseUrl: 'https://api.deepseek.com',
    permission: 'full',
    workspace: '/sdcard/dsh',
    overlay: true,
    autoReturn: true,
    backgrounds: { home: false, settings: false, harness: false },
    account: { label: '', verified: false, balance: '' },
    overlayHeight: 0
  };

  const C = {
    path: '/data/adb/dsh/config.json',
    bgDir: '/data/adb/dsh/backgrounds',
    data: U.copy(DEFAULTS),
    loaded: false,
    _saveTimer: null,
    _saving: Promise.resolve(),
    listeners: []
  };

  function merge(base, extra) {
    const out = U.copy(base);
    if (!extra || typeof extra !== 'object') return out;
    Object.keys(extra).forEach(function (k) {
      if (k === 'backgrounds' || k === 'account') {
        out[k] = Object.assign({}, out[k], extra[k] || {});
      } else if (extra[k] !== undefined) {
        out[k] = extra[k];
      }
    });
    return out;
  }

  C.on = function (fn) { C.listeners.push(fn); };
  C.emit = function (what) {
    C.listeners.forEach(function (fn) { try { fn(C.data, what); } catch (e) {} });
  };

  C.load = async function () {
    if (C.loaded) return C.data;
    let raw = null;
    if (B.root) {
      try {
        if (await B.exists(C.path)) raw = await B.readText(C.path);
      } catch (e) { raw = null; }
    }
    if (!raw && !B.root) raw = U.storage.get('dsh.config', null);
    C.data = merge(DEFAULTS, U.parseJSON(raw, null));
    if (!/^\//.test(String(C.data.workspace || ''))) C.data.workspace = DEFAULTS.workspace;
    if (['full', 'workspace', 'readonly', 'ask'].indexOf(C.data.permission) < 0) C.data.permission = 'full';
    if (['auto', 'off', 'low', 'high', 'max'].indexOf(C.data.effort) < 0) C.data.effort = 'auto';
    if (['dark', 'light'].indexOf(C.data.theme) < 0) C.data.theme = 'dark';
    // The old V3.2 aliases were retired by DeepSeek on 2026-07-24. Both were
    // routed to V4-Flash before retirement, so migrate them forward.
    if (C.data.model === 'deepseek-chat' || C.data.model === 'deepseek-reasoner') {
      C.data.model = 'deepseek-flash';
    }
    C.loaded = true;
    C.applyTheme();
    C.applyStatic();
    return C.data;
  };

  C.save = function (immediate) {
    if (C._saveTimer) { clearTimeout(C._saveTimer); C._saveTimer = null; }
    if (immediate) return C._flush();
    C._saveTimer = setTimeout(function () { C._saveTimer = null; C._flush(); }, 450);
    return Promise.resolve();
  };

  C._flush = function () {
    const snapshot = JSON.stringify(C.data, null, 2);
    C._saving = C._saving.then(async function () {
      if (B.root) {
        try {
          await B.exec('mkdir -p ' + U.shq(C.bgDir) + ' && chmod 700 /data/adb/dsh', { timeout: 10000 });
          await B.writeText(C.path, snapshot);
          await B.exec('chmod 600 ' + U.shq(C.path), { timeout: 5000 });
        } catch (e) {
          // Never fall back to WebView localStorage on a rooted device: that
          // would put the API key outside the root-only config file.
          const st = U.$('#save-state');
          if (st) st.textContent = '保存失败';
          throw e;
        }
      } else {
        U.storage.set('dsh.config', snapshot);
      }
      const st = U.$('#save-state');
      if (st) {
        st.textContent = '已保存';
        st.classList.add('saved');
        clearTimeout(C._savedTimer);
        C._savedTimer = setTimeout(function () { st.classList.remove('saved'); }, 900);
      }
      C.emit('save');
    }).catch(function () {});
    return C._saving;
  };

  C.set = function (key, value, immediate) {
    const parts = key.split('.');
    let obj = C.data;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!obj[parts[i]] || typeof obj[parts[i]] !== 'object') obj[parts[i]] = {};
      obj = obj[parts[i]];
    }
    obj[parts[parts.length - 1]] = value;
    if (key === 'theme') C.applyTheme();
    C.applyStatic();
    C.save(immediate);
    C.emit(key);
  };

  C.get = function (key, fb) {
    const parts = key.split('.');
    let obj = C.data;
    for (let i = 0; i < parts.length; i++) {
      if (obj == null) return fb;
      obj = obj[parts[i]];
    }
    return obj == null ? fb : obj;
  };

  C.applyTheme = function () {
    const mode = C.data.theme === 'light' ? 'light' : 'dark';
    const root = document.documentElement;
    root.dataset.theme = mode;
    root.style.colorScheme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', mode === 'light' ? '#f3f6fb' : '#070b12');
    if (B && B.setSystemTheme) {
      try { B.setSystemTheme(mode); } catch (e) {}
    }
    const grid = document.getElementById('theme-grid');
    if (grid) {
      U.$$('[data-theme-choice]', grid).forEach(function (btn) {
        btn.classList.toggle('is-active', btn.getAttribute('data-theme-choice') === mode);
        btn.setAttribute('aria-pressed', btn.classList.contains('is-active') ? 'true' : 'false');
      });
    }
  };

  C.applyStatic = function () {
    if (global.DSH.ui && global.DSH.ui.applySettings) {
      try { global.DSH.ui.applySettings(); } catch (e) {}
    }
  };

  C.bgPath = function (slot) { return C.bgDir + '/' + slot + '.jpg'; };

  C.applyBackground = async function (slot) {
    const layer = document.querySelector('.bg-layer[data-bg="' + slot + '"]');
    if (!layer) return;
    if (!C.get('backgrounds.' + slot, false)) {
      layer.style.backgroundImage = '';
      layer.classList.remove('has-image');
      layer.classList.remove('on');
      document.body.classList.remove('has-bg-' + slot);
      return;
    }
    try {
      let dataUrl = null;
      if (B.root) {
        const b64 = await B.readBase64(C.bgPath(slot));
        dataUrl = 'data:image/jpeg;base64,' + b64;
      } else {
        dataUrl = U.storage.get('dsh.bg.' + slot, null);
      }
      if (!dataUrl) throw new Error('empty');
      layer.style.backgroundImage = 'url("' + dataUrl + '")';
      layer.classList.add('has-image');
      layer.classList.add('on');
      document.body.classList.add('has-bg-' + slot);
    } catch (e) {
      layer.style.backgroundImage = '';
      layer.classList.remove('has-image');
      layer.classList.remove('on');
      document.body.classList.remove('has-bg-' + slot);
    }
  };

  C.applyAllBackgrounds = async function () {
    await Promise.all(['home', 'settings', 'harness'].map(function (s) { return C.applyBackground(s); }));
  };

  C.saveBackground = async function (slot, b64) {
    if (B.root) await B.writeBase64(C.bgPath(slot), b64);
    else U.storage.set('dsh.bg.' + slot, 'data:image/jpeg;base64,' + b64);
    C.set('backgrounds.' + slot, true, true);
    await C.applyBackground(slot);
  };

  C.clearBackground = async function (slot) {
    if (B.root) {
      try { await B.remove(C.bgPath(slot)); } catch (e) {}
    } else {
      U.storage.remove('dsh.bg.' + slot);
    }
    C.set('backgrounds.' + slot, false, true);
    await C.applyBackground(slot);
  };

  C.resetWorkspace = function () {
    C.set('workspace', '/sdcard/dsh', true);
  };

  global.DSH.config = C;
})(window);
