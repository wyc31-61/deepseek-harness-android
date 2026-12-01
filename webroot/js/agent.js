/* global window, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;
  const B = global.DSH.bridge;
  const C = global.DSH.config;
  const API = global.DSH.api;
  const T = global.DSH.tools;
  const UI = global.DSH.ui;

  const SESS_KEY = 'dsh.sessions.v2';
  const ACTIVE_KEY = 'dsh.active.v2';

  const A = {
    messages: [],
    sessions: [],
    activeId: null,
    running: false,
    controller: null,
    openedApp: false,
    turn: 0,
    inTool: false,
    stopping: false
  };

  const SYSTEM_PROMPT = [
    '你是 DeepSeek Harness 的 Android 智能体，运行在一台已经 root 的安卓手机里。',
    '你可以通过工具读写文件、执行 root Shell 命令，也可以像人一样操控手机图形界面：导出 UI 层级、点击、滑动、输入、按键、打开 App、打开网页、截图。',
    '',
    '工作方式：',
    '1. 先理解用户目标；需要了解屏幕时先调用 ui_dump，不要凭空猜测坐标。',
    '2. 操控界面时一小步一小步来：打开应用 → 导出界面 → 点击/输入 → 再导出确认。',
    '3. 命令或操作失败时，读错误信息并尝试另一种方法，不要重复同样的失败操作。',
    '4. 任务完成后，用简洁的中文告诉用户做了什么、结果如何。',
    '5. 用户看不到你的工具输出全文，重要结果要总结到回复里。',
    '6. 除非用户明确要求，否则不要删除用户数据、不要恢复出厂、不要刷机。',
    '',
    '环境：',
    '- 默认工作区：{workspace}（内部储存中的 dsh 文件夹，已自动创建）',
    '- 设备：Android，root 权限可用',
    '- 当前权限模式：{permission}',
    '- 当前时间：{time}',
    '',
    '执行 Shell 时默认工作目录就是工作区。涉及手机界面操作时，系统会在屏幕顶部显示悬浮窗，任务结束后自动回到 Harness。'
  ].join('\n');

  function sysPrompt() {
    return SYSTEM_PROMPT
      .replace('{workspace}', C.get('workspace', '/sdcard/dsh'))
      .replace('{permission}', C.get('permission', 'full'))
      .replace('{time}', new Date().toString());
  }

  function uid() {
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function titleFor(messages) {
    const first = (messages || []).filter(function (m) { return m.role === 'user' && m.content; })[0];
    if (!first) return '新对话';
    return String(first.content).replace(/\s+/g, ' ').trim().slice(0, 26) || '新对话';
  }

  function cleanMessages(messages) {
    return (messages || []).filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant' || m.role === 'tool');
    }).map(function (m) {
      const copy = { role: m.role, content: String(m.content == null ? '' : m.content) };
      if (m.reasoning_content) copy.reasoning_content = String(m.reasoning_content).slice(0, 12000);
      if (m.tool_calls) copy.tool_calls = m.tool_calls;
      if (m.tool_call_id) copy.tool_call_id = m.tool_call_id;
      if (m.name) copy.name = m.name;
      if (copy.role === 'tool') copy.content = copy.content.slice(0, 4000);
      else copy.content = copy.content.slice(0, 24000);
      return copy;
    }).slice(-40);
  }

  function current() {
    for (let i = 0; i < A.sessions.length; i++) if (A.sessions[i].id === A.activeId) return A.sessions[i];
    return null;
  }

  function persist() {
    A.sessions = A.sessions.slice(0, 20);
    const ok = U.storage.setJson(SESS_KEY, A.sessions) && U.storage.set(ACTIVE_KEY, A.activeId || '');
    if (!ok && !A._storageWarned) {
      A._storageWarned = true;
      U.toast('本地对话记录空间不足，旧对话可能无法保存', 'err', 3600);
    }
  }

  function createSession() {
    return { id: uid(), title: '新对话', messages: [], created: Date.now(), updated: Date.now() };
  }

  A.loadSessions = function () {
    let list = U.storage.json(SESS_KEY, null);
    if (!Array.isArray(list) || !list.length) {
      // Migrate the v1.0 single transcript so updating does not lose a chat.
      const old = U.storage.json('dsh.chat', null);
      if (old && Array.isArray(old.messages) && old.messages.length) {
        list = [{ id: uid(), title: titleFor(old.messages), messages: old.messages, created: old.ts || Date.now(), updated: old.ts || Date.now() }];
      } else {
        list = [createSession()];
      }
    }
    A.sessions = list.filter(function (s) { return s && s.id && Array.isArray(s.messages); }).map(function (s) {
      return {
        id: String(s.id),
        title: String(s.title || titleFor(s.messages)).slice(0, 40) || '新对话',
        messages: cleanMessages(s.messages),
        created: Number(s.created) || Date.now(),
        updated: Number(s.updated) || Date.now()
      };
    });
    if (!A.sessions.length) A.sessions = [createSession()];
    const savedActive = U.storage.get(ACTIVE_KEY, '');
    A.activeId = A.sessions.some(function (s) { return s.id === savedActive; }) ? savedActive : A.sessions[0].id;
    const c = current();
    A.messages = c ? c.messages : [];
    persist();
  };

  A.init = function () {
    A.loadSessions();
    A.restoreUI();
    if (UI.renderSessions) UI.renderSessions(A.sessions, A.activeId);
    UI.setBusy(false);
  };

  A.restoreUI = function () {
    UI.clearChat();
    const calls = {};
    A.messages.forEach(function (m) {
      if (m.role === 'user' && m.content) {
        UI.addUser(m.content);
      } else if (m.role === 'assistant' && m.content) {
        const b = UI.addAssistant();
        if (m.reasoning_content) b.reasoning(m.reasoning_content);
        b.done(m.content);
      } else if (m.role === 'tool') {
        const meta = calls[m.tool_call_id] || {};
        const name = meta.name || 'tool';
        const args = parseArgs(meta.arguments);
        const card = UI.addTool(T.displayName(name), T.summary(name, args) || name, '完成');
        card.update(true, m.content || '');
      }
      if (m.role === 'assistant' && Array.isArray(m.tool_calls)) {
        m.tool_calls.forEach(function (c) {
          if (c && c.id && c.function) calls[c.id] = c.function;
        });
      }
    });
    UI.scrollChat();
  };

  A.save = function () {
    const c = current();
    if (!c) return;
    c.messages = cleanMessages(A.messages);
    c.title = titleFor(c.messages);
    c.updated = Date.now();
    persist();
  };

  A.current = current;

  A.newChat = function () {
    if (A.running) {
      U.toast('正在执行，等当前操作结束后再开始新对话', 'err', 2800);
      return false;
    }
    A.save();
    const s = createSession();
    A.sessions.unshift(s);
    A.activeId = s.id;
    A.messages = s.messages;
    A.openedApp = false;
    A.stopping = false;
    persist();
    UI.clearChat();
    UI.hideCommand();
    if (UI.renderSessions) UI.renderSessions(A.sessions, A.activeId);
    UI.setBusy(false);
    return true;
  };

  // Kept for older callers/tests: clear the current transcript in place.
  A.reset = function () {
    if (A.running) {
      U.toast('正在执行，等当前操作结束后再清空', 'err', 2800);
      return false;
    }
    A.messages = [];
    A.openedApp = false;
    A.stopping = false;
    A.save();
    UI.clearChat();
    UI.hideCommand();
    if (UI.renderSessions) UI.renderSessions(A.sessions, A.activeId);
    return true;
  };

  A.switchTo = function (id) {
    if (A.running) {
      U.toast('正在执行，等当前操作结束后再切换对话', 'err', 2800);
      return false;
    }
    const s = A.sessions.filter(function (x) { return x.id === id; })[0];
    if (!s) return false;
    A.save();
    A.activeId = s.id;
    A.messages = s.messages;
    persist();
    A.restoreUI();
    UI.hideCommand();
    if (UI.renderSessions) UI.renderSessions(A.sessions, A.activeId);
    UI.setBusy(false);
    return true;
  };

  A.deleteSession = async function (id) {
    if (A.running) {
      U.toast('正在执行，等当前操作结束后再删除', 'err', 2600);
      return false;
    }
    const s = A.sessions.filter(function (x) { return x.id === id; })[0];
    if (!s) return false;
    const ok = await U.confirm('删除这条对话？', '只删除聊天记录，工作区里的文件不会删除。', '删除', '取消');
    if (!ok) return false;
    A.sessions = A.sessions.filter(function (x) { return x.id !== id; });
    if (!A.sessions.length) A.sessions.push(createSession());
    if (A.activeId === id) {
      A.activeId = A.sessions[0].id;
      A.messages = A.sessions[0].messages;
      A.restoreUI();
    }
    persist();
    if (UI.renderSessions) UI.renderSessions(A.sessions, A.activeId);
    return true;
  };

  A.stop = function () {
    A.stopping = true;
    if (A.controller) {
      try { A.controller.abort(); } catch (e) {}
    }
    if (A.inTool) {
      // A native shell command cannot be interrupted from JavaScript. Keep the
      // composer locked until it returns so history and the overlay stay sane.
      UI.updateCommand('正在停止', '等待当前操作结束…');
      return;
    }
    A.turn++;
    A.running = false;
    UI.setBusy(false);
    UI.hideCommand('已停止');
  };

  A.resume = function () {
    if (A.running) UI.setBusy(true);
  };

  function parseArgs(raw) {
    if (!raw) return {};
    if (typeof raw === 'object') return raw;
    try { return JSON.parse(raw); } catch (e) { return { _raw: String(raw) }; }
  }

  function normalizeHistory(messages) {
    const out = [];
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (!m || m.role === 'system') continue;
      if (m.role === 'tool') continue; // Orphans are dropped; tools are re-added below.
      if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        const calls = m.tool_calls.filter(function (c) { return c && c.function && c.function.name; });
        if (!calls.length) {
          out.push({ role: 'assistant', content: String(m.content || '') });
          continue;
        }
        const copy = { role: 'assistant', content: String(m.content || '') };
        if (m.reasoning_content) copy.reasoning_content = String(m.reasoning_content);
        copy.tool_calls = calls;
        out.push(copy);
        const found = {};
        let j = i + 1;
        while (j < messages.length && messages[j] && messages[j].role === 'tool') {
          const t = messages[j];
          if (t.tool_call_id) found[t.tool_call_id] = t;
          j++;
        }
        calls.forEach(function (c) {
          const t = found[c.id];
          out.push({
            role: 'tool',
            tool_call_id: c.id,
            content: t ? String(t.content == null ? '' : t.content).slice(0, 30000) : '（该工具调用没有返回结果，已中止）'
          });
        });
        i = j - 1;
      } else {
        const copy = { role: m.role, content: String(m.content == null ? '' : m.content) };
        if (m.name) copy.name = m.name;
        // DeepSeek thinking mode requires reasoning_content to be echoed back
        // for prior turns when tools are present. Dropping it causes HTTP 400.
        if (m.reasoning_content) copy.reasoning_content = String(m.reasoning_content);
        out.push(copy);
      }
    }
    return out;
  }

  // Build a valid request history. Critical: keep reasoning_content for every
  // assistant turn (especially when tools are used), and repair any assistant
  // tool_calls that lost their tool results after an error or a cancelled turn.
  function apiHistory() {
    let msgs = normalizeHistory(A.messages);
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();

    // Old v1.0 transcripts have no reasoning_content. Replaying one of those
    // assistant turns to reasoner+tools makes the API reject the request, so
    // drop only the malformed turn (and its tool results), keeping earlier
    // valid context instead of throwing the whole conversation away.
    const currentModel = String(C.get('model', ''));
    if (/(reasoner|flash|v4-pro)/i.test(currentModel) && C.get('effort', 'auto') !== 'off') {
      const cleaned = [];
      for (let i = 0; i < msgs.length; i++) {
        const m = msgs[i];
        if (m.role === 'assistant' && !m.reasoning_content) {
          while (i + 1 < msgs.length && msgs[i + 1].role === 'tool') i++;
          continue;
        }
        if (m.role === 'tool') {
          const prev = cleaned[cleaned.length - 1];
          if (!prev || prev.role !== 'assistant' || !prev.tool_calls ||
              !prev.tool_calls.some(function (c) { return c.id === m.tool_call_id; })) {
            continue;
          }
        }
        cleaned.push(m);
      }
      msgs = cleaned;
    }

    let total = 0;
    let start = 0;
    for (let i = msgs.length - 1; i >= 0; i--) {
      total += String(msgs[i].content || '').length + 120;
      if (msgs[i].reasoning_content) total += String(msgs[i].reasoning_content).length;
      if (total > 60000) { start = i + 1; break; }
    }
    if (start > 0) {
      msgs = msgs.slice(start);
      while (msgs.length && msgs[0].role !== 'user') msgs.shift();
      msgs = normalizeHistory(msgs);
    }
    return msgs;
  }

  A.apiHistory = apiHistory;

  A.send = async function (text) {
    text = String(text || '').trim();
    if (!text || A.running) return;
    if (!C.get('apiKey', '')) {
      U.toast('请先在设置里填写 DeepSeek API Key', 'err', 2600);
      UI.openSettings(document.body.getAttribute('data-page') === 'harness' ? 'harness' : 'home');
      return;
    }
    A.running = true;
    A.stopping = false;
    A.openedApp = false;
    const myTurn = ++A.turn;
    UI.setBusy(true);
    UI.hideCommand();
    A.messages.push({ role: 'user', content: text });
    UI.addUser(text);
    A.save();

    const controller = new AbortController();
    A.controller = controller;

    try {
      let step = 0;
      let hitLimit = false;
      while (step < 10) {
        step++;
        if (controller.signal.aborted || A.stopping || myTurn !== A.turn) throw new Error('请求已取消');
        UI.showCommand('DeepSeek 思考中', '正在生成回复…');
        const bubble = UI.addAssistant();
        let result;
        try {
          result = await API.chat({
            messages: [{ role: 'system', content: sysPrompt() }].concat(apiHistory()),
            tools: T.definitions,
            effort: C.get('effort', 'auto'),
            signal: controller.signal,
            onDelta: function (d) {
              bubble.append(d);
              UI.updateCommand('DeepSeek 回复中', bubble.text().slice(-300) || '正在生成回复…');
            },
            onReasoning: function (d) { bubble.reasoning(d); }
          });
        } catch (e) {
          bubble.fail(e.message || String(e));
          throw e;
        }
        const msg = result.message || { role: 'assistant', content: '' };
        if (myTurn !== A.turn || A.stopping) throw new Error('请求已取消');

        if (msg.content) bubble.done(msg.content);
        else if (msg.tool_calls && msg.tool_calls.length) bubble.hide();
        else bubble.done('');

        const stored = { role: 'assistant', content: msg.content || '' };
        if (msg.reasoning_content) stored.reasoning_content = msg.reasoning_content;
        if (msg.tool_calls) stored.tool_calls = msg.tool_calls;
        A.messages.push(stored);

        if (!msg.tool_calls || !msg.tool_calls.length) break;
        if (step >= 10) { hitLimit = true; break; }

        for (let i = 0; i < msg.tool_calls.length; i++) {
          if (controller.signal.aborted) throw new Error('请求已取消');
          const call = msg.tool_calls[i];
          const name = call.function && call.function.name;
          const args = parseArgs(call.function && call.function.arguments);
          const card = UI.addTool(name, T.summary(name, args), '运行中');
          UI.showCommand(T.displayName(name), T.summary(name, args) || name, true);
          let res;
          A.inTool = true;
          try {
            res = await T.run(name, args, {
              onCommand: function (title, text) { UI.updateCommand(title, text); }
            });
          } catch (e) {
            res = { ok: false, output: '工具执行异常：' + (e.message || String(e)) };
          } finally {
            A.inTool = false;
          }
          card.update(res.ok, res.output, res.screenshot);
          // Keep one overlay alive for the whole turn. The next model step
          // updates its title/text instead of hiding and re-showing it.
          UI.updateCommand(res.ok ? '继续执行' : '工具失败，继续处理', res.ok ? '正在把结果交给 DeepSeek…' : '正在分析失败原因…');
          if (res.openedApp) A.openedApp = true;
          A.messages.push({
            role: 'tool',
            tool_call_id: call.id || ('call_' + i),
            content: String(res.output == null ? '' : res.output).slice(0, 30000)
          });
          A.save();
          if (myTurn !== A.turn || A.stopping) throw new Error('请求已取消');
        }
        await U.sleep(180);
      }
      if (hitLimit) {
        const limitText = '这一轮的工具调用已达到 10 步上限，我先停在这里。可以回复「继续」让我接着做，或把任务拆小一点。';
        const b = UI.addAssistant();
        b.done(limitText);
        A.messages.push({ role: 'assistant', content: limitText });
      }
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      if (myTurn === A.turn && !A.stopping && !/请求已取消/.test(msg)) U.toast(msg, 'err', 4200);
    } finally {
      A.inTool = false;
      if (myTurn !== A.turn) return; // A newer turn or stop already owns the UI.
      const stopped = A.stopping;
      A.running = false;
      A.stopping = false;
      A.controller = null;
      UI.setBusy(false);
      UI.hideCommand(stopped ? '已停止' : (A.openedApp ? '已完成 · 返回 Harness' : '已完成'));
      A.save();
      if (A.openedApp && C.get('autoReturn', true)) {
        await U.sleep(280);
        try { await B.bringHarnessFront(); } catch (e) {}
        A.openedApp = false;
      }
    }
  };

  global.DSH.agent = A;
})(window);
