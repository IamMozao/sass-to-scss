// Sass (indented syntax) -> SCSS converter. No dependencies.
// sassToScss(source, indent = '  ', mark = false) returns SCSS text.
// With mark = true, added syntax is wrapped in private-use marker characters
// (see sassToScss.MARK) so a UI can highlight it; sassToScss.strip removes them.
const SASS_MARK = [0xE000, 0xE001, 0xE002, 0xE003].map(c => String.fromCharCode(c));
const SASS_MARKS = new RegExp('[' + SASS_MARK[0] + '-' + SASS_MARK[3] + ']', 'g');

function sassToScss(src, unit, mark) {
  unit = unit == null ? '  ' : unit;
  const [A, Z, C, D] = mark ? SASS_MARK : ['', '', '', ''];
  const strip = s => s.replace(SASS_MARKS, '');
  let text0 = String(src);
  if (text0.charCodeAt(0) === 0xFEFF) text0 = text0.slice(1);
  const raw = strip(text0).replace(/\r\n?/g, '\n').split('\n');
  const BLOCK_AT = /^@(mixin|function|media|supports|if|else|each|for|while|at-root|keyframes|-[a-z]+-keyframes|font-face|page|document|container|scope|starting-style)\b/;
  const SEL_START = /^(&|\.|#(?!\{)|%|\[|>|~|\*|\+\s|:{1,2}[a-z-]+\()/i;

  // Find a trailing comment and the paren depth change of one line.
  function scan(s) {
    let q = null, depth = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") { q = c; continue; }
      if (c === '/' && s[i + 1] === '/') return cut(i, '//');
      if (c === '/' && s[i + 1] === '*') {
        const end = s.indexOf('*/', i + 2);
        if (end < 0) return cut(i, 'open');
        if (!s.slice(end + 2).trim()) return cut(i, '/*');
        i = end + 1; continue;
      }
      if ((c === 'u' || c === 'U') && /^url\(\s*[^'"\s]/i.test(s.slice(i)) && !/[\w-]/.test(s[i - 1] || '')) {
        const close = s.indexOf(')', i);
        if (close > 0) { i = close; continue; }
      }
      if (c === '#' && s[i + 1] === '{') { depth++; i++; continue; }
      if (c === '(' || c === '[' || c === '{') depth++;
      else if (c === ')' || c === ']' || c === '}') depth--;
    }
    return { code: s.trimEnd(), comment: '', depth };
    function cut(i, kind) {
      const r = scan(s.slice(0, i));
      let comment = s.slice(i).trimEnd();
      if (kind === 'open') comment += ' */';
      return { code: r.code, comment, depth: r.depth };
    }
  }

  // Colon outside strings, parens, brackets and interpolation.
  function topColon(s) {
    let q = null, d = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[' || c === '{') d++;
      else if (c === ')' || c === ']' || c === '}') d--;
      else if (c === ':' && d === 0) return true;
    }
    return false;
  }

  function splitTop(s) {
    const out = []; let q = null, d = 0, start = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(' || c === '[' || c === '{') d++;
      else if (c === ')' || c === ']' || c === '}') d--;
      else if (c === ',' && d === 0) { out.push(s.slice(start, i)); start = i + 1; }
    }
    out.push(s.slice(start));
    return out.map(x => x.trim());
  }

  const indentOf = l => l.match(/^[ \t]*/)[0].length;

  // 1. Logical lines: comments with their continuation, statements joined over parens and trailing commas.
  const nodes = [];
  let blank = false;
  for (let i = 0; i < raw.length; i++) {
    const line = raw[i];
    if (!line.trim()) { blank = true; continue; }
    const ind = indentOf(line);
    const text = line.slice(ind).trimEnd();
    if (text.startsWith('//') || text.startsWith('/*')) {
      const loud = text.startsWith('/*');
      const lines = [{ ind, text }];
      let closed = loud && text.includes('*/', 2);
      if (!closed) {
        let j = i + 1, last = i;
        while (j < raw.length) {
          if (!raw[j].trim()) { j++; continue; }
          if (indentOf(raw[j]) <= ind) break;
          for (let k = last + 1; k < j; k++) lines.push({ ind: -1, text: '' });
          lines.push({ ind: indentOf(raw[j]), text: raw[j].trim() });
          last = j; j++;
          if (loud && raw[last].includes('*/')) break;
        }
        i = last;
      }
      nodes.push({ type: 'comment', loud, ind, lines, blank, kids: [] });
      blank = false;
      continue;
    }
    const first = scan(text);
    const parts = [{ code: first.code.replace(/;\s*$/, ''), comment: first.comment, at: 0 }];
    let depth = first.depth;
    let j = i;
    while (j + 1 < raw.length && (depth > 0 || /,$/.test(parts[parts.length - 1].code))) {
      j++;
      if (!raw[j].trim()) continue;
      const t = raw[j].trim();
      const r = scan(t);
      const closers = (r.code.match(/^[)\]}]+/) || [''])[0].length;
      parts.push({ code: r.code, comment: r.comment, at: Math.max(0, depth - closers) });
      depth += r.depth;
    }
    parts[parts.length - 1].code = parts[parts.length - 1].code.replace(/;\s*$/, '');
    i = j;
    nodes.push({ type: 'stmt', ind, parts, blank, kids: [] });
    blank = false;
  }

  // 2. Tree by indentation.
  const root = { ind: -1, kids: [] };
  const stack = [root];
  for (const n of nodes) {
    while (stack.length > 1 && stack[stack.length - 1].ind >= n.ind) stack.pop();
    stack[stack.length - 1].kids.push(n);
    if (n.type === 'stmt') stack.push(n);
  }

  // 3. Emit.
  const out = [];
  const pad = lv => unit.repeat(lv);

  function rewrite(code, hasKids) {
    let m;
    if ((m = code.match(/^=\s*([a-zA-Z_-].*)$/))) return A + '@mixin' + Z + ' ' + m[1];
    if ((m = code.match(/^\+([a-zA-Z_-].*)$/))) return A + '@include' + Z + ' ' + m[1];
    if (!hasKids && (m = code.match(/^:([a-zA-Z-][\w-]*)\s+(\S.*)$/))) return m[1] + ': ' + m[2];
    if ((m = code.match(/^@import\s+(.+)$/))) {
      const items = splitTop(m[1]);
      if (items.every(x => /^[^\s'"()]+$/.test(x) && !/^url\(/i.test(x)))
        return '@import ' + items.map(x => A + '"' + Z + x + A + '"' + Z).join(', ');
    }
    return code;
  }

  function isBlock(code) {
    if (BLOCK_AT.test(code)) return true;
    if (/^[@$]|^--/.test(code)) return false;
    return SEL_START.test(code) || !topColon(code);
  }

  function emit(list, lv) {
    list.forEach(n => {
      const before = out[out.length - 1];
      if (n.blank && before != null && before !== '' && !/\{$/.test(before)) out.push('');
      if (n.type === 'comment') return emitComment(n, lv);
      const kids = n.kids.length > 0;
      const parts = n.parts.map(p => ({ ...p }));
      parts[0].code = rewrite(parts[0].code, kids);
      const head = parts[0].code;
      const suffix = kids ? ' ' + A + '{' + Z : (isBlock(strip(head)) ? ' ' + A + '{}' + Z : A + ';' + Z);
      const lines = parts.map((p, k) => {
        let s = p.code + (k === parts.length - 1 ? suffix : '');
        if (p.comment) s += (p.code ? ' ' : '') + C + p.comment + D;
        return pad(lv + p.at) + s;
      });
      const prev = out[out.length - 1];
      if (/^@else\b/.test(head) && !n.blank && prev != null && strip(prev) === pad(lv) + '}') {
        out[out.length - 1] = prev + ' ' + lines[0].trimStart();
        out.push(...lines.slice(1));
      } else out.push(...lines);
      if (kids) { emit(n.kids, lv + 1); out.push(pad(lv) + A + '}' + Z); }
    });
  }

  function emitComment(n, lv) {
    const [head, ...rest] = n.lines;
    const real = rest.filter(l => l.ind >= 0);
    const base = real.length ? Math.min(...real.map(l => l.ind)) : 0;
    if (!n.loud) {
      out.push(pad(lv) + C + head.text + D);
      for (const l of rest) {
        if (l.ind < 0) { out.push(pad(lv) + C + A + '//' + Z + D); continue; }
        const extra = ' '.repeat(l.ind - base);
        out.push(pad(lv) + C + (l.text.startsWith('//') ? extra + l.text : A + '// ' + Z + extra + l.text) + D);
      }
      return;
    }
    const lines = [head.text];
    for (const l of rest) {
      if (l.ind < 0) { lines.push(A + ' *' + Z); continue; }
      const extra = ' '.repeat(l.ind - base);
      lines.push(l.text.startsWith('*') ? ' ' + extra + l.text : A + ' * ' + Z + extra + l.text);
    }
    if (!/\*\/\s*$/.test(strip(lines[lines.length - 1]))) {
      if (rest.length) lines.push(A + ' */' + Z);
      else lines[0] += A + ' */' + Z;
    }
    out.push(...lines.map(l => pad(lv) + C + l + D));
  }

  emit(root.kids, 0);
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.length ? out.join('\n') + '\n' : '';
}
sassToScss.MARK = SASS_MARK;
sassToScss.strip = s => String(s).replace(SASS_MARKS, '');
if (typeof module !== 'undefined') module.exports = sassToScss;
