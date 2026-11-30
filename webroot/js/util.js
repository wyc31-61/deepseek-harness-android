/* global window, document */
(function (global) {
  'use strict';

  const U = {};

  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  U.escapeHtml = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.shq = function (s) {
    return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'";
  };

  U.uuid = function () {
    return 'dsh_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
  };

  U.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  U.debounce = function (fn, ms) {
    let t;
    return function () {
      const args = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, args); }, ms);
    };
  };

  U.clamp = function (n, a, b) { return Math.max(a, Math.min(b, n)); };

  U.fmtBytes = function (n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / 1024 / 1024).toFixed(1) + ' MB';
    return (n / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  };

  U.fmtDuration = function (ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(s / 60);
    return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  };

  U.timeAgo = function (ts) {
    const d = Date.now() - Number(ts || 0);
    if (d < 60000) return '刚刚';
    if (d < 3600000) return Math.floor(d / 60000) + ' 分钟前';
    if (d < 86400000) return Math.floor(d / 3600000) + ' 小时前';
    return Math.floor(d / 86400000) + ' 天前';
  };

  U.parseJSON = function (s, fallback) {
    try { return JSON.parse(s); } catch (e) { return fallback; }
  };

  U.b64encode = function (str) {
    const bytes = new TextEncoder().encode(String(str));
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  };

  U.b64decode = function (b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    try { return new TextDecoder('utf-8', { fatal: false }).decode(bytes); }
    catch (e) { return bin; }
  };

  U.b64ToBytes = function (b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  };

  U.storage = {
    get: function (k, fb) {
      try { const v = localStorage.getItem(k); return v == null ? fb : v; } catch (e) { return fb; }
    },
    set: function (k, v) {
      try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
    },
    remove: function (k) { try { localStorage.removeItem(k); } catch (e) {} },
    json: function (k, fb) {
      const v = U.storage.get(k, null);
      if (v == null) return fb;
      return U.parseJSON(v, fb);
    },
    setJson: function (k, v) { return U.storage.set(k, JSON.stringify(v)); }
  };

  U.copy = function (obj) { return JSON.parse(JSON.stringify(obj)); };

  U.escapeRegExp = function (s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };

  U.loadImage = function (file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('请选择图片文件')); return; }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () {
        try {
          let w = img.naturalWidth, h = img.naturalHeight;
          const max = maxSide || 1600;
          if (Math.max(w, h) > max) {
            const k = max / Math.max(w, h);
            w = Math.round(w * k); h = Math.round(h * k);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const data = canvas.toDataURL('image/jpeg', quality || 0.8);
          URL.revokeObjectURL(url);
          resolve({ dataUrl: data, b64: data.split(',')[1], width: w, height: h });
        } catch (e) { URL.revokeObjectURL(url); reject(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
      img.src = url;
    });
  };

  U.scrollBottom = function (el, smooth) {
    if (!el) return;
    try { el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' }); }
    catch (e) { el.scrollTop = el.scrollHeight; }
  };

  U.autoGrow = function (ta, max) {
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, max || 120) + 'px';
  };

  U.toast = function (msg, type, ms) {
    const t = U.$('#toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast show' + (type ? ' ' + type : '');
    clearTimeout(U.toast._t);
    U.toast._t = setTimeout(function () { t.className = 'toast'; }, ms || 2200);
  };

  U.confirm = function (title, text, okText, cancelText) {
    return new Promise(function (resolve) {
      const modal = U.$('#modal');
      U.$('#modal-title').textContent = title || '确认';
      U.$('#modal-text').textContent = text || '';
      U.$('#modal-ok').textContent = okText || '允许';
      U.$('#modal-cancel').textContent = cancelText || '取消';
      modal.hidden = false;
      function done(v) {
        modal.hidden = true;
        U.$('#modal-ok').removeEventListener('click', ok);
        U.$('#modal-cancel').removeEventListener('click', cancel);
        modal.removeEventListener('click', backdrop);
        resolve(v);
      }
      function ok() { done(true); }
      function cancel() { done(false); }
      function backdrop(e) { if (e.target === modal) done(false); }
      U.$('#modal-ok').addEventListener('click', ok);
      U.$('#modal-cancel').addEventListener('click', cancel);
      modal.addEventListener('click', backdrop);
    });
  };

  U.setPage = function (page) {
    document.body.setAttribute('data-page', page);
    U.$$('.bg-layer').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-bg') === page);
    });
  };

  U.escapeShellPath = function (p) { return U.shq(p); };

  global.DSH = global.DSH || {};
  global.DSH.util = U;
})(window);
