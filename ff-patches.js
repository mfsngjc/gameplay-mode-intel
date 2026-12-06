/* Full patch records organize evidence; they are never counted as new modes. */
const ffPlaylistDefinitions = [
  {id:'br', label:'BR（大逃杀）', shortLabel:'BR', timelineClass:'is-core'},
  {id:'cs', label:'CS（枪王对决）', shortLabel:'CS', timelineClass:'is-variant'},
  {id:'other', label:'其他独立玩法', shortLabel:'其他', timelineClass:'is-special'}
];
const ffPatchCategories = {event:'活动覆盖',map:'地图与 POI',equipment:'道具与战备',rules:'战斗与对局规则',economy:'物资与经济',traversal:'移动与载具',revive:'救援与返场',zone:'安全区',character:'角色与宠物',weapon:'武器与防具',interface:'操作与信息'};
const ffPatchLanes = {all:'全部内容',br:'BR 大逃杀',cs:'CS 枪王对决',shared:'通用调整'};
const apexPatchLanes = {all:'全部内容',br:'BR 大逃杀与排位',ltm:'限时 / 混合模式',shared:'通用调整'};
function patchLanesForGame(game) {
  return game === 'Apex Legends' ? apexPatchLanes : ffPatchLanes;
}
function allPatchGames() {
  const list = [{ id: 'Free Fire', label: 'Free Fire', patches: state.ffPatches || [] }];
  if ((state.apexPatches || []).length) {
    list.push({ id: 'Apex Legends', label: 'Apex Legends', patches: state.apexPatches || [] });
  }
  return list;
}
function activePatchGame() {
  const games = allPatchGames();
  if (state.patchId) {
    const owner = games.find(g => g.patches.some(p => p.id === state.patchId));
    if (owner) return owner.id;
  }
  if (games.some(g => g.id === state.gameFilter)) return state.gameFilter;
  return games[0]?.id || 'Free Fire';
}
function patchesForGame(game) {
  return allPatchGames().find(g => g.id === game)?.patches || [];
}
function getFFPlaylists(entry) { return entry.ffPlaylists?.length ? entry.ffPlaylists : ['other']; }
function entryGameplayDefinitions(entry) {
  return entry.game === 'Free Fire' ? ffPlaylistDefinitions.filter(d=>getFFPlaylists(entry).includes(d.id))
    : gameplayDefinitions.filter(d=>getGameplayTypes(entry).includes(d.id));
}
function currentGameplayDefinitions() {return state.gameFilter === 'Free Fire' ? ffPlaylistDefinitions : gameplayDefinitions;}
function matchesGameplayFilter(entry) {
  return state.gameplayFilter === 'all' || (state.gameFilter === 'Free Fire' ? getFFPlaylists(entry) : getGameplayTypes(entry)).includes(state.gameplayFilter);
}
function expandFFTimelineEntries(entries) {
  return entries.flatMap(entry=> entry.game !== 'Free Fire' ? [entry] : getFFPlaylists(entry)
    .filter(lane=>state.gameplayFilter==='all'||state.gameplayFilter===lane)
    .map(lane=>({...entry,timelineLane:lane})));
}
function ffPatchLink(id, lane='all') {
  return '#modes?view=patches&game=Free+Fire&patch='+encodeURIComponent(id)+'&lane='+lane;
}
function samePatchSource(a,b) {return !!a&&!!b&&a.replace(/\/$/,'')===b.replace(/\/$/,'');}
function patchReferencesEntry(patch,entry) {
  return patch.id===entry.patchId || samePatchSource(patch.sourceUrl,entry.sourceUrl) ||
    [...patch.sections,...patch.outside].some(section=>(section.sourceModeIds||[]).includes(entry.id));
}
function findFFPatch(entry) {return (state.ffPatches||[]).find(p=>patchReferencesEntry(p,entry));}
function ffRelatedPatchLink(entry) {
  return (state.ffPatches||[]).filter(patch=>patchReferencesEntry(patch,entry)).map(patch=>'<a class="button" href="'+ffPatchLink(patch.id)+'">查看 '+escapeHtml(patch.versionLabel)+' 完整版本详录</a>').join('');
}
function renderFFPatchCard(patch) {
  const image=patch.images[0];
  const counts=['br','cs','shared'].map(lane=>ffPatchLanes[lane]+' '+patch.sections.filter(s=>s.lane===lane).length+' 节').join(' · ');
  return '<article class="ff-version-card'+(image?' has-cover':'')+'"><a href="'+ffPatchLink(patch.id)+'">'+(image?'<img src="'+escapeHtml(image.imageUrl)+'" alt="'+escapeHtml(image.caption)+'" loading="lazy">':'')+'<div><small>'+patch.publishedDate+' · 公告</small><h3>'+escapeHtml(patch.versionLabel)+'</h3><p>'+counts+'</p><span>'+patch.itemCount+' 项说明及表格行 · '+patch.images.length+' 张公告插图</span></div></a></article>';
}
function renderFFPatchLibrary() {
  const host=document.querySelector('#ffPatchLibrary');
  const visible=state.view==='modes'&&state.modeView==='library'&&state.gameFilter==='Free Fire'&&state.contentFilter!=='mode'&&state.filter!=='ltm';
  host.hidden=!visible;
  if(!visible)return;
  const patches=(state.ffPatches||[]).filter(p=> !state.query || JSON.stringify(p.sections).toLowerCase().includes(state.query.toLowerCase()) || p.versionLabel.toLowerCase().includes(state.query.toLowerCase()));
  host.innerHTML='<div class="ff-section-heading"><div><h2>版本详录</h2><p>当前 '+(state.ffPatches||[]).length+' 篇公告的 BR、CS 和通用改动；每节保留具体数值、日期与来源。</p></div><a class="button" href="#modes?view=patches&game=Free+Fire">查看全部 '+(state.ffPatches||[]).length+' 篇</a></div><div class="ff-version-grid">'+patches.slice().reverse().slice(0,3).map(renderFFPatchCard).join('')+'</div>';
}
function renderFFVersionNode(patch,lane) {
  const count=patch.sections.filter(section=>section.lane===lane).length;
  if(!count)return '<div class="ff-version-empty">本篇未列<br>'+ffPatchLanes[lane]+' 专属内容</div>';
  return '<a class="ff-version-node is-'+lane+'" href="'+ffPatchLink(patch.id,lane)+'"><span class="ff-node-dot"></span><strong>'+count+' 个小节</strong><span>查看具体改动 →</span></a>';
}
function renderFFPatchTimeline() {
  if(state.gameFilter!=='Free Fire'||state.contentFilter==='mode'||state.filter==='ltm')return '';
  const patches=(state.ffPatches||[]).filter(p=>!state.query || JSON.stringify(p.sections).toLowerCase().includes(state.query.toLowerCase())||p.versionLabel.toLowerCase().includes(state.query.toLowerCase()));
  if(!patches.length)return '';
  const lanes=['br','cs','shared'].filter(lane=>state.gameplayFilter==='all'||state.gameplayFilter===lane);
  if(!lanes.length)return '';
  return '<section class="ff-patch-timeline"><div class="ff-section-heading"><div><h3>版本公告 · BR / CS / 通用</h3></div></div><div class="ff-timeline-scroll" tabindex="0" aria-label="可横向滚动的 BR、CS 和通用版本时间轴"><div class="ff-timeline-grid" style="--patch-count:'+patches.length+'"><span></span>'+patches.map(p=>'<div class="ff-timeline-date"><strong>'+escapeHtml(p.versionLabel)+'</strong><time>'+p.publishedDate+'</time></div>').join('')+lanes.map(lane=>'<strong class="ff-lane-label">'+ffPatchLanes[lane]+'</strong>'+patches.map(p=>renderFFVersionNode(p,lane)).join('')).join('')+'</div></div></section>';
}
function patchSectionMatches(section) {
  const lane=state.patchLane||'all',category=state.patchCategory||'all';
  if(lane!=='all'&&section.lane!==lane)return false;
  if(category!=='all'&&section.category!==category)return false;
  const text=[section.title,section.sourceHeading,...section.items,...(section.tables||[]).map(t=>JSON.stringify(t.rows))].join(' ').toLowerCase();
  return state.query.trim().toLowerCase().split(/\s+/).every(word=>text.includes(word));
}
function assignPatchImages(patch, sections) {
  const assigned=new Set();
  const overview=patch.images.filter(img=>img.displayRole==='overview');
  overview.forEach(img=>assigned.add(img.id));
  const bySection=new Map(sections.map(section=>{
    const images=patch.images.filter(img=>(section.imageIds||[]).includes(img.id)&&!assigned.has(img.id));
    images.forEach(img=>assigned.add(img.id));
    return [section.id,images];
  }));
  return {overview,bySection,remaining:patch.images.filter(img=>!assigned.has(img.id))};
}
function renderPatchImage(img) {
  return '<figure class="ff-patch-image" data-patch-image-id="'+escapeHtml(img.id)+'"><a href="'+escapeHtml(img.imageUrl)+'" target="_blank" rel="noopener noreferrer" aria-label="查看原尺寸：'+escapeHtml(img.caption)+'"><img src="'+escapeHtml(img.imageUrl)+'" alt="'+escapeHtml(img.caption)+'" loading="lazy" style="max-width:'+img.width+'px" width="'+img.width+'" height="'+img.height+'"></a><figcaption><strong>'+escapeHtml(img.caption)+'</strong><span><a href="'+escapeHtml(img.originalUrl)+'" target="_blank" rel="noopener noreferrer">官方原图 ↗</a></span></figcaption></figure>';
}
function renderPatchTables(section) {
  return (section.tables||[]).map(t=>'<div class="ff-table-scroll" tabindex="0" role="region" aria-label="'+escapeHtml(section.title)+'数值表"><table>'+(t.caption?'<caption>'+escapeHtml(t.caption)+'</caption>':'')+'<thead><tr>'+t.headers.map(h=>'<th scope="col">'+escapeHtml(h)+'</th>').join('')+'</tr></thead><tbody>'+t.rows.map(row=>'<tr>'+row.map((cell,i)=>i===0?'<th scope="row">'+escapeHtml(cell)+'</th>':'<td>'+escapeHtml(cell)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>').join('');
}
function renderPatchSection(section, images=[], lanesMap=ffPatchLanes) {
  const table=renderPatchTables(section);
  const laneLabel=lanesMap[section.lane]||ffPatchLanes[section.lane]||section.lane;
  const scheduledTiming=/预定/.test(section.timingNote||'')?'<p class="ff-evidence">'+escapeHtml(section.timingNote)+'</p>':'';
  return '<article class="ff-section-card" id="'+section.id+'"><details open><summary><div class="ff-card-meta"><span class="ff-lane-chip '+section.lane+'">'+escapeHtml(laneLabel)+'</span><span>'+escapeHtml(ffPatchCategories[section.category]||section.category)+'</span>'+(['event_overlay','limited'].includes(section.scope)&&section.category!=='event'?'<span>活动覆盖</span>':'')+'</div><h3>'+escapeHtml(section.title)+'</h3><span class="ff-detail-hint">'+section.items.length+' 项说明'+(table?' · 含参数表':'')+(images.length?' · '+images.length+' 张原图':'')+'</span></summary><div class="ff-card-content">'+images.map(renderPatchImage).join('')+'<ul>'+section.items.map(item=>'<li>'+escapeHtml(item)+'</li>').join('')+'</ul>'+table+scheduledTiming+'</div></details></article>';
}
function renderFFPatches() {
  const host=document.querySelector('#patchesSection');
  const games=allPatchGames();
  const currentGame=activePatchGame();
  const patches=patchesForGame(currentGame);
  const lanesMap=patchLanesForGame(currentGame);
  const sortedDesc=patches.slice().reverse();
  const patch=patches.find(p=>p.id===state.patchId)||sortedDesc[0];
  if(!patch){
    host.innerHTML='<p class="empty-state">暂无可展示的版本详录。</p>';
    return;
  }
  if(state.patchLane&&!Object.hasOwn(lanesMap,state.patchLane)) state.patchLane='all';
  const sections=patch.sections.filter(patchSectionMatches);
  const imageLayout=assignPatchImages(patch,sections);
  const isFF=currentGame==='Free Fire';
  const gameOptions=games.map(g=>'<option value="'+escapeHtml(g.id)+'"'+(g.id===currentGame?' selected':'')+'>'+escapeHtml(g.label)+'（'+g.patches.length+' 篇）</option>').join('');
  const versionOptions=sortedDesc.map(p=>'<option value="'+escapeHtml(p.id)+'"'+(p.id===patch.id?' selected':'')+'>'+escapeHtml(p.versionLabel)+' · '+escapeHtml(p.publishedDate)+'</option>').join('');
  const laneOptions=Object.entries(lanesMap).map(([id,label])=>{
    const cnt=patch.sections.filter(s=>id==='all'||s.lane===id).length;
    return '<option value="'+escapeHtml(id)+'"'+((state.patchLane||'all')===id?' selected':'')+'>'+escapeHtml(label)+'（'+cnt+'）</option>';
  }).join('');
  const categoryOptions='<option value="all">全部类别</option>'+Object.entries(ffPatchCategories).map(([id,label])=>{
    const cnt=patch.sections.filter(s=>(state.patchLane==='all'||!state.patchLane||s.lane===state.patchLane)&&s.category===id).length;
    return cnt?'<option value="'+escapeHtml(id)+'"'+(state.patchCategory===id?' selected':'')+'>'+escapeHtml(label)+'（'+cnt+'）</option>':'';
  }).join('');

  host.innerHTML='<div class="ff-patch-selectbar">' +
    '<div class="select-field"><label for="patchGameSelect">游戏</label><select id="patchGameSelect">'+gameOptions+'</select></div>' +
    '<div class="select-field"><label for="patchVersionSelect">版本</label><select id="patchVersionSelect">'+versionOptions+'</select></div>' +
    '<div class="select-field"><label for="patchLaneSelect">适用范围</label><select id="patchLaneSelect">'+laneOptions+'</select></div>' +
    '<div class="select-field"><label for="ffPatchCategory">内容类别</label><select id="ffPatchCategory">'+categoryOptions+'</select></div>' +
    '</div>' +
    '<div class="ff-patch-header"><div><small>'+escapeHtml(currentGame)+' · '+escapeHtml(patch.publishedDate)+'</small><h2>'+escapeHtml(patch.versionLabel)+'</h2><p>'+patch.sectionCount+' 个小节 · '+patch.itemCount+' 项变动'+(patch.images.length?' · '+patch.images.length+' 张官方图':'')+'</p></div>' +
    '<div class="ff-selectbar-actions">' +
      '<a class="button" href="'+escapeHtml(patch.sourceUrl)+'" target="_blank" rel="noopener noreferrer">官方原文 ↗</a>' +
      (isFF?'<a class="button" href="docs/free-fire-patches/'+escapeHtml(patch.articleId)+'.md" download>Markdown</a>':'') +
      '<button class="button subtle" type="button" data-patch-expand="toggle" data-expanded="true">全部收起</button>' +
    '</div></div>' +
    (imageLayout.overview.length?'<div class="ff-patch-overview">'+imageLayout.overview.map(renderPatchImage).join('')+'</div>':'') +
    '<div class="ff-section-grid">'+(sections.length?sections.map(section=>renderPatchSection(section,imageLayout.bySection.get(section.id),lanesMap)).join(''):'<p class="empty-state">当前条件没有匹配内容。</p>')+'</div>' +
    renderPatchAppendix(patch,imageLayout.remaining,currentGame);
}
function renderPatchAppendix(patch, remainingImages, currentGame='Free Fire') {
  const related=state.modes.filter(r=>r.game===currentGame&&patchReferencesEntry(patch,r));
  const missing=(patch.unavailableBodyImages||[]).map(img=>'<section class="ff-related"><h3>原文图片待补</h3><p>'+escapeHtml(img.caption)+'。'+escapeHtml(img.retrievalNote)+' <a href="'+escapeHtml(img.originalUrl)+'" target="_blank" rel="noopener noreferrer">原图链接 ↗</a></p></section>').join('');
  const sources=(patch.relatedSources||[]).length?'<section class="ff-related"><h3>版本关联来源</h3>'+patch.relatedSources.map(s=>'<article><h4><a href="'+escapeHtml(s.url)+'" target="_blank" rel="noopener noreferrer">'+escapeHtml(s.title||'官方关联公告')+' ↗</a></h4><p>'+(s.publishedDate?escapeHtml(s.publishedDate)+' · ':'')+escapeHtml(s.relationship)+'</p>'+((s.items||[]).length?'<ul>'+s.items.map(item=>'<li>'+escapeHtml(item)+'</li>').join('')+'</ul>':'')+(s.unavailableImages||[]).map(img=>'<p>关联原文图片待补：'+escapeHtml(img.reason)+' <a href="'+escapeHtml(img.originalUrl)+'" target="_blank" rel="noopener noreferrer">原图链接 ↗</a></p>').join('')+((s.images||[]).length?'<div class="ff-image-grid">'+s.images.map(renderPatchImage).join('')+'</div>':'')+'</article>').join('')+'</section>':'';
  const gallery=remainingImages.length?'<section class="ff-remaining-images"><h3>其余原文配图 · '+remainingImages.length+' 张</h3><div class="ff-image-grid">'+remainingImages.map(renderPatchImage).join('')+'</div></section>':'';
  const outsideBlock=(patch.outside||[]).length?'<details class="ff-appendix"><summary>其他玩法与局外内容</summary>'+patch.outside.map(o=>'<h3>'+escapeHtml(o.title)+'</h3><p>'+escapeHtml(o.summary)+'</p>'+renderPatchTables(o)).join('')+'</details>':'';
  const outlineBlock=(patch.sourceOutline||[]).filter(s=>s.title).length?'<details class="ff-appendix"><summary>原文目录对照</summary><ul>'+patch.sourceOutline.filter(s=>s.title).map(s=>'<li>'+escapeHtml(s.title)+'</li>').join('')+'</ul></details>':'';
  return gallery+missing+sources+outsideBlock+outlineBlock+(related.length?'<section class="ff-related"><h3>同版关联条目</h3><div class="related-cases">'+related.map(r=>'<button data-action="open-mode" data-id="'+escapeHtml(r.id)+'">'+escapeHtml(r.modeName)+'</button>').join('')+'</div></section>':'');
}
function bindFFPatchEvents() {
  document.addEventListener('click',event=>{
    const lane=event.target.closest('[data-patch-lane]');
    if(lane){state.patchLane=lane.dataset.patchLane;syncFilterRoute();renderFFPatches();document.querySelector('[data-patch-lane="'+state.patchLane+'"]')?.focus({preventScroll:true});}
    const expand=event.target.closest('[data-patch-expand]');
    if(expand){
      const mode=expand.dataset.patchExpand;
      const open=mode==='toggle'?expand.dataset.expanded!=='true':mode==='open';
      document.querySelectorAll('.ff-section-card details').forEach(d=>{d.open=open;});
      if(mode==='toggle'){
        expand.dataset.expanded=String(open);
        expand.textContent=open?'全部收起':'全部展开';
      }
    }
  });
  document.addEventListener('change',event=>{
    if(event.target.id==='patchGameSelect'){
      const nextGame=event.target.value;
      const list=patchesForGame(nextGame);
      state.gameFilter=nextGame;
      state.patchId=list.length?list[list.length-1].id:'';
      state.patchLane='all';
      state.patchCategory='all';
      syncFilterRoute();
      renderFFPatches();
      document.querySelector('#patchGameSelect')?.focus({preventScroll:true});
    } else if(event.target.id==='patchVersionSelect'){
      state.patchId=event.target.value;
      state.patchLane='all';
      state.patchCategory='all';
      syncFilterRoute();
      renderFFPatches();
      document.querySelector('#patchVersionSelect')?.focus({preventScroll:true});
    } else if(event.target.id==='patchLaneSelect'){
      state.patchLane=event.target.value;
      state.patchCategory='all';
      syncFilterRoute();
      renderFFPatches();
      document.querySelector('#patchLaneSelect')?.focus({preventScroll:true});
    } else if(event.target.id==='ffPatchCategory'){
      state.patchCategory=event.target.value;
      syncFilterRoute();
      renderFFPatches();
      document.querySelector('#ffPatchCategory')?.focus({preventScroll:true});
    }
  });
}
