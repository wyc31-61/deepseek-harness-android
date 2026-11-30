const url = process.argv[2] || 'http://127.0.0.1:8765/';
const port = Number(process.argv[3] || 9223);

async function main() {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('no page target');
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
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const args = msg.params.args.map(a => a.value !== undefined ? a.value : (a.description || a.type));
      console.log('CONSOLE.' + msg.params.type + ':', ...args);
    } else if (msg.method === 'Log.entryAdded') {
      console.log('LOG.' + msg.params.entry.level + ':', msg.params.entry.text);
    }
  };
  await new Promise(r => ws.onopen = r);
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.navigate', { url: url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now() });
  await new Promise(r => setTimeout(r, 6000));
  const res = await send('Runtime.evaluate', {
    expression: `JSON.stringify({appHidden: document.getElementById('app').hidden, boot: document.getElementById('boot-screen').className, page: document.body.dataset.page, text: document.getElementById('home-workspace') && document.getElementById('home-workspace').textContent})`,
    returnByValue: true
  });
  console.log('STATE:', res.result.value);
  ws.close();
}
main().catch(e => { console.error(e); process.exit(1); });
