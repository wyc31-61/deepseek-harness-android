/* global window, DSH */
(function (global) {
  'use strict';
  const U = global.DSH.util;

  function inline(src) {
    let s = U.escapeHtml(src);
    const codes = [];
    s = s.replace(/`([^`\n]+)`/g, function (_, code) {
      codes.push(code);
      return '\u0000C' + (codes.length - 1) + '\u0000';
    });
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, text, url) {
      return '<a href="' + U.escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
    s = s.replace(/\u0000C(\d+)\u0000/g, function (_, i) {
      return '<code class="inline">' + U.escapeHtml(codes[Number(i)]) + '</code>';
    });
    return s;
  }

  function render(src) {
    const text = String(src == null ? '' : src).replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    const out = [];
    let i = 0;
    let inCode = false;
    let codeLang = '';
    let codeBuf = [];
    let listType = null;
    let para = [];

    function flushPara() {
      if (para.length) {
        out.push('<p>' + inline(para.join('\n')).replace(/\n/g, '<br>') + '</p>');
        para = [];
      }
    }
    function closeList() {
      if (listType) { out.push('</' + listType + '>'); listType = null; }
    }
    function flushCode() {
      const code = U.escapeHtml(codeBuf.join('\n'));
      out.push(
        '<div class="code-block"><div class="code-head"><span>' + U.escapeHtml(codeLang || 'shell') +
        '</span><button type="button" class="code-copy" data-copy>复制</button></div>' +
        '<pre><code>' + code + '</code></pre></div>'
      );
      codeBuf = []; codeLang = ''; inCode = false;
    }

    for (; i < lines.length; i++) {
      const line = lines[i];
      if (/^```/.test(line)) {
        flushPara(); closeList();
        if (!inCode) { inCode = true; codeLang = line.slice(3).trim(); }
        else flushCode();
        continue;
      }
      if (inCode) { codeBuf.push(line); continue; }
      if (!line.trim()) { flushPara(); closeList(); continue; }
      const h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); closeList();
        const lv = h[1].length + 1;
        out.push('<h' + lv + '>' + inline(h[2]) + '</h' + lv + '>');
        continue;
      }
      if (/^\s*([-*_])\s*\1\s*\1[\s-*_]*$/.test(line)) {
        flushPara(); closeList(); out.push('<hr>'); continue;
      }
      if (/^\s*>\s?/.test(line)) {
        flushPara(); closeList();
        out.push('<blockquote>' + inline(line.replace(/^\s*>\s?/, '')) + '</blockquote>');
        continue;
      }
      const ul = line.match(/^\s*[-*+]\s+(.*)$/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        const want = ul ? 'ul' : 'ol';
        if (listType !== want) { closeList(); out.push('<' + want + '>'); listType = want; }
        out.push('<li>' + inline((ul || ol)[1]) + '</li>');
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
        flushPara(); closeList();
        const heads = line.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (s) { return s.trim(); });
        i += 2;
        const rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
          rows.push(lines[i].replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(function (s) { return s.trim(); }));
          i++;
        }
        i--;
        let table = '<div class="table-wrap"><table><thead><tr>';
        heads.forEach(function (h2) { table += '<th>' + inline(h2) + '</th>'; });
        table += '</tr></thead><tbody>';
        rows.forEach(function (row) {
          table += '<tr>';
          row.forEach(function (c) { table += '<td>' + inline(c) + '</td>'; });
          table += '</tr>';
        });
        table += '</tbody></table></div>';
        out.push(table);
        continue;
      }
      para.push(line);
    }
    if (inCode) flushCode();
    flushPara(); closeList();
    return out.join('\n');
  }

  function plain(src) {
    return String(src == null ? '' : src)
      .replace(/```[\s\S]*?```/g, ' [代码] ')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[*_>#~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  global.DSH.markdown = { render: render, inline: inline, plain: plain };
})(window);
