import postcss from 'postcss';

// The frozen entrance already owns its complete artwork and CSS. Keep the
// later Bank sheets inert until the parser has seen the actual entrance,
// then install them once in their original position before deferred modules.
export function openingStyles(html) {
  const sheets = [];
  const entrance = html.replace(/<style data-bank-stylesheet="[^"]+">[\s\S]*?<\/style>/g, sheet => {
    sheets.push(sheet);
    return '';
  });
  const marker = '<script id="receiz-navigation"';
  if (!sheets.length || !entrance.includes('id="bankeiz-appearance"') ||
      !entrance.includes('id="bankeiz-opening-critical"') || !entrance.includes(marker)) {
    throw Error('BANK_OPENING_STYLES_MISSING');
  }
  return entrance.replace(marker, () => '<template id="bankeiz-opening-sheets">' + sheets.join('') + '</template>' +
    '<script>(()=>{const s=document.currentScript,t=document.getElementById("bankeiz-opening-sheets");document.getElementById("bankeiz-appearance").before(t.content);t.remove();s.remove()})()</script>' + marker);
}

// A shared template also serves future accepted rows, profiles and asset
// variants. Only move rules for unrelated panels on those templates. Keep
// unknown families, global rules, animations and conditional selectors early.
const otherViews = {
  explore: /^(?:ledger|receipt|asset-composer|asset-creation|deposit|investment|entrance|booking|identity|balance|note|creation|payment|trade|receive|quick|sheet|form|amount|certificate)-/,
  ledger: /^(?:obs|observatory|asset|receipt|proof-media|proof-audio|proof-inspector|proof-viewer|proof-detail)-/,
  analytics: /^(?:ledger|asset|receipt|proof-media|proof-audio|proof-inspector|proof-viewer|proof-detail)-/,
  receipt: /^(?:ledger|asset-chart|proof-inspector|proof-viewer)-/,
  feed: /^(?:market|moment|sheet|currency|proof-inspector|proof-viewer)-/,
};

// Work on top-level source ranges only. A number denotes the next span of
// the initial sheet, a string denotes CSS that only travels after the view.
// No rewriting selectors, duplicating rules or changing cascade order.
function splitSheet(css, classes, movable) {
  const runs = [];
  let start = 0;
  for (const rule of postcss.parse(css).nodes) {
    if (rule.type !== 'rule' || /[:\\()[\]/*]|[^\x20-\x7e]/.test(rule.selector)) continue;
    if (!rule.selectors.every(selector => [...selector.matchAll(/\.([\w-]+)/g)].some(
      ([,name]) => !classes.has(name) && (!movable || movable.test(name))
    ))) continue;
    const from = rule.source.start.offset;
    const to = rule.source.end.offset;
    if (from > start) runs.push(from - start);
    const part = css.slice(from, to);
    if (typeof runs.at(-1) === 'string') runs[runs.length - 1] += part;
    else runs.push(part);
    start = to;
  }
  if (start < css.length) runs.push(css.length - start);
  let offset = 0;
  const critical = runs.map(run => {
    const at = offset;
    offset += typeof run === 'string' ? run.length : run;
    return typeof run === 'string' ? '' : css.slice(at, offset);
  }).join('');
  return {critical, runs};
}

function restoreSheet() {
  const script = document.currentScript;
  // A retained account or extension can append DOM while this page streams.
  const packet = document.getElementById('bankeiz-later-rules');
  const [name, runs] = JSON.parse(packet.textContent);
  const sheet = document.head.querySelector('style[data-public-page-style="' + name + '"]');
  if (sheet) {
    const first = sheet.textContent;
    let offset = 0;
    sheet.textContent = runs.map(run => {
      if (typeof run === 'string') return run;
      const start = offset;
      offset += run;
      return first.slice(start, offset);
    }).join('');
  }
  packet.remove();
  script.remove();
}

export function collectFrameClasses(frame, classes) {
  for (const [,list] of frame.matchAll(/\bclass="([^"]*)"/g)) {
    for (const token of list.split(/\s+/)) classes.add(token);
  }
}

export function firstFrameStyles(html, path, explorerClasses) {
  const head = html.slice(0,html.indexOf('</head>'));
  const style = /<style data-public-page-style="(explore|ledger|feed|receipt|product-walkthrough)">([\s\S]*?)<\/style>/.exec(head);
  if (!style || style[2].length < 24_000) return html;
  const [,name,css] = style;
  const boundary = html.search(/<script id="(?:public-(?:market|ledger-document|feed)-seed|receiz-navigation|bank-public-route-index)"/);
  if (boundary < head.length || css.includes('\r')) return html;
  const frame = html.slice(head.length,boundary);
  const classes = new Set(name === 'explore' ? explorerClasses : undefined);
  collectFrameClasses(frame, classes);
  const movable = otherViews[path === '/analytics/' ? 'analytics' : name];
  const {critical, runs} = splitSheet(css,classes,movable);
  if (css.length - critical.length < 8_192) return html;
  const encoded = JSON.stringify(runs).replaceAll('<','\\u003c');
  const tail = '<script data-bank-style-tail type="application/json" id="bankeiz-later-rules">["' + name + '",' + encoded + ']</script>' +
    '<script>(' + restoreSheet.toString() + ')()</script>';
  return html.slice(0,boundary).replace(style[0], () => '<style data-public-page-style="' + name + '">' + critical + '</style>') +
    tail + html.slice(boundary);
}
