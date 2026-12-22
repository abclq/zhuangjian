(() => {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {
  search:'M21 21l-5.2-5.2 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  filter:'M3 7h5m4 0h9M3 17h9m4 0h5M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M16 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  grid:'M3 3h7v9H3zM14 3h7v5h-7zM3 16h7v5H3zM14 12h7v9h-7z',
  sun:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  bookmark:'M6 3h12a1 1 0 0 1 1 1v17l-7-4.8L5 21V4a1 1 0 0 1 1-1z',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5m0-9v.4',
  sort:'M7 3v18m-4-4 4 4 4-4M17 21V3m-4 4 4-4 4 4',
  heart:'M12 21C1 14 1 9 3.5 5.8 6 2.6 10 3.8 12 6.3c2-2.5 6-3.7 8.5-.5C23 9 23 14 12 21Z',
  close:'M5 5l14 14M19 5 5 19', check:'M4 12l5 5L20 6', plus:'M12 4v16M4 12h16',
  folder:'M2.5 6a2 2 0 0 1 2-2H10l2.5 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2Z',
  zoom:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6', link:'M6 18 18 6M7 6h11v11',
  next:'m9 5 7 7-7 7', prev:'m15 5-7 7 7 7', up:'M12 20V4m-7 7 7-7 7 7'
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[name]}"/></svg>`;
$$('[data-i]').forEach(i=>i.innerHTML=icon(i.dataset.i));
const detail=$('#detail'),sheet=$('#sheet'),viewer=$('#viewer'),feed=$('#feed'),q=$('#q');
const names={douyin:'抖音',xhs:'小红书'};
const datestr = ()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const pretty=n=>n==null?'':n>=10000?+(n/10000).toFixed(1)+'万':String(n);
const storage='zhuangjian.boards.v1';
const blank=()=>({boards:['我的灵感'],pins:{}});
let lib=blank(), canSave=true, tab='all', board='', active={}, draft={}, sort='smart';
let items=[], index=new Map(), meta={}, shown=[], picks=[], current, sequence=[], back=[], quick=[], activeDay='', loading=false;
let columns=[], heights=[], loaded=0, toastTimer;
const ledge = name=>Object.values(lib.pins).filter(p=>p.board===name).length;
function toast(s){
  const el=$('#toast'); (document.querySelector('#sheet[open]')||document.querySelector('#detail[open]')||document.body).append(el);
  el.textContent=s;el.className='show';clearTimeout(toastTimer);toastTimer=setTimeout(()=>{el.className='';document.body.append(el)},2400);
}
function validate(v){
  if(!Array.isArray(v?.boards)||!v.boards.length||v.boards.some(b=>typeof b!=='string'||!b.trim()||b.length>30)||!v.pins||typeof v.pins!=='object'||Array.isArray(v.pins))throw Error('invalid');
  for(const [k,p] of Object.entries(v.pins))if(!/^(xhs|douyin)-[a-zA-Z0-9_-]+$/.test(k)||!v.boards.includes(p.board)||typeof p.note!=='string'||p.note.length>1200||!Number.isFinite(p.at))throw Error('invalid');
  return v;
}
try{const saved=localStorage.getItem(storage);if(saved)lib=validate(JSON.parse(saved))}catch{canSave=false}
function change(fn){
  try{if(!canSave)throw Error(); const copy=JSON.parse(JSON.stringify(lib));fn(copy);localStorage.setItem(storage,JSON.stringify(validate(copy)));lib=copy;return true}
  catch{toast('保存失败，请检查本机浏览器存储权限或空间');return false}
}
const groups=()=>({'平台':['抖音','小红书'],'素材':['有图片','教程'],...Curate.facets});
function normalize(raw,manifest){
  const platform=raw.platform==='xhs'?'xhs':'douyin',key=platform+'-'+raw.id;
  const info=manifest[key];let url='';
  try{const u=new URL(raw.url);if(u.protocol==='https:'&&['www.douyin.com','www.xiaohongshu.com','www.iesdouyin.com','v.douyin.com','xhslink.com'].includes(u.hostname))url=u.href}catch{}
  const has=Array.isArray(info)&&info[0]>0&&info[1]>0&&/^[a-z0-9-]+$/i.test(key);
  const root=has?'previews/'+key:'';
  const item=Curate.enrich({...raw,platform,key,url,cover:has?root+'-sm.webp':'',full:has?root+'-full.webp':'',ratio:has?info[0]/info[1]:1,frame:info?.[2]==='frame',title:String(raw.title||'妆造参考').replace(/\s+/g,' ').trim(),cats:raw.cats||[]});
  item.facets['平台']=[names[platform]];
  item.facets['素材']=[...(item.cover?['有图片']:[]),...(item.cats.includes('教程')||/妆教|教程|教学/.test(item.title)?['教程']:[])];
  item.search=[item.title,item.author,item.point,...item.tags,...item.cats,names[platform]].join(' ').toLowerCase();
  return item;
}
function curate(){
  activeDay=datestr();picks=Curate.daily(items,activeDay,12);
  const preferred=['新娘','新中式','古风','日常','清透','眼妆','发型','底妆','写真','韩系','变妆','教程','修容','编发','唇妆','穿搭'];
  quick=preferred.filter(t=>items.some(i=>i.tags.includes(t)||i.facets['素材'].includes(t)));
}
async function jsonFile(file){const r=await fetch(file,{cache:'no-store',signal:AbortSignal.timeout(16000)});if(!r.ok)throw Error();return r.json()}
async function load(){
  if(loading)return;loading=true;
  try{
    const [data,covers]=await Promise.all([jsonFile('data.json'),jsonFile('previews/index.json').catch(()=>({}))]);
    if(!Array.isArray(data.items)||!data.items.length)throw Error();
    const records=data.items.map(r=>normalize(r,covers));
    index=new Map(records.map(i=>[i.key,i]));items=[...index.values()];meta=data.meta||{};curate();render(false);
    if(!canSave)toast('本机收藏不可用，请检查浏览器存储权限');
  }catch(e){console.error('Gallery load failed',e.name);$('#notice').hidden=false;$('#notice').innerHTML='<p>暂时读不到素材，请检查局域网连接。</p><button class="outline" data-action="reload">重新加载</button>'}
  finally{loading=false}
}
const selected=()=>Object.values(active).flat();
function filtered(){
  const terms=q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pool=tab==='daily'?picks:items;
  const result=pool.filter(i=>{
    const pin=lib.pins[i.key];
    if(tab==='saved'&&(!pin||(board&&pin.board!==board)))return false;
    if(terms.length&&!terms.every(t=>i.search.includes(t)||pin?.note.toLowerCase().includes(t)))return false;
    return Object.entries(active).every(([g,a])=>!a.length||a.some(t=>i.facets[g]?.includes(t)));
  });
  if(sort==='likes')result.sort((a,b)=>(b.likes??-1)-(a.likes??-1));
  else if(sort==='date')result.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  else if(tab==='saved')result.sort((a,b)=>lib.pins[b.key].at-lib.pins[a.key].at);
  else if(tab==='all'){
    const ranks=new Map(picks.map((p,i)=>[p.key,i]));
    result.sort((a,b)=>Number(!!b.cover)-Number(!!a.cover)||(ranks.get(a.key)??99)-(ranks.get(b.key)??99)||(b.date||'').localeCompare(a.date||''));
  }
  return result;
}
const pill=(label,attr,pressed)=>`<button class="pill" ${attr} aria-pressed="${!!pressed}">${esc(label)}</button>`;
function render(reset=true){
  if(!items.length)return;
  if(activeDay!==datestr())curate();
  const chosen=selected();shown=filtered();
  $$('#boards, #quick').forEach(n=>{if(reset&&tab==='daily')n.scrollLeft=0});
  $$('[data-tab]').forEach(n=>n.setAttribute('aria-current',n.dataset.tab===tab?'page':'false'));
  $('#title').textContent=({all:'灵感画廊',daily:'今日精选',saved:'我的收藏'})[tab];
  $('#count').textContent=tab==='daily'?activeDay.slice(5).replace('-',' / ')+' · '+shown.length+' 条':shown.length+' 条';
  $('#sort option').textContent=tab==='saved'?'最近收藏':tab==='daily'?'精选顺序':'推荐';
  $('#sort').value=sort;
  $('#boards').hidden=tab!=='saved';
  if(tab==='saved')$('#boards').innerHTML=pill('全部收藏','data-board=""',!board)+lib.boards.map((b,i)=>pill(b+' · '+ledge(b),`data-board="${i}"`,b===board)).join('')+'<button class="pill" data-action="addBoard">'+icon('plus')+'新建收藏夹</button>'+(board?'<button class="text" data-action="manage">管理</button>':'');
  $('#quick').innerHTML=pill('全部','data-tag=""',!chosen.length)+quick.map(t=>pill(t,`data-tag="${esc(t)}"`,chosen.includes(t))).join('');
  $('#tokens').innerHTML=(chosen.length>1||chosen.some(t=>!quick.includes(t)))?chosen.map(t=>`<button data-remove="${esc(t)}">${esc(t)} ${icon('close')}</button>`).join('')+'<button data-action="clear">清空筛选</button>':'';
  $('#filter span').textContent='精筛'+(chosen.length?' '+chosen.length:'');$('#filter').classList.toggle('active',!!chosen.length);
  const emptyBoard=tab==='saved'&&!q.value&&!chosen.length;
  $('#notice').hidden=!!shown.length;
  if(!shown.length)$('#notice').innerHTML=emptyBoard?'<p>点作品右上角的书签，把喜欢的妆造收在这里。</p><button class="cta" data-action="home">去找灵感</button>':'<p>没有匹配的作品，试试少选一个条件。</p><button class="outline" data-action="reset">清空搜索和筛选</button>';
  if(reset)window.scrollTo(0,0);
  layout(reset?30:Math.max(30,loaded));
}
function layout(n){
  const num=Number(getComputedStyle(document.documentElement).getPropertyValue('--cols'))||2;
  feed.innerHTML='<div class="col"></div>'.repeat(num);columns=$$('.col');heights=Array(num).fill(0);loaded=0;append(n);
}
function append(n=24){
  const fragments=columns.map(()=>document.createDocumentFragment());
  for(const i of shown.slice(loaded,loaded+n)){
    const idx=heights.indexOf(Math.min(...heights));
    const tile=document.createElement('article');tile.className='tile';tile.dataset.key=i.key;
    const caption=i.title.split(/\s+#/)[0].trim().replace(/^#/,'')||i.title;
    const label=i.tags[0]||i.cats[0]||'妆造';
    const ratio=Math.max(.63,Math.min(1.34,i.ratio));
    const body=i.cover?`<span class="photo" style="aspect-ratio:${ratio}"><img alt="${esc(caption)}" src="${i.cover}" loading="${loaded<9?'eager':'lazy'}" decoding="async"><span class="tagline"><span>${names[i.platform]}</span><span>${i.likes!=null?icon('heart')+pretty(i.likes):''}</span></span></span>`:paper(i);
    tile.innerHTML=`<button class="open" data-open="${esc(i.key)}">${body}<span class="caption">${esc(caption)}</span></button><div class="by"><span>${esc(i.author||names[i.platform])}</span><span>${esc(tab==='saved'?lib.pins[i.key]?.board:label)}</span></div>${pinButton(i)}`;
    fragments[idx].append(tile);heights[idx]+=(i.cover?1/ratio:.83)+.36;loaded++;
  }
  fragments.forEach((f,j)=>columns[j].append(f));
  $('#more').hidden=loaded>=shown.length;$('#end').textContent=loaded&&loaded===shown.length?(tab==='daily'?'明天再来看看新的灵感':'已看完这组灵感'):'';
}
function paper(i){return `<span class="photo paper"><small>${names[i.platform]} · 原文</small><b>${esc(i.title.slice(0,35))}${i.title.length>35?'…':''}</b><em>${esc(i.date||'查看详情')}</em></span>`}
function pinButton(i,wide=false){
  const pin=lib.pins[i.key];const title=pin?'管理收藏':'收藏';
  return `<button class="${wide?'cta':'icon pin'} ${pin?'pinned':''}" aria-label="${title}" data-save="${esc(i.key)}" aria-pressed="${!!pin}">${icon('bookmark')}${wide?(pin?'已收藏':'收藏'):''}</button>`;
}
function setTab(t){tab=t;active={};board='';sort='smart';q.value='';$('#quick').scrollLeft=0;render()}
function tagSet(t){active={};if(t){const g=Object.keys(groups()).find(k=>groups()[k].includes(t));if(g)active[g]=[t]}render()}
function modal(title,html,actions=''){
  document.body.append($('#toast'));
  sheet.innerHTML=`<div class="drawerHead"><h2 id="sheetTitle">${esc(title)}</h2><button aria-label="关闭" class="icon" data-action="close">${icon('close')}</button></div><div class="sheetBody">${html}</div>${actions?`<div class="actions">${actions}</div>`:''}`;
  sheet.showModal();sheet.scrollTop=0;
}
function filters(){
  draft=JSON.parse(JSON.stringify(active));
  const options=Object.entries(groups()).map(([g,a])=>{
    const choices=a.filter(t=>items.some(i=>i.facets[g]?.includes(t)));
    return !choices.length?'':`<section class="group"><h3>${esc(g)}</h3><div class="choices">${choices.map(t=>pill(t,`data-choice="${esc(t)}" data-group="${g}"`,draft[g]?.includes(t))).join('')}</div></section>`;
  }).join('');
  modal('精细筛选',options+'<p class="subtle">同组任选，跨组同时匹配。标签来自作品文字，不推测人物脸型。</p>','<button class="outline" data-action="clearDraft">重置</button><button class="cta" data-action="apply">查看结果</button>');
}
let pinKey='', pendingBoard='';
function bookmark(key){
  pinKey=key;const pin=lib.pins[key];pendingBoard=pin?.board||board||lib.boards[0];
  modal(pin?'管理收藏':'收藏到',`<div id="folders"></div><div class="new"><input id="newName" class="field" maxlength="24" placeholder="新建收藏夹" aria-label="新建收藏夹名称"><button class="outline" data-action="create">新建</button></div><label class="subtle">我的笔记<textarea class="field" id="memo" placeholder="记下想试的配色、手法或搭配…" maxlength="1200">${esc(pin?.note)}</textarea></label>`,`${pin?'<button class="outline" data-action="unpin">取消收藏</button>':''}<button class="cta" data-action="pin">保存</button>`);
  folders();
}
function folders(){
  $('#folders').innerHTML=lib.boards.map((b,i)=>`<button class="board" data-folder="${i}" aria-pressed="${b===pendingBoard}">${icon('folder')}<span>${esc(b)}</span><small>${ledge(b)}</small>${b===pendingBoard?icon('check'):''}</button>`).join('');
}
function boardForm(edit=false){
  modal(edit?'管理收藏夹':'新建收藏夹',`<input class="field" id="newName" aria-label="收藏夹名称" placeholder="例如：法式新娘" maxlength="24" value="${esc(edit?board:'')}">`,(edit&&!ledge(board)&&lib.boards.length>1?'<button class="outline" data-action="deleteBoard">删除空夹</button>':'')+`<button class="cta" data-action="${edit?'rename':'create'}">保存</button>`);
  $('#newName').focus();
}
function storeBoard(rename){
  const name=$('#newName').value.trim();if(!name||lib.boards.includes(name)){toast('请输入不重复的收藏夹名称');return}
  if(!change(v=>{if(!rename)v.boards.push(name);else{v.boards[v.boards.indexOf(board)]=name;Object.values(v.pins).forEach(p=>{if(p.board===board)p.board=name})}}))return;
  if($('#folders')){pendingBoard=name;$('#newName').value='';folders()}
  else{board=name;sheet.close();render()}
}
function savePin(remove){
  const note=$('#memo').value.trim();
  if(!change(v=>{if(remove)delete v.pins[pinKey];else v.pins[pinKey]={note,board:pendingBoard,at:Date.now()}}))return;
  sheet.close();
  if(tab==='saved')render(false);
  else{const tile=$$('.tile').find(t=>t.dataset.key===pinKey);if(tile)tile.querySelector('.pin').outerHTML=pinButton(index.get(pinKey))}
  if(detail.open){const pos=$('.details').scrollTop,y=detail.scrollTop;openDetail(current.key,true);$('.details').scrollTop=pos;detail.scrollTop=y}
  toast(remove?'已取消收藏':'已保存到「'+pendingBoard+'」');
}
function palette(img){
  if(!$('#palette')||img!==$('#mainImg')||!img.naturalWidth)return;
  const c=document.createElement('canvas');c.width=c.height=60;
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0,60,60);
  const pixels=ctx.getImageData(0,0,60,60).data, bins=new Map();
  for(let i=0;i<pixels.length;i+=4){
    const r=pixels[i],g=pixels[i+1],b=pixels[i+2],k=(r>>5)*64+(g>>5)*8+(b>>5);
    const bin=bins.get(k)||[0,0,0,0];bin[0]+=r;bin[1]+=g;bin[2]+=b;bin[3]++;bins.set(k,bin);
  }
  const chosen=[];
  for(const [r,g,b,n] of [...bins.values()].sort((a,b)=>b[3]-a[3])){
    const col=[r,g,b].map(v=>Math.round(v/n));if(chosen.some(p=>Math.hypot(...p.map((v,i)=>v-col[i]))<50))continue;
    chosen.push(col);if(chosen.length===6)break;
  }
  const colors=chosen.sort((a,b)=>a.reduce((s,v)=>s+v)-b.reduce((s,v)=>s+v)).map(p=>'#'+p.map(v=>v.toString(16).padStart(2,'0')).join('').toUpperCase());
  $('#palette').innerHTML=colors.map(c=>`<button data-swatch="${c}" aria-label="查看色号 ${c}" title="${c}" style="background:${c}"></button>`).join('');
}
function openDetail(key,keep=false){
  const i=index.get(key);if(!i)return;
  if(!keep){sequence=shown.map(i=>i.key);back=[]}
  current=i;const pin=lib.pins[key],related=Curate.similar(i,items,6);
  const hasSequence=sequence.length>1&&sequence.includes(key);
  document.body.append($('#toast'));
  detail.innerHTML=`<button class="exit icon" data-action="close" aria-label="关闭详情">${icon('close')}</button>
    <div class="visual">${i.cover?`<button data-action="zoom" aria-label="查看大图"><img id="mainImg" alt="${esc(i.title)}" src="${i.full}"></button><button class="zoom icon" data-action="zoom" aria-label="放大">${icon('zoom')}</button>`:paper(i)}
    <div class="detailNav">${back.length?`<button class="outline soft" data-action="return">${icon('prev')}返回</button>`:''}${hasSequence?`<button class="icon" aria-label="上一条" data-action="prev">${icon('prev')}</button><button class="icon" aria-label="下一条" data-action="next">${icon('next')}</button>`:''}</div></div>
    <div class="details"><div class="meta"><b>${names[i.platform]}</b>${i.date?esc(i.date):''} ${i.likes!=null?' · '+pretty(i.likes)+' 赞':''}${i.frame?' · 视频截帧':''}</div>
      <h2>${esc(i.title)}</h2><p class="author">${esc(i.author||'作者未标注')}</p>
      <div class="actions">${pinButton(i,true)}${i.url?`<a class="outline" href="${esc(i.url)}" target="_blank" rel="noreferrer noopener">去${names[i.platform]}看原作 ${icon('link')}</a>`:''}</div>
      ${pin?`<p class="note"><b>${esc(pin.board)}</b>${esc(pin.note)}</p>`:''}
      <div class="tags">${i.tags.map(t=>`<button data-find="${esc(t)}">#${esc(t)}</button>`).join('')}</div>
      ${i.cover?'<section><h3>画面取色</h3><div id="palette" class="pal"></div><small class="subtle" id="hex">从整张画面提取，点色块查看色值</small></section>':''}
      <section><h3>妆造拆解</h3>${i.point?`<p class="note">${esc(i.point)}</p>`:''}<p class="subtle">根据主题整理的试妆建议</p>${i.notes.map(n=>`<p class="note"><b>${esc(n.label)}</b>${esc(n.text)}</p>`).join('')}</section>
      ${related.length?`<section><h3>相似灵感</h3><div class="related">${related.map(x=>`<button data-related="${esc(x.key)}">${x.cover?`<img loading="lazy" alt="" src="${x.cover}">`:`<span class="fallback">${names[x.platform]} · 原文</span>`}<p>${esc(x.title)}</p></button>`).join('')}</div></section>`:''}
    </div>`;
  if(!detail.open)detail.showModal();detail.scrollTop=0;
  const img=$('#mainImg');if(img){if(img.complete)palette(img);else img.onload=()=>palette(img)}
}
function shift(n){const j=sequence.indexOf(current.key);if(j>=0&&sequence.length>1)openDetail(sequence[(j+n+sequence.length)%sequence.length],true)}
function about(){
  const time=String(meta.updated||'').slice(0,16).replace('T',' ');
  modal('妆笺 · 私人灵感库',`<h3>素材更新</h3><p class="note">${esc(time||'暂无更新时间')} · ${items.length} 条素材</p>${Object.entries(names).map(([k,name])=>`<p class="note">${name} · ${items.filter(i=>i.platform===k).length} 条，${items.filter(i=>i.platform===k&&i.cover).length} 张预览</p>`).join('')}<p class="subtle">封面和截帧保留在本地。暂无预览的作品可打开原文。今日精选按主题、热度和新鲜度从现有素材中挑选。</p><section class="part"><h3>我的收藏</h3><p class="note">收藏夹和笔记只保存在当前浏览器。清理浏览器数据或换设备前，请先导出备份。</p><div class="new"><button class="outline" data-action="export">导出收藏</button><button class="outline" data-action="import">导入收藏</button><input id="file" type="file" hidden accept="application/json"></div></section>`,'<button class="cta" data-action="reload">刷新素材</button>');
}
function backup(){
  const a=document.createElement('a'),u=URL.createObjectURL(new Blob([JSON.stringify(lib)],{type:'application/json'}));a.href=u;a.download='妆笺收藏-'+datestr()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);
}
async function restore(file){
  if(!file)return;
  try{
    if(file.size>5e6)throw Error();const data=validate(JSON.parse(await file.text()));
    if(change(v=>{v.boards=[...new Set([...v.boards,...data.boards])];v.pins={...data.pins,...v.pins}})){sheet.close();render(false);toast('已合并收藏，保留本机笔记')}
  }catch{toast('请使用妆笺导出的收藏文件')}
}
const actions={
  home:()=>setTab('all'),about,more:()=>append(),filter:filters,reset:()=>{q.value='';active={};render()},clear:()=>tagSet(''),
  apply:()=>{active=draft;sheet.close();render()},clearDraft:()=>{draft={};$$('[data-choice]').forEach(b=>b.setAttribute('aria-pressed','false'))},
  close:b=>b.closest('dialog').close(),pin:()=>savePin(false),unpin:()=>savePin(true),create:()=>storeBoard(false),rename:()=>storeBoard(true),
  addBoard:()=>boardForm(),manage:()=>boardForm(true),deleteBoard:()=>{if(ledge(board)||lib.boards.length<2)return;if(change(v=>{v.boards=v.boards.filter(b=>b!==board)})){board='';sheet.close();render()}},
  zoom:()=>{viewer.innerHTML=`<button class="icon exit" aria-label="关闭大图" data-action="close">${icon('close')}</button><img data-action="magnify" src="${current.full}" alt="${esc(current.title)}">`;viewer.showModal();viewer.scrollTo(0,0)},
  magnify:img=>{img.classList.toggle('big');viewer.scrollLeft=(viewer.scrollWidth-viewer.clientWidth)/2},prev:()=>shift(-1),next:()=>shift(1),return:()=>openDetail(back.pop(),true),
  reload:()=>{sheet.close();load()},export:backup,import:()=>$('#file').click(),top:()=>window.scrollTo({top:0,behavior:'smooth'})
};
document.addEventListener('click',e=>{
  const el=e.target.closest('button,[data-action]');if(!el)return;const d=el.dataset;
  if(d.action)actions[d.action]?.(el);
  else if(d.tab)setTab(d.tab);
  else if('tag' in d)tagSet(selected().length===1&&selected()[0]===d.tag?'':d.tag);
  else if(d.remove){for(const g in active)active[g]=active[g].filter(t=>t!==d.remove);render()}
  else if(d.choice){let a=draft[d.group]||[];const on=!a.includes(d.choice);draft[d.group]=on?[...a,d.choice]:a.filter(t=>t!==d.choice);el.setAttribute('aria-pressed',String(on))}
  else if(d.open)openDetail(d.open);
  else if(d.related){back.push(current.key);openDetail(d.related,true)}
  else if(d.save)bookmark(d.save);
  else if(d.folder!=null){pendingBoard=lib.boards[+d.folder];folders()}
  else if('board' in d){board=d.board===''?'':lib.boards[+d.board];render()}
  else if(d.swatch)$('#hex').textContent=d.swatch;
  else if(d.find){detail.close();tab='all';q.value='';sort='smart';tagSet(d.find)}
});
for(const dia of [viewer,sheet,detail]){
  dia.addEventListener('click',e=>{if(e.target!==dia)return;const r=dia.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dia.close()});
  dia.addEventListener('close',()=>{if(!dia.open){if(dia.contains($('#toast')))document.body.append($('#toast'));dia.replaceChildren()}});
}
document.addEventListener('keydown',e=>{
  if(e.key==='Enter'&&e.target.id==='newName'){e.preventDefault();storeBoard(!!$('[data-action=rename]'));return}
  if(!detail.open||viewer.open||sheet.open)return;
  if(e.key==='ArrowLeft')shift(-1);if(e.key==='ArrowRight')shift(1);
});
let timer;
q.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>render(),130)});
$('#sort').onchange=e=>{sort=e.target.value;render()};
sheet.addEventListener('change',e=>{if(e.target.id==='file')restore(e.target.files[0])});
feed.addEventListener('error',e=>{if(e.target.tagName!=='IMG')return;const tile=e.target.closest('.tile');if(!tile)return;const item=index.get(tile.dataset.key);if(item)e.target.parentNode.outerHTML=paper(item)},true);
const topButton=document.createElement('button');topButton.id='top';topButton.className='icon';topButton.dataset.action='top';topButton.hidden=true;topButton.ariaLabel='回到顶部';topButton.innerHTML=icon('up');document.body.append(topButton);
window.addEventListener('scroll',()=>{topButton.hidden=scrollY<950},{passive:true});
window.addEventListener('resize',()=>{if(loaded&&columns.length!==+getComputedStyle(document.documentElement).getPropertyValue('--cols'))layout(loaded)});
window.addEventListener('pageshow',()=>{if(activeDay&&activeDay!==datestr())render(false)});
if(window.IntersectionObserver)new IntersectionObserver(([entry])=>{if(entry.isIntersecting&&loaded<shown.length)append()},{rootMargin:'600px'}).observe($('#more'));
load();
})();
