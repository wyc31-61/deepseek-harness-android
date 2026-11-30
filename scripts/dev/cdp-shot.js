const fs = require('fs');
const url = process.argv[2] || 'http://127.0.0.1:8765/';
const out = process.argv[3] || 'shot.png';
const expr = process.argv[4] || '1';
const port = Number(process.argv[5] || 9223);
const vw = Number(process.argv[6] || 430);
const vh = Number(process.argv[7] || 932);

async function main() {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const mid = ++id;
    pending.set(mid, { resolve, reject });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      console.log('EXCEPTION:', d.text, d.exception && (d.exception.description || d.exception.value));
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      console.log('CONSOLE.ERROR:', msg.params.args.map(a => a.value || a.description).join(' '));
    }
  };
  await new Promise(r => ws.onopen = r);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', {
    width: vw, height: vh, deviceScaleFactor: 2, mobile: true,
    screenWidth: vw, screenHeight: vh
  });
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now() });
  await new Promise(r => setTimeout(r, 3500));
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) console.log('EVAL EXCEPTION:', JSON.stringify(r.exceptionDetails));
  else console.log('EVAL:', JSON.stringify(r.result.value));
  await new Promise(r => setTimeout(r, 1500));
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
  console.log('WROTE', out);
  ws.close();
}
main().catch(e => { console.error(e); process.exit(1); });
