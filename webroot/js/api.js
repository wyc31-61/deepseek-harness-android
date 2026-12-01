/* global window, DSH, fetch, AbortController */
(function (global) {
  'use strict';
  const C = global.DSH.config;

  function base() {
    let b = String(C.get('baseUrl', 'https://api.deepseek.com') || '').trim();
    if (!b) b = 'https://api.deepseek.com';
    b = b.replace(/\/+$/, '');
    if (/\/chat\/completions$/.test(b)) b = b.replace(/\/chat\/completions$/, '');
    if (/\/v1$/.test(b)) return b;
    return b;
  }

  function headers(key) {
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + (key || C.get('apiKey', ''))
    };
  }

  function apiError(status, body) {
    let msg = '';
    try {
      const j = typeof body === 'string' ? JSON.parse(body) : body;
      msg = (j.error && (j.error.message || j.error.code)) || j.message || '';
    } catch (e) { msg = String(body || '').slice(0, 300); }
    if (status === 401) msg = 'API Key 无效或已过期。' + (msg ? '（' + msg + '）' : '');
    else if (status === 402) msg = '账户余额不足。' + (msg ? '（' + msg + '）' : '');
    else if (status === 429) msg = '请求太频繁，请稍后再试。' + (msg ? '（' + msg + '）' : '');
    else if (status >= 500) msg = 'DeepSeek 服务暂时不可用（' + status + '）。' + (msg ? '（' + msg + '）' : '');
    else msg = '请求失败（' + status + '）：' + (msg || '未知错误');
    return new Error(msg);
  }

  const API = {};

  API.headers = headers;

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  // Retry only the connection/setup phase. Once a streaming response has begun
  // we cannot replay it safely, so the caller surfaces a clear "继续" hint.
  async function fetchRetry(url, options, retries) {
    let last = null;
    const max = retries == null ? 2 : retries;
    for (let i = 0; i <= max; i++) {
      try {
        const r = await fetch(url, options);
        if (r.status === 429 || r.status >= 500) {
          last = r;
          if (i < max) { await sleep(600 + i * 900); continue; }
        }
        return r;
      } catch (e) {
        if (e && e.name === 'AbortError') throw e;
        last = e;
        if (i < max) { await sleep(600 + i * 900); continue; }
      }
    }
    if (last && last.status) return last;
    throw last || new Error('网络连接失败');
  }

  API.models = async function (key) {
    const r = await fetchRetry(base() + '/models', { headers: headers(key) });
    const text = await r.text();
    if (!r.ok) throw apiError(r.status, text);
    const j = JSON.parse(text);
    return (j.data || []).map(function (m) { return m.id; });
  };

  API.balance = async function (key) {
    const r = await fetchRetry(base() + '/user/balance', { headers: headers(key) }, 1);
    const text = await r.text();
    if (!r.ok) throw apiError(r.status, text);
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('余额接口返回了无法解析的内容'); }
    const infos = j.balance_infos || [];
    if (!infos.length) {
      return { available: j.is_available, currency: '', total: '0.00', granted: '', topped: '' };
    }
    const info = infos[0];
    return {
      available: j.is_available,
      currency: info.currency,
      total: info.total_balance,
      granted: info.granted_balance,
      topped: info.topped_up_balance
    };
  };

  API.verify = async function (key) {
    const models = await API.models(key);
    let balance = null;
    let balanceError = '';
    try { balance = await API.balance(key); }
    catch (e) { balanceError = e.message || String(e); }
    return { models: models, balance: balance, balanceError: balanceError };
  };

  function parseToolDelta(map, deltas) {
    deltas.forEach(function (d) {
      const idx = d.index == null ? 0 : d.index;
      if (!map[idx]) map[idx] = { id: '', type: 'function', function: { name: '', arguments: '' } };
      const slot = map[idx];
      if (d.id) slot.id = d.id;
      if (d.type) slot.type = d.type;
      if (d.function) {
        if (d.function.name) slot.function.name += d.function.name;
        if (d.function.arguments) slot.function.arguments += d.function.arguments;
      }
    });
  }

  API.chat = async function (opts) {
    const key = opts.apiKey || C.get('apiKey', '');
    if (!key) throw new Error('还没有填写 DeepSeek API Key，请先到设置里登录。');
    const effort = opts.effort || C.get('effort', 'auto');
    const body = {
      model: opts.model || C.get('model', 'deepseek-flash'),
      messages: opts.messages,
      stream: opts.stream !== false,
      max_tokens: opts.maxTokens || 4096
    };
    const thinkingModel = /(reasoner|flash|v4-pro)/i.test(String(body.model)) || opts.thinking === true;
    if (thinkingModel) {
      if (effort === 'off') {
        body.thinking = { type: 'disabled' };
      } else {
        body.thinking = { type: 'enabled' };
        if (effort && effort !== 'auto') body.reasoning_effort = effort;
      }
      // Thinking mode ignores temperature; omitting it avoids confusing 400s
      // from proxies that reject sampling parameters in thinking mode.
    } else if (opts.temperature != null) {
      body.temperature = opts.temperature;
    }
    if (opts.tools && opts.tools.length) {
      body.tools = opts.tools;
      body.tool_choice = 'auto';
    }
    const ctrl = new AbortController();
    if (opts.signal) {
      if (opts.signal.aborted) ctrl.abort();
      else opts.signal.addEventListener('abort', function () { ctrl.abort(); }, { once: true });
    }
    const timeout = setTimeout(function () { ctrl.abort(); }, opts.timeout || 180000);

    let resp;
    try {
      resp = await fetchRetry(base() + '/chat/completions', {
        method: 'POST',
        headers: headers(key),
        body: JSON.stringify(body),
        signal: ctrl.signal
      }, 2);
    } catch (e) {
      clearTimeout(timeout);
      if (e && e.name === 'AbortError') throw new Error('请求已取消');
      throw new Error('网络连接失败（已重试）：' + (e && e.message ? e.message : e) + '。请检查网络后回复「继续」。');
    }

    if (!resp.ok) {
      const text = await resp.text().catch(function () { return ''; });
      clearTimeout(timeout);
      throw apiError(resp.status, text);
    }

    const ct = resp.headers.get('content-type') || '';
    if (ct.indexOf('text/event-stream') < 0) {
      const text = await resp.text();
      clearTimeout(timeout);
      let j;
      try { j = JSON.parse(text); } catch (e) { throw new Error('服务返回了无法解析的内容'); }
      const msg = (j.choices && j.choices[0] && j.choices[0].message) || { role: 'assistant', content: '' };
      if (opts.onDelta && msg.content) opts.onDelta(msg.content);
      return { message: msg, usage: j.usage || null, finishReason: j.choices && j.choices[0] && j.choices[0].finish_reason };
    }

    if (!resp.body) {
      clearTimeout(timeout);
      throw new Error('当前 WebView 不支持流式读取，请升级 Android System WebView 后重试。');
    }
    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buf = '';
    let content = '';
    let reasoning = '';
    let toolMap = {};
    let finishReason = null;
    let usage = null;

    try {
      for (;;) {
        const step = await reader.read();
        if (step.done) break;
        buf += decoder.decode(step.value, { stream: true });
        const lines = buf.split('\n');
        buf = lines.pop();
        for (let i = 0; i < lines.length; i++) {
          let line = lines[i].trim();
          if (!line || line.charAt(0) === ':') continue;
          if (line.indexOf('data:') === 0) line = line.slice(5).trim();
          if (!line) continue;
          if (line === '[DONE]') continue;
          let j;
          try { j = JSON.parse(line); } catch (e) { continue; }
          if (j.usage) usage = j.usage;
          const ch = j.choices && j.choices[0];
          if (!ch) continue;
          const d = ch.delta || {};
          if (d.reasoning_content) {
            reasoning += d.reasoning_content;
            if (opts.onReasoning) opts.onReasoning(d.reasoning_content, reasoning);
          }
          if (d.content) {
            content += d.content;
            if (opts.onDelta) opts.onDelta(d.content, content);
          }
          if (d.tool_calls) {
            parseToolDelta(toolMap, d.tool_calls);
            if (opts.onToolDelta) opts.onToolDelta(toolMap);
          }
          if (ch.finish_reason) finishReason = ch.finish_reason;
        }
      }
      // Flush any final buffered JSON line.
      if (buf.trim() && buf.trim().indexOf('data:') === 0) {
        const line = buf.trim().slice(5).trim();
        if (line !== '[DONE]') {
          try {
            const j = JSON.parse(line);
            const ch = j.choices && j.choices[0];
            if (ch && ch.delta && ch.delta.content) { content += ch.delta.content; if (opts.onDelta) opts.onDelta(ch.delta.content, content); }
            if (ch && ch.delta && ch.delta.tool_calls) parseToolDelta(toolMap, ch.delta.tool_calls);
          } catch (e) {}
        }
      }
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('请求已取消');
      throw new Error('回复传输中断：' + (e && e.message ? e.message : e) + '。历史已保留，回复「继续」即可接着聊。');
    } finally {
      clearTimeout(timeout);
      try { reader.releaseLock(); } catch (e) {}
    }

    const toolCalls = Object.keys(toolMap).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
      const t = toolMap[k];
      return { id: t.id || ('call_' + k), type: 'function', function: { name: t.function.name, arguments: t.function.arguments || '{}' } };
    }).filter(function (t) { return t.function.name; });

    const message = { role: 'assistant', content: content };
    if (reasoning) message.reasoning_content = reasoning;
    if (toolCalls.length) message.tool_calls = toolCalls;
    return { message: message, usage: usage, finishReason: finishReason };
  };

  global.DSH.api = API;
})(window);
