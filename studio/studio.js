'use strict';
const $ = (selector) => document.querySelector(selector);
const {
  items,
  updated,
  growth = {},
  asOf,
  art,
  online,
  providers = [],
  revision,
} = JSON.parse($('#catalog').textContent);
const snapshot = updated.slice(0, 10);
const byKey = new Map(items.map((item) => [item.key, item]));
const platforms = { douyin: '抖音', xhs: '小红书' };
const categories = [...new Set(items.flatMap((r) => r.cats))];
const e = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
  );
const icon = (name) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmt = (n) =>
  n == null ? '待确认' : n >= 10000 ? `${+(n / 10000).toFixed(1)}万` : n.toLocaleString('zh-CN');
const field = (label, values, current, id) =>
  `<select aria-label="${label}" id="${id}">${Object.entries(values)
    .map(([k, v]) => `<option value="${e(k)}" ${k === current ? 'selected' : ''}>${e(v)}</option>`)
    .join('')}</select>`;
const editor = [
  [
    'douyin:7721675252929814386',
    'classic',
    '明制凤冠妆',
    '古风汉服',
    '眼尾轻扫一层暖金，杏桃色腮红贴着颧骨晕开。唇峰描清，让胭脂红成为重点。',
    '先用近景拍描眉，再切到侧脸。让模特低头戴冠，抬眼时用流苏带出全妆。',
    ['#9C172B', '#BA514A', '#E18770', '#E8C29C', '#BD8442'],
    ['凤冠', '胭脂红', '杏桃', '暖金'],
  ],
  [
    'xhs:6b292501000000000c00c85f',
    'bride',
    '柔焦新娘妆',
    '韩系新娘',
    '把玫瑰粉从眼下晕到颧骨，唇中央叠一层水光，留住白纱透进来的柔光。',
    '窗边逆光，先对焦珍珠耳饰，再缓缓移到眼睛。最后用白纱掠过镜头。',
    ['#B84A5D', '#CB7983', '#E7A0A1', '#F1CFBA', '#DDAD8D'],
    ['新娘', '玫瑰红', '柔粉', '香槟'],
  ],
  [
    'douyin:7719817413059492346',
    'smoke',
    '冷调烟熏妆',
    '反差变妆',
    '灰紫铺出眼窝，深茶色压实睫毛根部。眼头只留一点银光，唇色薄涂。',
    '固定机位和眼睛位置，闭眼切到烟熏妆。睁眼时转动银饰，让反光接上重拍。',
    ['#5B2A44', '#5F4F6C', '#8B758F', '#BA8D94', '#978FAB'],
    ['烟熏', '莓果', '灰紫', '雾银'],
  ],
].filter(([key]) => byKey.has(key));
// Title clues are intentionally kept separate from track IDs, even when names match.
const clues = [
  ['你的不经意', '双人转场', '两个人交替转头，在视线交汇的一拍切到完成妆。'],
  ['我想我不够好', '氛围变妆', '前半段保留画眉过程，等副歌第一拍切入妆后近景。'],
  ['擦粉舞', '手势卡点', '粉扑靠近镜头时遮挡画面，移开时切换第二套造型。'],
  ['Mask Off', '冷感妆容', '用抬手遮眼连接两套眼妆，重拍落在睁眼瞬间。'],
  ['向左向右', '手势转场', '转头时切换左右两侧的妆面，机位保持不动。'],
  ['comeback', '反差变装', '把耳饰靠近镜头，借遮挡切到晚宴造型。'],
  ['undressrehearsal', '卡点变装', '跟着肩部动作切镜，变妆前后保持同一景别。'],
];
const songs = [];
for (const [name, scene, tip] of clues) {
  const rows = items.filter(
    (r) => r.note_type !== 'normal' && !r.music_id && r.title.toLowerCase().includes(name.toLowerCase()),
  );
  if (rows.length) songs.push({ name, scene, tip, rows, kind: '标题线索' });
}
const tracks = new Map();
for (const r of items) {
  if (!r.music_id || r.note_type === 'normal') continue;
  const id = r.platform + ':' + r.music_id;
  if (!tracks.has(id))
    tracks.set(id, {
      name: r.music_title || r.music_id,
      scene: platforms[r.platform],
      kind: '音轨 ID',
      tip: '同平台、同音轨 ID 的作品。点开原作核对音乐版本及使用权限。',
      rows: [],
    });
  tracks.get(id).rows.push(r);
}
songs.unshift(...tracks.values());
songs.sort((a, b) => b.rows.length - a.rows.length);
// Scene / style tags are inferred from titles only — heuristic, not platform metadata.
const sceneRules = [
  ['婚礼跟妆', ['新娘', '婚纱', '婚礼', '跟妆', '试妆', '头纱', '主纱']],
  ['中式·古风', ['秀禾', '龙凤褂', '新中式', '中式', '凤冠', '汉服', '古风', '古装']],
  ['敬酒·晚宴', ['敬酒', '晚宴', '宴会', '礼服']],
  ['变装·转场', ['变妆', '变装', '转场', '反差', '变身']],
  ['教程·过程', ['教程', '教学', '全过程', '沉浸式', '拆解']],
  ['发型', ['发型', '盘发', '编发', '发髻']],
];
const styleRules = [
  ['清冷·氛围', ['清冷', '冷调', '高级', '氛围', '清冷感']],
  ['温柔·清透', ['温柔', '柔焦', '清透', '水光', '奶油', '裸妆']],
  ['甜美·纯欲', ['甜', '纯欲', '少女', '元气']],
  ['浓颜·御姐', ['烟熏', '御姐', '浓颜', '欧美', '混血']],
  ['韩系', ['韩系', '韩式', '韩妆']],
  ['复古·港风', ['港风', '复古', '复古风']],
];
function inferTags(r) {
  const t = r.title;
  const hit = (rules) => rules.filter(([, words]) => words.some((w) => t.includes(w))).map(([name]) => name);
  return { scene: hit(sceneRules), style: hit(styleRules) };
}
const tagCache = new Map(items.map((r) => [r.key, inferTags(r)]));
const sceneNames = sceneRules.map(([n]) => n);
const styleNames = styleRules.map(([n]) => n);
// Quick-search groups: chip or typed label matches any alias across title, author and
// category. These are search aids over the local catalog, not platform categories.
const quickSearch = [
  // 与采集端点 collect_xhs.py / collect_douyin.py 的 KEYWORDS 对齐：
  // 妆造、化妆教程、新娘妆、新中式妆造、汉服妆造、变妆、发型教程
  { label: '妆造', words: ['妆造', '妆容', '妆面', '仿妆', '妆教'] },
  { label: '化妆教程', words: ['化妆教程', '妆教', '教程', '跟练', '教学', '全过程', '保姆级'] },
  { label: '新娘妆', words: ['新娘', '跟妆', '秀禾', '晨袍', '婚纱', '婚礼', '敬酒'] },
  { label: '新中式妆造', words: ['新中式', '中式', '国风', '中式新娘', '敬酒', '明制'] },
  { label: '汉服妆造', words: ['汉服', '古风', '古装', '明制', '簪花', '唐风', '宋制', '魏晋'] },
  { label: '变妆', words: ['变妆', '变装', '反差', '换头', '爆改', '妆前妆后'] },
  { label: '发型教程', words: ['发型', '盘发', '编发', '马尾', '丸子头', '卷发', '扎发', '烫发', '发饰', '高颅顶'] },
];
const quickWords = (q) => quickSearch.find((g) => g.label === q)?.words || null;
// Shooting-rhythm storyboards are creative suggestions keyed to the clue's scene type.
const rhythmByScene = {
  转场: [
    ['00:00–00:03', '素颜或半成品出镜，交代妆前状态'],
    ['00:03–00:06', '保留 1–2 个化妆动作近景'],
    ['00:06–00:08', '用手 / 道具 / 转头遮挡镜头做转场'],
    ['00:08–00:12', '切到完成妆，同机位同景别'],
    ['00:12–00:15', '眼妆 / 唇妆 / 配饰特写收尾'],
  ],
  卡点: [
    ['00:00–00:02', '跟随前奏定点亮相'],
    ['00:02–00:06', '每个重拍切一个化妆步骤'],
    ['00:06–00:09', '副歌第一拍完成变装'],
    ['00:09–00:13', '卡点切换 2–3 个妆面角度'],
    ['00:13–00:15', '定格完整造型'],
  ],
  氛围: [
    ['00:00–00:04', '柔光环境空镜或侧脸铺垫'],
    ['00:04–00:09', '缓慢推进到眼妆 / 腮红细节'],
    ['00:09–00:13', '副歌处给全妆柔焦镜头'],
    ['00:13–00:15', '白纱 / 发丝 / 光影掠过收尾'],
  ],
  反差: [
    ['00:00–00:03', '日常 / 素颜状态，弱光'],
    ['00:03–00:05', '遮挡或甩头触发切换'],
    ['00:05–00:10', '浓妆 / 晚宴造型，强光对比'],
    ['00:10–00:15', '前后分屏或快速回切强化反差'],
  ],
};
function rhythmFor(s) {
  const key = Object.keys(rhythmByScene).find((k) => s.scene.includes(k));
  return rhythmByScene[key] || rhythmByScene['转场'];
}
const state = {
  page: 'home',
  slide: editor.length ? Math.floor(Date.now() / 86400000 + 8 / 24) % editor.length : 0,
  mode: 'hot',
  platform: 'all',
  category: '',
  period: 'all',
  q: '',
  limit: 12,
  kind: 'all',
  view: 'list',
  scene: '',
  style: '',
  musicScene: 'all',
  compare: [],
};
const keyStore = 'zj.workbench.v1';
let local = { saved: [], plan: [], notes: {}, dark: false, reminders: {} };
let volatile = false;
try {
  Object.assign(local, JSON.parse(localStorage.getItem(keyStore)));
} catch {
  volatile = true;
}
let toastTimer;
function toast(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 2600);
}
function persist() {
  try {
    localStorage.setItem(keyStore, JSON.stringify(local));
  } catch {
    volatile = true;
    toast('浏览器禁止存储，清单请及时导出');
  }
}
function theme() {
  document.body.classList.toggle('dark', local.dark);
  $('[data-act="theme"]').innerHTML = icon(local.dark ? 'sun' : 'moon');
}
function action(name, label, glyph, id = '', style = 'square') {
  return `<button class="${style}" data-act="${name}" data-id="${e(id)}" title="${e(label)}" aria-label="${e(label)}">${icon(glyph)}</button>`;
}
function hero() {
  if (!editor.length) return '';
  const [id, pic, title, tag, desc, , colors, names] = editor[state.slide];
  const work = byKey.get(id);
  const shades = ['唇', '颊', '眼'].map((part, i) =>
    `<span title="${colors[i * 2]}"><i style="background:${colors[i * 2]}"></i>${part} · ${names[i + 1]}</span>`,
  );
  const cover = coverImage(work, 'hero-photo');
  return `<article class="hero ${pic} ${cover ? 'has-photo' : ''}">
    ${cover || `<img src="${art[pic]}" alt="配色示意，非作品原图">`}
    ${coverButton(id)}
    <div class="copy">
      <div class="kicker">编辑配色 <i></i> ${tag}</div>
      <h2>${title}</h2><p>${desc}</p>
      <div class="swatches" aria-label="建议配色">${shades.join('')}</div>
      <div class="look-actions">
        <button class="btn accent" data-act="detail" data-id="${id}">妆容拆解 ${icon('arrow-right')}</button>
        <a href="${e(work.url)}" target="_blank" rel="noopener noreferrer" title="${platforms[work.platform]} · ${e(work.author)}">看原作 ${icon('arrow-up-right')}</a>
      </div>
    </div>
    ${editor.length > 1 ? `<div class="pages" role="group" aria-label="切换妆容">${editor.map((look, i) => `<button aria-label="${look[2]}" data-act="slide" data-id="${i}" aria-pressed="${state.slide === i}">${look[7][0]}</button>`).join('')}</div>` : ''}
  </article>`;
}
function songRow(s) {
  const i = songs.indexOf(s);
  return `<button class="song" data-act="song" data-id="${i}"><span class="record r${i % 4}"></span><span class="track"><b>${e(s.name)}</b><small>${e(s.scene)}<em>·</em>${s.rows.length} 条${s.kind === '音轨 ID' ? '同轨作品' : '标题提及'}</small></span>${icon('chevron-right')}</button>`;
}
function renderFeature() {
  $('#feature').hidden = state.page !== 'home' || !!state.q;
  if ($('#feature').hidden) {
    $('#feature').replaceChildren();
    return;
  }
  $('#feature').innerHTML =
    hero() +
    `<aside class="panel radar"><div class="between"><h2>${icon('music-2')}BGM 雷达</h2><button class="more" data-page="music">查看全部 ${icon('arrow-right')}</button></div>
  ${songs.slice(0, 3).map(songRow).join('') || '<p>暂无音乐线索</p>'}<small class="hint">标题提及仅作选曲线索，点击可看关联作品。</small></aside>`;
}
function reset() {
  Object.assign(state, {
    platform: 'all',
    category: '',
    period: 'all',
    mode: 'hot',
    limit: 12,
    kind: 'all',
    view: 'list',
    scene: '',
    style: '',
    musicScene: 'all',
    compare: [],
  });
}
const includes = (...parts) => parts.join(' ').toLowerCase().includes(state.q.toLowerCase());
const ageDays = (r) => (Date.parse(snapshot) - Date.parse(r.date)) / 86400000;
function filtered() {
  const matches = new Set(songs.filter((s) => includes(s.name, s.scene)).flatMap((s) => s.rows));
  return items
    .filter((r) => {
      if (state.page === 'saved' && !local.saved.includes(r.key)) return false;
      if (state.category && !r.cats.includes(state.category)) return false;
      if (state.platform !== 'all' && state.platform !== r.platform) return false;
      const tags = tagCache.get(r.key);
      if (state.scene && !tags.scene.includes(state.scene)) return false;
      if (state.style && !tags.style.includes(state.style)) return false;
      if (state.period !== 'all') {
        const age = ageDays(r);
        if (!(age >= 0 && age < Number(state.period))) return false;
      }
      if (state.mode === 'rise' && !(growth[r.key]?.delta > 0)) return false;
      if (state.mode === 'fresh' && !(ageDays(r) >= 0 && ageDays(r) < 7)) return false;
      if (!state.q) return true;
      const text = [r.author, r.title, ...r.cats].join(' ').toLowerCase();
      const words = quickWords(state.q);
      return (
        text.includes(state.q.toLowerCase()) ||
        matches.has(r) ||
        (words && words.some((w) => text.includes(w.toLowerCase())))
      );
    })
    .sort((a, b) => {
      if (state.mode === 'rise') return growth[b.key].delta - growth[a.key].delta;
      const date = b.date.localeCompare(a.date),
        hot = (b.likes ?? -1) - (a.likes ?? -1);
      if (state.mode === 'new') return date || hot;
      return hot || date;
    });
}
function saveBtn(id) {
  const on = local.saved.includes(id);
  return action('save', on ? '取消收藏' : '收藏作品', 'bookmark', id, 'square save' + (on ? ' on' : ''));
}
function planBtn(id, full = false) {
  const on = local.plan.includes(id);
  const label = on ? '移出清单' : '加入拍摄清单';
  return full
    ? `<button class="btn primary" data-act="add" data-id="${e(id)}">${icon(on ? 'check' : 'plus')}${label}</button>`
    : action('add', label, on ? 'check' : 'plus', id, 'square' + (on ? ' on' : ''));
}
function platform(r) {
  return `<span class="platform ${r.platform}">${platforms[r.platform]}</span>`;
}
function headline(r) {
  const title = r.title.split('#')[0].trim() || r.title.replaceAll('#', ' ').trim();
  return e(title);
}
function row(r, i) {
  const g = growth[r.key];
  const rise = state.mode === 'rise';
  return `<div class="work"><span class="rank">${String(i + 1).padStart(2, '0')}</span>
  <button class="list-cover" data-act="detail" data-id="${e(r.key)}" aria-label="查看 ${headline(r)} 详情">${coverImage(r, 'list-photo') || icon(r.platform === 'xhs' ? 'pen-line' : 'music-2')}</button>
  <button class="workname" data-act="detail" data-id="${e(r.key)}"><b>${headline(r)}</b><small>${platform(r)}${e(r.author || '作者未知')}<em>·</em>${e(r.date || '日期未知')}</small></button>
  <span class="tag">${e(state.category || r.cats[0] || '待分类')}</span>
  <span class="likes" title="${rise ? g.hours.toFixed(1) + ' 小时增赞' : e(r.likes) + ' 赞'}">${rise ? '+' : icon('heart')}${fmt(rise ? g.delta : r.likes)}</span>
  <div class="ops">${saveBtn(r.key)}${planBtn(r.key)}</div></div>`;
}
function tagChips(r) {
  const t = tagCache.get(r.key);
  const chips = [...t.scene, ...t.style].slice(0, 3);
  return chips.length ? `<span class="inferred">${chips.map((c) => `<i>${e(c)}</i>`).join('')}</span>` : '';
}
function card(r, i) {
  const g = growth[r.key];
  const rise = state.mode === 'rise';
  const picked = state.compare.includes(r.key);
  return `<article class="card ${r.platform}">
    <div class="card-top">${platform(r)}<span class="card-rank">${String(i + 1).padStart(2, '0')}</span>
      ${state.view === 'compare' ? `<label class="pick"><input type="checkbox" data-act="pick" data-id="${e(r.key)}" ${picked ? 'checked' : ''} aria-label="加入对比"></label>` : ''}</div>
    <button class="card-body" data-act="detail" data-id="${e(r.key)}">
      ${coverImage(r, 'photo-cover') || `<span class="card-cover ${r.platform}">${icon(r.platform === 'xhs' ? 'pen-line' : 'music-2')}<em>${e(r.cats[0] || '妆造')}</em></span>`}
      <b>${headline(r)}</b>
      <small>${e(r.author || '作者未知')} · ${e(r.date || '日期未知')}</small>
      ${tagChips(r)}
    </button>
    <div class="card-foot"><span class="likes">${rise ? '+' : icon('heart')}${fmt(rise ? g?.delta : r.likes)}</span>
      <div class="ops">${saveBtn(r.key)}${planBtn(r.key)}</div></div>
  </article>`;
}
function compareDialog() {
  const rows = state.compare.map((k) => byKey.get(k)).filter(Boolean);
  if (rows.length < 2) return toast('请至少勾选 2 条作品再对比');
  const cell = (label, get) => `<tr><th>${label}</th>${rows.map((r) => `<td>${get(r)}</td>`).join('')}</tr>`;
  show(
    `妆造对比 · ${rows.length} 条`,
    `<p>并排查看参考要点。场景 / 风格为标题推断，仅供选题参考。</p>
    <div class="compare-wrap"><table class="compare"><thead><tr><th></th>${rows.map((r) => `<th>${platform(r)}<b>${headline(r)}</b></th>`).join('')}</tr></thead><tbody>
    ${cell('作者', (r) => e(r.author || '未知'))}
    ${cell('发布', (r) => e(r.date || '未知'))}
    ${cell('点赞', (r) => fmt(r.likes))}
    ${cell('分类', (r) => e(r.cats.join(' / ') || '—'))}
    ${cell('场景·风格', (r) => { const t = tagCache.get(r.key); return e([...t.scene, ...t.style].join(' / ') || '—'); })}
    ${cell('借鉴点', (r) => e(r.point || '—'))}
    </tbody></table></div>
    <div class="dialog-actions">${rows.map((r) => `<a class="btn" target="_blank" rel="noopener noreferrer" href="${e(r.url)}">原作 ${icon('arrow-up-right')}</a>`).join('')}<button class="btn" data-act="compare-clear">清空对比</button></div>`,
  );
}
const official = { xhs: 'https://www.xiaohongshu.com/explore', douyin: 'https://www.douyin.com/' };
function today() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
function daysLeft(id) {
  const day = local.reminders[id];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  // Compare local calendar days, not elapsed hours across daylight saving changes.
  return (Date.parse(day) - Date.parse(today())) / 86400000;
}
function dueSoon(id) {
  const days = daysLeft(id);
  return days !== null && days <= 3;
}
function updateBadge() {
  const count = Object.keys(official).filter(
    (id) => dueSoon(id) || ['required', 'expired', 'no_scope'].includes(syncStatus?.accounts?.[id]?.state),
  ).length;
  $('#due').hidden = !count;
  $('#due').textContent = count || '';
  $('#due').title = `${count} 个平台需要检查`;
}
const accessLabels = {
  unknown: '待核验',
  authorized: '可查询',
  expired: '授权已过期',
  required: '需授权',
  no_scope: '缺少搜索权限',
  unavailable: '服务不可用',
};
function authorizationSlot(id) {
  const a = syncStatus?.accounts?.[id];
  const label = !providers.includes(id) ? '未接入' : accessLabels[a?.state] || '待核验';
  const renew = a && ['required', 'expired', 'no_scope'].includes(a.state);
  return `<div class="between auth-slot" data-platform="${id}"><span>授权数据服务</span><small>${label}</small></div>
    ${a?.expires ? `<p>授权有效期至 ${showTime(a.expires)}（北京时间）</p>` : ''}
    ${renew ? `<p><a class="btn primary" target="_blank" rel="noopener noreferrer" href="${e(a.authorize)}">${a.state === 'expired' ? '重新授权' : '前往授权'} ${icon('arrow-up-right')}</a></p>` : ''}`;
}
async function remoteSearch(button) {
  const keyword = state.q,
    platform = state.platform;
  button.disabled = true;
  button.textContent = '查询中…';
  try {
    const response = await fetch('/api/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Studio': 'search' },
      body: JSON.stringify({ keyword, platform }),
    });
    if (response.status === 429) return toast('后台正在查询，请稍后再试');
    if (!response.ok) throw Error();
    const result = await response.json();
    if (!button.isConnected) return;
    const counts = Object.entries(result.accounts)
      .map(
        ([id, a]) =>
          `${platforms[id]} · ${a.state === 'authorized' ? a.count + ' 条' : accessLabels[a.state]}`,
      )
      .join('　');
    show(
      `授权查询 · ${keyword}`,
      `<p>${e(counts)}</p><p>仅展示本次查询结果，不改变后台监控词。</p>${result.items.map((r) => `<div class="linked"><a target="_blank" rel="noopener noreferrer" href="${e(r.url)}">${e(r.title)} ${icon('arrow-up-right')}<small>${platforms[r.platform]} · ${e(r.author)} · ${fmt(r.likes)} 赞</small></a></div>`).join('')}<div class="dialog-actions"><button class="btn" data-page="accounts">查看授权状态</button></div>`,
    );
    checkSync();
  } catch {
    toast('授权查询未完成，请检查数据服务和关键词');
  } finally {
    button.disabled = false;
    button.textContent = '查询授权来源';
  }
}
function accountCard(id) {
  const days = daysLeft(id);
  const name = platforms[id];
  const summary =
    days === null
      ? '未设置提醒'
      : days < 0
        ? `检查日已过 ${-days} 天`
        : days === 0
          ? '今天检查'
          : `还有 ${days} 天`;
  return `<article class="account-card panel">
    <div class="identity"><span class="${id}">${icon(id === 'xhs' ? 'pen-line' : 'music-2')}</span>
    <div><h2>${name}</h2><small>${new URL(official[id]).hostname}</small></div></div>
    ${authorizationSlot(id)}
    <div class="schedule between ${dueSoon(id) ? 'due' : ''}">
      <div><small>${days === null ? '下次检查' : `检查日 · ${e(local.reminders[id])}`}</small><b>${summary}</b></div>
      <button data-act="schedule" data-id="${id}">${icon('calendar-days')}${days === null ? '设置日期' : '修改日期'}</button>
    </div>
    <div class="account-actions">
      ${days !== null && days >= 0 ? `<button data-act="calendar" data-id="${id}">${icon('download')}导出日历</button>` : ''}
      <a class="btn primary" href="${official[id]}" target="_blank" rel="noopener noreferrer">打开${name}官网 ${icon('arrow-up-right')}</a>
    </div>
  </article>`;
}
function editDate(id) {
  const day = local.reminders[id];
  show(
    `${platforms[id]} · 检查提醒`,
    `<form id="date-form" data-id="${id}">
    <label>下次检查日或已知到期日<input required type="date" min="${today()}" max="9999-12-31" value="${e(day || today())}"></label>
    <p>提前 3 天在妆笺导航栏提醒。登录或续期后，可在这里修改日期。</p>
    <div class="dialog-actions">${day ? `<button type="button" class="btn" data-act="clear-date" data-id="${id}">清除提醒</button>` : ''}
    <button class="btn primary" type="submit">保存提醒</button></div></form>`,
  );
}
function saveDate(id, day) {
  if (day) local.reminders[id] = day;
  else delete local.reminders[id];
  modal.close();
  persist();
  render();
  if (!volatile) toast(`${platforms[id]}提醒已${day ? '保存' : '清除'}`);
}
function exportCalendar(id) {
  const days = daysLeft(id);
  if (days === null || days < 0) return;
  const date = local.reminders[id].replaceAll('-', '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const summary = `妆笺：检查${platforms[id]}登录状态`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zhuangjian//Reminders//ZH',
    'BEGIN:VEVENT',
    `UID:zhuangjian-${id}-${date}@local`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${date}T090000`,
    `DTEND:${date}T091500`,
    `SUMMARY:${summary}`,
    `URL:${official[id]}`,
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' }));
  link.download = `妆笺-${platforms[id]}-${date}.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
let syncStatus = null;
let syncTimer;
const showTime = (value) => (value ? e(value.slice(0, 16).replace('T', ' ')) : '暂无');
function renderSync() {
  const panel = $('#sync-panel');
  const s = syncStatus;
  const changed = s?.revision && s.revision !== revision;
  const accounts = state.page === 'accounts';
  panel.hidden = !online || (!accounts && !changed && !s?.error);
  if (panel.hidden) return;
  if (!s) {
    panel.textContent = '正在读取同步状态…';
    return;
  }
  if (s.unavailable) {
    panel.innerHTML = `<div class="between">暂时无法连接同步服务，仍可浏览当前作品。<button class="btn" data-act="status">重新连接</button></div>`;
    return;
  }
  const result = !s.success
    ? '等待首次同步'
    : s.added || s.changed || s.removed
      ? `新增 ${s.added} · 变更 ${s.changed} · 移除 ${s.removed}`
      : '与上次相同，暂无新增';
  const headline = changed
    ? '作品库有新版本'
    : s.busy
      ? '正在检查作品库…'
      : s.error
        ? '本次同步失败'
        : '作品库定时同步';
  panel.innerHTML = `<div class="between"><h2>${icon('clock-3')}${headline}</h2>
    ${changed ? '<button class="btn primary" data-act="reload">载入最新作品</button>' : `<button class="btn primary" data-act="sync" ${s.busy ? 'disabled' : ''}>${s.busy ? '正在同步…' : '立即同步'}</button>`}</div>
    ${s.error ? `<p class="sync-error">${e(s.error)}</p>` : ''}
    <p>${e(s.source)}　·　每 ${s.minutes} 分钟检查一次　·　上游数据时间 ${showTime(s.updated)}</p>
    <p>最近成功结果：${e(result)}。共 ${s.count} 条作品。</p>
    <p>${s.keywords ? `定时监控：${s.keywords.map(e).join('、')}。仅查询获授权的平台，未返回的旧作品会保留。` : '搜索范围是已同步的作品，不是平台全站。'}</p>
    <div class="sync-times"><span>上次检查　${showTime(s.checked)}</span><span>上次成功　${showTime(s.success)}</span><span>下次检查　${showTime(s.next)}</span><small>北京时间</small></div>`;
}
async function checkSync(manual = false) {
  if (!online) return;
  clearTimeout(syncTimer);
  try {
    if (manual) {
      const result = await fetch('/api/refresh', { method: 'POST', headers: { 'X-Studio': 'refresh' } });
      if (result.status === 429) toast('正在同步或距离上次操作不足一分钟');
      else if (!result.ok) throw new Error('refresh');
      else toast('已开始检查最新数据');
    }
    const response = await fetch('/api/status', { cache: 'no-store' });
    if (!response.ok) throw new Error('status');
    syncStatus = await response.json();
  } catch {
    syncStatus = { unavailable: true, error: '连接中断' };
  }
  renderSync();
  if (providers.length && state.page === 'accounts') renderContent();
  updateBadge();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(checkSync, syncStatus.busy ? 1500 : 60000);
}
function renderContent() {
  const host = $('#content');
  if (state.page === 'accounts') {
    host.innerHTML = `<div class="accounts">${Object.keys(official).map(accountCard).join('')}</div>
      <div class="account-info"><strong>${providers.length ? '验证与恢复查询' : '当前数据来源'}</strong>
      <p>${providers.length ? '授权失效后，该平台暂停查询。点击卡片中的授权入口，在服务提供方完成验证后返回，点「立即同步」重新核验。' : '当前仅能搜索作品库。平台内容查询需要获准的搜索接口，登录官网不会授权妆笺。'}</p>
      <p>手动日期只作提醒，不代表授权状态。${volatile ? '本机存储不可用，关闭后提醒会丢失。' : '提醒仅保存在此浏览器，提前 3 天在导航栏提示。'}</p>
      <p>关闭网页后也想收到提醒？请将导出的文件导入日历，提醒时间为检查日 09:00。改期或清除时请同步修改日历。</p></div>`;
    return;
  }
  if (state.page === 'music') {
    const rhythmOf = (s) => Object.keys(rhythmByScene).find((k) => s.scene.includes(k)) || '转场';
    const group = songs.filter(
      (s) =>
        (state.kind === 'all' || state.kind === s.kind) &&
        (state.musicScene === 'all' || rhythmOf(s) === state.musicScene) &&
        includes(s.name, s.scene, ...s.rows.map((r) => r.title + ' ' + r.author)),
    );
    const sceneOpts = { all: '全部节奏', ...Object.fromEntries(Object.keys(rhythmByScene).map((k) => [k, k + '类'])) };
    host.innerHTML = `<div class="between musicbar"><p>按关联作品数排序，标题提及不代表使用了同一音轨。点开可看拍摄分镜。</p><div class="selects">${field('线索类型', { all: '全部类型', 标题线索: '标题线索', '音轨 ID': '音轨 ID' }, state.kind, 'kind')}${field('拍摄节奏', sceneOpts, state.musicScene, 'musicScene')}</div></div><div class="panel music-list">${group.map(songRow).join('') || '<div class="empty">没有匹配的音乐。音轨分组需接入 music_id。</div>'}</div>`;
    return;
  }
  const rows = filtered();
  const modes = { hot: '热门', new: '最新', fresh: '近7天', rise: '24h 飙升' };
  const rise = state.mode === 'rise';
  const grid = state.view !== 'list';
  const views = { list: '列表', grid: '卡片', compare: '对比' };
  const sceneOpts = { '': '全部场景', ...Object.fromEntries(sceneNames.map((n) => [n, n])) };
  const styleOpts = { '': '全部风格', ...Object.fromEntries(styleNames.map((n) => [n, n])) };
  const body = rows.slice(0, state.limit);
  const listHtml = body.map(row).join('');
  const gridHtml = `<div class="cards">${body.map(card).join('')}</div>`;
  const inner = body.length ? (grid ? gridHtml : listHtml) : '';
  const emptyHtml = `<div class="empty"><b>${rise && !Object.keys(growth).length ? '还没有可比较的点赞记录' : state.page === 'saved' && !local.saved.length ? '还没有收藏' : '没有符合条件的作品'}</b><p>${rise ? '同一作品相隔 20–28 小时的两次观测才能计算增量，累计赞不作增量。' : '试试其他关键词、场景或风格，或回到全部作品。'}</p><button class="btn primary" data-page="works">浏览妆造库</button></div>`;
  host.innerHTML = `<div class="quick-search" role="group" aria-label="快捷搜索">${quickSearch
    .map(
      (g) =>
        `<button data-act="quick" data-id="${e(g.label)}" aria-pressed="${state.q === g.label}">${e(g.label)}</button>`,
    )
    .join('')}<small>按同义词一起搜，再点一次取消</small></div>
  <div class="between section-title"><div class="section-left"><h2>${state.page === 'home' ? icon('flame') + (state.q ? '搜索结果' : '妆造风向榜') : '作品列表'}</h2><small>${rows.length} 条</small></div><div class="modes">${Object.entries(
    modes,
  )
    .map(
      ([key, v]) =>
        `<button data-act="mode" data-id="${key}" aria-pressed="${key === state.mode}">${v}</button>`,
    )
    .join('')}</div></div>
  <div class="between filters"><div class="pills">${['', ...categories].map((c) => `<button data-act="cat" data-id="${e(c)}" aria-pressed="${c === state.category}">${e(c || '全部')}</button>`).join('')}</div><div class="selects">${field('平台', { all: '全部平台', ...platforms }, state.platform, 'platform')}${field('发布时间', { all: '全部时间', 7: '近 7 天', 30: '近 30 天' }, state.period, 'period')}</div></div>
  <div class="between subfilters"><div class="selects">${field('场景（标题推断）', sceneOpts, state.scene, 'scene')}${field('风格（标题推断）', styleOpts, state.style, 'style')}</div><div class="view-toggle" role="group" aria-label="视图">${Object.entries(views).map(([k, v]) => `<button data-act="view" data-id="${k}" aria-pressed="${k === state.view}">${v}</button>`).join('')}</div></div>
  ${state.view === 'compare' ? `<div class="between compare-bar"><span>已选 ${state.compare.length} 条，勾选 2–4 条后点对比。</span><div><button class="btn primary" data-act="compare-open" ${state.compare.length < 2 ? 'disabled' : ''}>对比所选</button><button class="btn" data-act="compare-clear">清空</button></div></div>` : ''}
  ${providers.length && ['home', 'works'].includes(state.page) && (state.platform === 'all' || providers.includes(state.platform)) ? `<div class="between remote-search"><span>下方是库内结果。输入关键词后可另查${state.platform === 'all' ? providers.map((id) => platforms[id]).join('、') : platforms[state.platform]}，只应用平台筛选。</span><button class="btn primary" data-act="remote" ${!state.q || [...state.q].length > 64 ? 'disabled' : ''}>查询授权来源</button></div>` : ''}
  ${rise ? `<p class="notice">按前后两次实测增赞排序，仅列正增长。${asOf ? '统计截至 ' + e(asOf.slice(0, 16).replace('T', ' ')) : ''}</p>` : ''}
  ${state.mode === 'fresh' ? '<p class="notice">近 7 天发布、按累计点赞排序；不是实时增速榜。</p>' : ''}
  <div class="panel results ${grid ? 'grid' : ''}">${inner || emptyHtml}
  ${rows.length > state.limit ? `<button class="load" data-act="load">再看 ${Math.min(12, rows.length - state.limit)} 条 ${icon('chevron-down')}</button>` : ''}</div>`;
}
function render() {
  document
    .querySelectorAll('nav button')
    .forEach((b) => b.setAttribute('aria-current', b.dataset.page === state.page ? 'page' : 'false'));
  $('h1').textContent = {
    home: '今日灵感',
    works: '妆造库',
    music: 'BGM 雷达',
    saved: '我的收藏',
    accounts: '账号管理',
  }[state.page];
  updateBadge();
  renderSync();
  $('.search').hidden = state.page === 'accounts';
  $('#meta').innerHTML =
    state.page === 'accounts'
      ? online
        ? '数据同步 · 平台授权'
        : '离线快照 · 本机提醒'
      : `<button data-act="about">${icon('calendar-days')}${e(updated.slice(0, 16).replace('T', ' '))} 快照 <em>·</em> ${items.length} 条作品 ${icon('info')}</button>`;
  $('#count').textContent = local.plan.length || '';
  renderFeature();
  renderContent();
}
const modal = $('dialog');
function show(title, html) {
  modal.innerHTML = `<div class="between dialoghead"><h2 id="dialogTitle">${e(title)}</h2>${action('close', '关闭', 'x')}</div><div class="body">${html}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function detail(id) {
  const r = byKey.get(id),
    edit = editor.find((a) => a[0] === id),
    g = growth[id];
  const match = songs.filter((s) => s.rows.includes(r));
  show(
    edit ? '妆容拆解' : '作品详情',
    `
    <div class="detail-cover"><div class="by">${platform(r)} ${e(r.author)}　${e(r.date)}</div>${coverButton(id)}</div>
    ${coverImage(r, 'reference')}<h3>${e(r.title)}</h3>
    <small>${r.likes == null ? '点赞待确认' : r.likes.toLocaleString('zh-CN') + ' 赞'}　${e(r.cats.join(' / '))}</small>
    ${g ? `<p>实测 ${g.hours.toFixed(1)} 小时 ${g.delta > 0 ? '+' : ''}${g.delta} 赞，观测于 ${e(g.at.slice(0, 16).replace('T', ' '))}</p>` : ''}
    ${edit ? `<h4>建议配色 · 非原图取色</h4><div class="palette">${edit[6].map((c) => `<span><i style="background:${c}"></i>${c}</span>`).join('')}</div><h4>拍摄建议</h4><p>${edit[5]}</p>` : ''}
    ${r.point ? `<h4>原库借鉴点</h4><p>${e(r.point)}</p>` : ''}
    ${match.map(songRow).join('')}
    <div class="dialog-actions"><a class="btn" target="_blank" rel="noopener noreferrer" href="${e(r.url)}">查看原作 ${icon('arrow-up-right')}</a>${saveBtn(id)}${planBtn(id, true)}</div>`,
  );
}
function song(i) {
  const s = songs[i];
  const rhythm = rhythmFor(s);
  show(
    s.name,
    `<small>${s.kind} · ${e(s.scene)} · ${new Set(s.rows.map((r) => r.author)).size} 位作者</small><h4>拍摄思路</h4><p>${e(s.tip)}</p>
  <h4>拍摄分镜 · 创意建议（约 15 秒）</h4><p>节奏为通用模板，实际卡点请以原曲为准。</p>
  <table class="rhythm"><tbody>${rhythm.map(([t, d]) => `<tr><th>${e(t)}</th><td>${e(d)}</td></tr>`).join('')}</tbody></table>
  <div class="dialog-actions"><button class="btn primary" data-act="rhythm-plan" data-id="${i}">${icon('clapperboard')}把分镜写进清单</button></div>
  <h4>关联作品</h4><p>点击作品查看详情，前往原平台试听并确认授权。</p>${s.rows.map((r) => `<div class="linked"><button data-act="detail" data-id="${e(r.key)}">${e(r.title)}<small>${e(r.author)}　${fmt(r.likes)} 赞</small></button>${planBtn(r.key)}</div>`).join('')}`,
  );
}
function rhythmToPlan(i) {
  const s = songs[i];
  const first = s.rows[0];
  if (!first) return toast('该线索暂无关联作品');
  if (!local.plan.includes(first.key)) local.plan.push(first.key);
  const block = `BGM 参考：${s.name}（${s.scene}）\n分镜：\n` + rhythmFor(s).map(([t, d]) => `${t} ${d}`).join('\n');
  local.notes[first.key] = [local.notes[first.key], block].filter(Boolean).join('\n');
  persist();
  render();
  modal.close();
  toast('已把分镜写入拍摄清单');
}
function plan() {
  show(
    '拍摄清单',
    `<p>${volatile ? '浏览器存储不可用，请及时导出。' : '保存在当前浏览器，可导出文字版带到拍摄现场。'}</p>${local.plan
      .map((id) => {
        const r = byKey.get(id);
        return `<div class="plan"><div class="between"><b>${r ? headline(r) : '原作品已不在本期快照中'}</b>${action('remove', '移除', 'trash-2', id)}</div><textarea rows="3" aria-label="拍摄笔记" data-note="${e(id)}" placeholder="写下妆面重点、镜头、BGM…">${e(local.notes[id])}</textarea></div>`;
      })
      .join(
        '',
      )}${local.plan.length ? `<button class="btn primary" data-act="export">${icon('download')} 导出清单</button>` : '<div class="empty">点击作品旁的 ＋，把想拍的妆造放到这里。</div>'}`,
  );
}
function exportPlan() {
  const lines = local.plan.map((id, i) => {
    const row = byKey.get(id);
    const tags = row ? tagCache.get(row.key) : null;
    const tagLine = tags && [...tags.scene, ...tags.style].length ? `场景/风格（推断）：${[...tags.scene, ...tags.style].join('、')}\n` : '';
    return `${i + 1}. ${row?.title || id}\n${row ? `${platforms[row.platform]} · ${row.author || ''} · ${row.date || ''}\n` : ''}${tagLine}${row?.url || ''}\n${local.notes[id] || ''}`;
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob(['﻿妆笺 · 拍摄清单\n导出时间：' + new Date().toLocaleString('zh-CN') + '\n\n' + lines.join('\n\n')], { type: 'text/plain;charset=utf-8' }),
  );
  a.download = '妆笺-拍摄清单.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function about() {
  show(
    '数据与使用说明',
    `<p>${online ? '数据源更新时间' : '离线快照'}：${e(updated)}。当前作品库含抖音 ${items.filter((r) => r.platform === 'douyin').length} 条、小红书 ${items.filter((r) => r.platform === 'xhs').length} 条。非实时全网榜单。</p><h4>榜单口径</h4><p>热门按累计点赞，最新按发布日期，近7天为快照前 7 天内发布按点赞排序，飙升按同一作品相隔 20–28 小时的点赞差。切换平台可看各自独立排名。卡片 / 对比视图便于并排选题。</p><h4>场景与风格标签</h4><p>场景、风格标签由标题关键词推断，仅供选题参考，不是平台官方分类，可能有误判或遗漏。</p><h4>快捷搜索</h4><p>「异域风 / 沙丽 / 妆造教程 / 仿妆」快捷词按同义词组一起匹配库内标题、作者和分类；也可以直接在搜索框输入这些词。未命中的词照常按字面搜索，且只查当前已同步库，不代表平台上的全部内容。</p><h4>选曲和配色</h4><p>标题线索按关键词匹配，不代表同一首歌；音轨 ID 仅在同平台内聚合。分镜节奏为通用创意模板，实际卡点以原曲为准。首页在打开时按北京时间轮换编辑选题，不是当天热榜。试色图是原创配色示意，不是作者原图或产品实测；点「看原作」可查看对应作品。查看原作需要联网，部分内容需在平台内搜索标题。</p><h4>本地保存</h4><p>收藏与清单不上传。换设备、移动文件或清理浏览器数据可能导致记录不可见，请及时导出清单。</p>`,
  );
}
function toggle(list, id) {
  const i = list.indexOf(id);
  if (i < 0) list.push(id);
  else list.splice(i, 1);
  return i < 0;
}
function navigate() {
  const target = location.hash.slice(1);
  state.page = ['accounts', 'saved', 'works', 'music'].includes(target) ? target : 'home';
  modal.close();
  reset();
  state.q = $('.search input').value = '';
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navigate);
modal.addEventListener('submit', (event) => {
  event.preventDefault();
  if (event.target.id === 'date-form')
    saveDate(event.target.dataset.id, event.target.querySelector('input').value);
});
document.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  const { page, act, id } = b.dataset;
  if (page) {
    if (location.hash !== '#' + page) history.pushState(null, '', '#' + page);
    navigate();
    return;
  }
  switch (act) {
    case 'remote':
      remoteSearch(b);
      break;
    case 'reload':
      location.reload();
      break;
    case 'status':
      checkSync();
      break;
    case 'sync':
      b.disabled = true;
      checkSync(true);
      break;
    case 'schedule':
      editDate(id);
      break;
    case 'calendar':
      exportCalendar(id);
      break;
    case 'clear-date':
      saveDate(id, '');
      break;
    case 'theme':
      local.dark = !local.dark;
      theme();
      persist();
      break;
    case 'slide':
      state.slide = Number(id);
      renderFeature();
      $('.pages [aria-pressed=true]').focus({ preventScroll: true });
      break;
    case 'quick':
      state.q = state.q === id ? '' : id;
      $('.search input').value = state.q;
      state.limit = 12;
      renderFeature();
      renderContent();
      break;
    case 'cat':
      state.category = id;
      state.limit = 12;
      renderContent();
      break;
    case 'mode':
      state.mode = id;
      state.limit = 12;
      renderContent();
      break;
    case 'view':
      state.view = id;
      state.limit = 12;
      if (id !== 'compare') state.compare = [];
      renderContent();
      break;
    case 'compare-open':
      compareDialog();
      break;
    case 'compare-clear':
      state.compare = [];
      modal.close();
      renderContent();
      break;
    case 'rhythm-plan':
      rhythmToPlan(Number(id));
      break;
    case 'load':
      state.limit += 12;
      renderContent();
      break;
    case 'cover':
      coverDialog(id);
      break;
    case 'choose-photo':
      $('#photo-file').click();
      break;
    case 'choose-folder':
      $('#photo-folder').click();
      break;
    case 'remove-photo':
      updateCovers('remove');
      break;
    case 'detail':
      detail(id);
      break;
    case 'song':
      song(Number(id));
      break;
    case 'plan':
      plan();
      break;
    case 'export':
      exportPlan();
      break;
    case 'close':
      modal.close();
      break;
    case 'about':
      about();
      break;
    case 'save':
    case 'add':
    case 'remove': {
      const saving = act === 'save';
      const now = toggle(saving ? local.saved : local.plan, id);
      if (!saving && now && local.notes[id] === undefined) {
        const track = songs.find((s) => s.rows.includes(byKey.get(id)));
        local.notes[id] = [
          editor.find((a) => a[0] === id)?.[5],
          track && `BGM 参考：${track.name}。${track.tip}`,
        ]
          .filter(Boolean)
          .join('\n');
      }
      persist();
      render();
      if (act === 'remove') plan();
      else if (modal.open) b.outerHTML = saving ? saveBtn(id) : planBtn(id, b.classList.contains('primary'));
      else if (!volatile)
        toast(saving ? (now ? '已收藏' : '已取消收藏') : now ? '已加入拍摄清单' : '已移出清单');
      break;
    }
  }
});
$('input').addEventListener('input', (event) => {
  state.q = event.target.value.trim();
  state.limit = 12;
  renderFeature();
  renderContent();
});
$('#content').addEventListener('change', (event) => {
  const t = event.target;
  if (t.dataset.act === 'pick') {
    const key = t.dataset.id;
    if (t.checked) {
      if (state.compare.length >= 4) {
        t.checked = false;
        return toast('最多对比 4 条');
      }
      if (!state.compare.includes(key)) state.compare.push(key);
    } else state.compare = state.compare.filter((k) => k !== key);
    renderContent();
    return;
  }
  state[t.id] = t.value;
  state.limit = 12;
  renderContent();
});
modal.addEventListener('input', (event) => {
  if (event.target.matches('textarea')) {
    local.notes[event.target.dataset.note] = event.target.value;
    persist();
  }
});
modal.addEventListener('click', (event) => {
  if (event.target === modal) modal.close();
});
function refreshDay() {
  updateBadge();
  if (state.page === 'accounts') renderContent();
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  setTimeout(refreshDay, next - now + 1000);
}
modal.addEventListener('change', handleCoverFile);
document.addEventListener('paste', pasteCover);
theme();
navigate();
startCovers();
refreshDay();
checkSync();
