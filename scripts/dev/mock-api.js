/* Local DeepSeek-compatible mock for UI/agent smoke tests. */
'use strict';
const http = require('http');

const PORT = 8766;

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
}
function json(res, obj) {
  cors(res);
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}
function sse(res, obj) {
  res.write('data: ' + JSON.stringify(obj) + '\n\n');
}

http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
  if (req.method === 'GET' && req.url === '/models') {
    return json(res, { data: [{ id: 'deepseek-chat' }, { id: 'deepseek-reasoner' }] });
  }
  if (req.method === 'GET' && req.url === '/user/balance') {
    return json(res, { is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '9.99', granted_balance: '0.00', topped_up_balance: '9.99' }] });
  }
  if (req.method !== 'POST' || req.url !== '/chat/completions') {
    cors(res); res.writeHead(404); res.end('not found'); return;
  }

  let body = '';
  req.on('data', c => { body += c; });
  req.on('end', () => {
    let parsed = {};
    try { parsed = JSON.parse(body); } catch (e) {}
    const msgs = parsed.messages || [];
    const hasTool = msgs.some(m => m.role === 'tool');
    if (hasTool) {
      const assistants = msgs.filter(m => m.role === 'assistant');
      const lastAssistant = assistants[assistants.length - 1];
      if (!lastAssistant || !lastAssistant.reasoning_content) {
        cors(res);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'mock: reasoning_content is required when tools are present', type: 'invalid_request_error' } }));
        return;
      }
    }
    cors(res);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    });
    if (!hasTool) {
      sse(res, { choices: [{ delta: { role: 'assistant', content: '' } }] });
      sse(res, { choices: [{ delta: { reasoning_content: '先看看手机配置。' } }] });
      sse(res, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_mock_1', type: 'function', function: { name: 'phone_info', arguments: '' } }] } }] });
      sse(res, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '{}' } }] } }] });
      sse(res, { choices: [{ delta: {}, finish_reason: 'tool_calls' }] });
    } else {
      const last = msgs[msgs.length - 1];
      const txt = '测试完成：已收到工具结果（' + String(last.content || '').slice(0, 40).replace(/\n/g, ' ') + '）。';
      sse(res, { choices: [{ delta: { reasoning_content: '工具结果已经返回，直接给出结论。' } }] });
      for (const ch of txt) sse(res, { choices: [{ delta: { content: ch } }] });
      sse(res, { choices: [{ delta: {}, finish_reason: 'stop' }] });
    }
    res.write('data: [DONE]\n\n');
    res.end();
  });
}).listen(PORT, '127.0.0.1', () => console.log('mock api on ' + PORT));
