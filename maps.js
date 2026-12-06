const MAP_ZOOM_MAX = 8;
function readMapCollected() {
  try {
    const value = JSON.parse(localStorage.getItem('br-map-collected') || '[]');
    return new Set(Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []);
  } catch { return new Set(); }
}
const mapArchive = {
  entries: [],
  game: 'all',
  format: 'all',
  loading: true,
  error: false,
  zoom: 1,
  inlineZoom: 1,
  inlineShowCallouts: true,
  activeId: '',
  activeKind: '',
  renderedKey: '',
  mapCollected: readMapCollected()
};
const mapCategoryLabels = { operations: '烽火地带', warfare: '全面战场', campaign: '黑鹰坠落', 'battle-royale': '大逃杀' };
const mapGameLabels = { all: '全部地图', delta: '三角洲行动', battlefield6: '战地风云 6', valorant: '无畏契约', pubg: 'PUBG', apex: 'Apex Legends' };
const mapFormatLabels = { all: '全部资料', interactive: '互动地图', plan: '2D 平面图', image: '官方地图图像' };
let mapTrigger = null;
let mapPan = null;
let mapInlinePan = null;
let mapDrawerCloseTimer = null;
let mapDrawerOpenRaf = null;

function mapPrefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function scrollToMapDrawerTop() {
  const behavior = mapPrefersReducedMotion() ? 'instant' : 'smooth';
  const target = document.querySelector('#mapDetailDrawer') || document.querySelector('#mapsSection');
  if (target && typeof target.getBoundingClientRect === 'function') {
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 76);
    window.scrollTo({ top, behavior });
  } else {
    window.scrollTo({ top: 0, behavior });
  }
}

function saveMapCollected() {
  try { localStorage.setItem('br-map-collected', JSON.stringify([...mapArchive.mapCollected])); }
  catch { showToast('当前浏览器无法保存地图收藏；请导出以保留本次研究。'); }
}

function syncMapCollectButton(button, id) {
  if (!button || !id) return;
  const collected = mapArchive.mapCollected.has(id);
  button.innerHTML = icon('bookmark') + (collected ? '已收藏地图' : '收藏地图');
  button.setAttribute('aria-pressed', String(collected));
  button.dataset.mapCollect = id;
}

function toggleMapCollect(id) {
  if (!mapArchive.entries.some((entry) => entry.id === id)) return;
  if (mapArchive.mapCollected.has(id)) {
    mapArchive.mapCollected.delete(id);
    showToast('已取消地图收藏');
  } else {
    mapArchive.mapCollected.add(id);
    showToast('地图已收藏到当前浏览器');
  }
  saveMapCollected();
  renderMapArchive();
  updateCounts();
  syncMapCollectButton(document.querySelector('#mapDetailCollect'), id);
  if (mapArchive.activeId === id) {
    syncMapCollectButton(document.querySelector('#mapInlineCollect'), id);
  }
}

function mapGameKey(entry) {
  return entry.gameKey || ({ '三角洲行动': 'delta', '战地风云 6': 'battlefield6', '无畏契约': 'valorant', PUBG: 'pubg', 'Apex Legends': 'apex' }[entry.game] || '');
}

function hasInteractiveMap(entry) {
  return mapGameKey(entry) === 'delta' && Boolean(entry.tileBaseUrl);
}

function mapDescription(entry) {
  const lines = (entry.description || '').trim().split(/(?<=。)\s*/).filter(Boolean);
  return [...new Set(lines)].join('');
}

function mapPrimaryFormat(entry) {
  return hasInteractiveMap(entry) ? 'interactive' : entry.planImageUrl ? 'plan' : 'image';
}

function resolveMapKind(entry, kind = '') {
  if (!entry) return 'cover';
  if (kind === 'interactive' && hasInteractiveMap(entry)) return 'interactive';
  if (kind === 'plan' && entry.planImageUrl) return 'plan';
  if (kind === 'cover') return 'cover';
  if (hasInteractiveMap(entry)) return 'interactive';
  if (entry.planImageUrl) return 'plan';
  return 'cover';
}

function mapViewTabsFor(entry) {
  const tabs = [];
  if (hasInteractiveMap(entry)) tabs.push({ id: 'interactive', label: '互动地图' });
  if (entry.planImageUrl) tabs.push({ id: 'plan', label: '2D 平面图' });
  if (!entry.planImageUrl || entry.planImageUrl !== entry.imageUrl) {
    tabs.push({ id: 'cover', label: hasInteractiveMap(entry) ? '高清俯视底图' : '官方视觉图' });
  }
  return tabs;
}

function syncActiveMapCards() {
  document.querySelectorAll('#mapArchiveGrid .map-archive-card').forEach((card) => {
    const active = Boolean(mapArchive.activeId) && card.dataset.mapCardId === mapArchive.activeId;
    card.classList.toggle('is-active', active);
    const btn = card.querySelector('.map-preview-button');
    if (btn) btn.setAttribute('aria-expanded', String(active));
  });
}

function renderMapArchive() {
  const grid = document.querySelector('#mapArchiveGrid');
  document.querySelectorAll('[data-map-game]').forEach(button =>
    button.setAttribute('aria-pressed', String(button.dataset.mapGame === mapArchive.game)));
  grid.classList.toggle('small-view', (window.CardView?.get?.() || document.body.dataset.cardSize || 'small') === 'small');
  window.CardView?.syncControls?.();
  const words = state.query.toLocaleLowerCase().trim().split(/\s+/);
  const scoped = mapArchive.entries.filter(entry => mapArchive.game === 'all' || mapGameKey(entry) === mapArchive.game);
  const formats = new Set(scoped.map(mapPrimaryFormat));
  const formatSelect = document.querySelector('#mapFormatSelect');
  formatSelect.innerHTML = Object.entries(mapFormatLabels).filter(([id]) => id === 'all' || formats.has(id) || id === mapArchive.format)
    .map(([id, label]) => '<option value="' + id + '">' + label + '</option>').join('');
  formatSelect.value = mapArchive.format;
  document.querySelector('#mapFormatField').hidden = formats.size < 2 && mapArchive.format === 'all';
  const entries = scoped.filter((entry) =>
    (mapArchive.format === 'all' || mapPrimaryFormat(entry) === mapArchive.format) &&
    words.every((word) => [entry.name, entry.originalName, entry.id, entry.variant, entry.game, mapCategoryLabels[entry.category], mapGameLabels[mapGameKey(entry)], ...(entry.planCallouts || [])].join(' ').toLocaleLowerCase().includes(word)));
  document.querySelector('#mapResultCount').textContent = mapArchive.loading ? '正在读取地图…' : `${entries.length} 张`;
  if (mapArchive.loading) { grid.innerHTML = '<p class="context-note">正在读取地图资料…</p>'; return; }
  if (mapArchive.error) {
    grid.innerHTML = '<div class="empty-state"><h3>地图资料暂时无法读取</h3><button class="button" data-map-retry>重新加载</button></div>'; return;
  }
  if (!entries.length) {
    grid.innerHTML = '<div class="empty-state">' + icon('map') + '<h3>没有找到匹配的地图</h3><p>可按地图名、点位名或游戏查找。</p><button class="button" type="button" data-map-reset>清除筛选</button></div>'; return;
  }
  grid.innerHTML = entries.map((entry) => {
    const isInteractive = hasInteractiveMap(entry);
    const isPlanCover = ['pubg', 'apex'].includes(mapGameKey(entry));
    const primaryLabel = isInteractive ? '展开互动地图' : (entry.planImageUrl ? '展开 2D 平面图' : '展开地图');
    const remoteImage = /^https?:/.test(entry.imageUrl);
    const imageAlt = isPlanCover ? '2D 游戏内平面图' : '官方地图视觉图';
    const wikiLink = entry.wikiUrl ? '<a href="' + escapeHtml(entry.wikiUrl) + '" target="_blank" rel="noopener noreferrer">Wiki ↗</a>' : '';
    const sourceUrl = safeUrl(entry.sourceUrl);
    const sourceLink = sourceUrl ? '<a href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">来源页面 ↗</a>' : '';
    const collected = mapArchive.mapCollected.has(entry.id);
    const active = mapArchive.activeId === entry.id;
    const id = escapeHtml(entry.id), name = escapeHtml(entry.name);
    const download = '<a href="' + escapeHtml(entry.planImageUrl || entry.imageUrl) + '"' + (remoteImage
      ? ' target="_blank" rel="noopener noreferrer">打开原图 ↗'
      : ' download="' + name + ((entry.planImageUrl || entry.imageUrl).endsWith('.png') ? '.png' : '.jpg') + '">下载高清图') + '</a>';
    const description = mapDescription(entry);
    const facts = [
      entry.mapSize && '规模：' + escapeHtml(entry.mapSize),
      entry.supportedModes && '支持：' + escapeHtml(entry.supportedModes)
    ].filter(Boolean).join(' · ');
    return '<article class="map-archive-card' + (active ? ' is-active' : '') + '" data-map-card-id="' + id + '">' +
    '<button class="map-preview-button" type="button" data-map-interactive="' + id + '" aria-expanded="' + active + '" aria-label="' + primaryLabel + '：' + name + '">' +
    '<img src="' + escapeHtml(entry.thumbnailUrl) + '" alt="' + name + escapeHtml(imageAlt) + '" width="512" height="288" loading="lazy"></button>' +
    '<div class="map-card-info"><p class="map-card-game">' + escapeHtml(entry.game) + '</p><h3>' + name + '</h3><p class="map-card-variant">' + escapeHtml(entry.variant) + '</p>' +
    (description ? '<p class="map-card-description">' + escapeHtml(description) + '</p>' : '') +
    (facts ? '<p class="map-card-facts">' + facts + '</p>' : '') +
    '<div class="map-card-actions"><button type="button" class="map-card-primary" data-map-interactive="' + id + '" aria-label="' + primaryLabel + '：' + name + '">' + primaryLabel + ' <span aria-hidden="true">→</span></button>' +
    '<button type="button" class="map-collect-button ' + (collected ? 'is-collected' : '') + '" data-map-collect="' + id + '" aria-label="' + (collected ? '取消收藏 ' : '收藏 ') + name + '" aria-pressed="' + collected + '">' + icon('bookmark') + '</button>' +
    '<details class="map-card-options"><summary>底图与来源</summary><div>' + download +
    (isInteractive && entry.planImageUrl ? '<button type="button" data-map-plan="' + id + '">查看 2D 平面图</button>' : '') +
    (isInteractive || (entry.planImageUrl && entry.planImageUrl !== entry.imageUrl) ? '<button type="button" data-map-open="' + id + '">查看静态底图</button>' : '') +
    sourceLink + wikiLink + '</div></details></div></div></article>';
  }).join('');
}

function fitStageToViewport(viewport, stage, image, zoom, reset = false) {
  if (!viewport || !stage || !image) return;
  const vpW = viewport.clientWidth || 800;
  const vpH = viewport.clientHeight || 560;
  const natW = image.naturalWidth || 1;
  const natH = image.naturalHeight || 1;
  const ratio = natW / natH;
  let baseW, baseH;
  if (vpW / vpH > ratio) {
    baseH = vpH;
    baseW = baseH * ratio;
  } else {
    baseW = vpW;
    baseH = baseW / ratio;
  }
  const prevW = stage.clientWidth || baseW;
  const prevH = stage.clientHeight || baseH;
  const centerX = (viewport.scrollLeft + vpW / 2) / prevW;
  const centerY = (viewport.scrollTop + vpH / 2) / prevH;
  const nextW = Math.round(baseW * zoom);
  const nextH = Math.round(baseH * zoom);
  stage.style.width = nextW + 'px';
  stage.style.height = nextH + 'px';
  image.style.width = '100%';
  image.style.height = '100%';
  if (reset || zoom <= 1) {
    viewport.scrollLeft = 0;
    viewport.scrollTop = 0;
  } else {
    viewport.scrollLeft = Math.max(0, centerX * nextW - vpW / 2);
    viewport.scrollTop = Math.max(0, centerY * nextH - vpH / 2);
  }
  viewport.classList.toggle('is-pannable', zoom > 1);
}

function resizeInlineMap(reset = false) {
  const viewport = document.querySelector('#mapInlineViewport');
  const stage = document.querySelector('#mapInlineStage');
  const image = document.querySelector('#mapInlineImage');
  if (!viewport || !stage || !image || stage.hidden) return;
  fitStageToViewport(viewport, stage, image, mapArchive.inlineZoom, reset);
  document.querySelector('#mapInlineZoomValue').textContent = Math.round(mapArchive.inlineZoom * 100) + '%';
  document.querySelector('[data-map-inline-zoom="out"]').disabled = mapArchive.inlineZoom <= 1;
  document.querySelector('[data-map-inline-zoom="in"]').disabled = mapArchive.inlineZoom >= MAP_ZOOM_MAX;
}

function collapseMapDrawer(immediate = false) {
  const drawer = document.querySelector('#mapDetailDrawer');
  const view = document.querySelector('#mapInlineView');
  const frame = document.querySelector('#mapInlineFrame');
  if (mapDrawerCloseTimer) {
    clearTimeout(mapDrawerCloseTimer);
    mapDrawerCloseTimer = null;
  }
  if (mapDrawerOpenRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(mapDrawerOpenRaf);
    mapDrawerOpenRaf = null;
  }
  mapInlinePan = null;
  document.querySelector('#mapInlineViewport')?.classList.remove('is-panning');
  mapArchive.activeId = '';
  mapArchive.activeKind = '';
  mapArchive.renderedKey = '';
  syncActiveMapCards();
  document.body?.classList?.remove('has-map-detail');

  if (!drawer) return;
  const finish = () => {
    if (frame) {
      frame.src = 'about:blank';
      frame.hidden = true;
    }
    view?.classList?.remove('is-switching');
    drawer.hidden = true;
  };
  if (immediate || drawer.hidden || mapPrefersReducedMotion() || typeof setTimeout !== 'function') {
    drawer.classList.remove('is-open');
    finish();
    return;
  }
  drawer.classList.remove('is-open');
  const onEnd = (e) => {
    if (e.target !== drawer || e.propertyName !== 'grid-template-rows') return;
    drawer.removeEventListener('transitionend', onEnd);
    if (mapDrawerCloseTimer) { clearTimeout(mapDrawerCloseTimer); mapDrawerCloseTimer = null; }
    finish();
  };
  drawer.addEventListener('transitionend', onEnd);
  mapDrawerCloseTimer = setTimeout(() => {
    drawer.removeEventListener('transitionend', onEnd);
    mapDrawerCloseTimer = null;
    finish();
  }, 420);
}

function renderInlineMapView(entry, kind, { animateSwitch = false } = {}) {
  const drawer = document.querySelector('#mapDetailDrawer');
  const view = document.querySelector('#mapInlineView');
  if (!drawer || !view || !entry) return;

  const isInteractive = kind === 'interactive' && hasInteractiveMap(entry);
  const isPlan = kind === 'plan' && Boolean(entry.planImageUrl);
  const isTileMap = hasInteractiveMap(entry);

  setEntryTitle(entry.name + ' · ' + entry.game);
  document.querySelector('#mapInlineGame').textContent = entry.game;
  document.querySelector('#mapInlineTitle').textContent = entry.name;
  document.querySelector('#mapInlineSubtitle').textContent = isInteractive
    ? entry.variant + ' · 本地互动地图快照'
    : isPlan
      ? entry.variant + ' · ' + (entry.planType || '2D 平面图')
      : entry.variant + ' · ' + (isTileMap ? '官方俯视底图' : '官方地图视觉图');

  // Mode switcher tabs
  const tabsHost = document.querySelector('#mapInlineModeTabs');
  const tabs = mapViewTabsFor(entry);
  if (tabs.length > 1) {
    tabsHost.innerHTML = tabs.map((t) =>
      '<button type="button" role="tab" data-map-inline-mode="' + t.id + '" aria-selected="' + (t.id === kind) + '">' + escapeHtml(t.label) + '</button>'
    ).join('');
    tabsHost.hidden = false;
  } else {
    tabsHost.innerHTML = '';
    tabsHost.hidden = true;
  }

  // Description & callouts summary
  const desc = document.querySelector('#mapInlineDescription');
  desc.textContent = [
    mapDescription(entry),
    entry.mapSize ? '地图规模：' + entry.mapSize : '',
    entry.supportedModes ? '支持模式：' + entry.supportedModes : ''
  ].filter(Boolean).join(' · ');
  desc.hidden = !desc.textContent;

  const calloutsText = document.querySelector('#mapInlineCallouts');
  if (calloutsText) {
    calloutsText.textContent = '';
    calloutsText.hidden = true;
  }

  const descriptionCredit = entry.descriptionSource ? '介绍：' + entry.descriptionSource + ' · ' : '';
  document.querySelector('#mapInlineCredit').textContent = isInteractive
    ? '互动地图本地快照 · 底图 © 腾讯'
    : isTileMap
      ? '底图 © 腾讯'
      : isPlan
        ? descriptionCredit + '平面图来源：' + (entry.planSource || entry.game)
        : descriptionCredit + '图片来源：' + entry.game + '官方地图页';

  // Action buttons & links
  syncMapCollectButton(document.querySelector('#mapInlineCollect'), entry.id);
  document.querySelector('#mapInlineShare').innerHTML = shareLinkButton(
    entry.name,
    entryHash('maps', entry.id, isInteractive ? {} : { mapView: kind }),
    '复制链接'
  );

  const controls = document.querySelector('#mapInlineControls');
  const stage = document.querySelector('#mapInlineStage');
  const image = document.querySelector('#mapInlineImage');
  const frame = document.querySelector('#mapInlineFrame');
  const errEl = document.querySelector('#mapInlineError');
  const calloutLayer = document.querySelector('#mapInlineCalloutLayer');
  const calloutToggle = document.querySelector('#mapInlineCalloutToggle');
  const download = document.querySelector('#mapInlineDownload');
  const standalone = document.querySelector('#mapInlineStandalone');
  const wiki = document.querySelector('#mapInlineWiki');
  const official = document.querySelector('#mapInlineOfficial');
  const source = document.querySelector('#mapInlineSource');

  const sourceUrl = isPlan ? (entry.planCalloutSourceUrl || entry.planSourceUrl || entry.sourceUrl) : entry.sourceUrl;
  source.href = sourceUrl || '#';
  source.hidden = !sourceUrl;
  official.href = entry.sourceUrl || '#';
  official.hidden = !isPlan || !entry.sourceUrl || entry.sourceUrl === sourceUrl;
  wiki.href = entry.wikiUrl || '#';
  wiki.hidden = !entry.wikiUrl;
  errEl.hidden = true;

  if (isInteractive) {
    controls.hidden = true;
    stage.hidden = true;
    calloutLayer.innerHTML = '';
    calloutLayer.hidden = true;
    calloutToggle.hidden = true;
    download.hidden = true;
    const query = new URL(entry.sourceUrl).search;
    const base = 'assets/maps/delta-interactive/';
    const url = base + (window.innerWidth < 760 ? 'm/index.html' : 'index.html') + query;
    frame.title = entry.game + ' · ' + entry.name + '互动地图';
    frame.hidden = false;
    frame.src = url;
    standalone.href = url;
    standalone.hidden = false;
  } else {
    frame.src = 'about:blank';
    frame.hidden = true;
    standalone.hidden = true;
    controls.hidden = false;
    stage.hidden = false;

    const imageUrl = isPlan ? entry.planImageUrl : entry.imageUrl;
    download.href = imageUrl;
    download.download = entry.name + (isPlan ? '-2d-plan' : '') + (imageUrl.endsWith('.png') ? '.png' : '.jpg');
    download.hidden = false;

    const hasPoints = isPlan && Boolean(entry.planCalloutPoints?.length);
    mapArchive.inlineShowCallouts = true;
    calloutLayer.innerHTML = hasPoints
      ? entry.planCalloutPoints.map((point) =>
          '<span class="map-callout-point" style="left:' + point.left + '%;top:' + point.top + '%" title="' + escapeHtml(point.name) + '">' + escapeHtml(point.name) + '</span>'
        ).join('')
      : '';
    calloutLayer.hidden = !hasPoints;
    calloutToggle.hidden = !hasPoints;
    calloutToggle.setAttribute('aria-pressed', 'true');
    calloutToggle.textContent = '隐藏点位标注';

    mapArchive.inlineZoom = 1;
    image.hidden = false;
    image.alt = entry.name + (isPlan ? ' 2D 游戏内平面图' : (isTileMap ? ' 官方俯视底图' : ' 官方地图视觉图'));
    image.src = imageUrl;
    if (image.complete && image.naturalWidth) {
      resizeInlineMap(true);
    }
  }

  // Open / switch animation (modeled directly on HeroesCatalog)
  if (mapDrawerCloseTimer) {
    clearTimeout(mapDrawerCloseTimer);
    mapDrawerCloseTimer = null;
  }
  if (mapDrawerOpenRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(mapDrawerOpenRaf);
    mapDrawerOpenRaf = null;
  }

  const wasOpen = !drawer.hidden && drawer.classList.contains('is-open');
  document.body?.classList?.add('has-map-detail');

  if (wasOpen && animateSwitch) {
    view.classList.remove('is-switching');
    void view.offsetWidth;
    view.classList.add('is-switching');
  } else if (!wasOpen) {
    view.classList.remove('is-switching');
    drawer.hidden = false;
    drawer.classList.remove('is-open');
    if (typeof requestAnimationFrame === 'function' && !mapPrefersReducedMotion()) {
      mapDrawerOpenRaf = requestAnimationFrame(() => {
        mapDrawerOpenRaf = requestAnimationFrame(() => {
          mapDrawerOpenRaf = null;
          if (mapArchive.activeId === entry.id) {
            drawer.classList.add('is-open');
          }
        });
      });
    } else {
      drawer.classList.add('is-open');
    }
  }
}

function openInlineMap(id, kind = '', { scroll = true, updateHistory = false } = {}) {
  const entry = mapArchive.entries.find((item) => item.id === id);
  if (!entry) return;
  const resolvedKind = resolveMapKind(entry, kind);
  const nextKey = entry.id + ':' + resolvedKind;
  const prevId = mapArchive.activeId;

  if (mapArchive.renderedKey === nextKey && !document.querySelector('#mapDetailDrawer')?.hidden) {
    if (scroll) scrollToMapDrawerTop();
    return;
  }

  mapArchive.activeId = entry.id;
  mapArchive.activeKind = resolvedKind;
  mapArchive.renderedKey = nextKey;

  if (updateHistory) {
    const [view, query] = workspaceHash().split('?');
    const params = new URLSearchParams(query);
    params.set('entry', entry.id);
    if (resolvedKind !== resolveMapKind(entry, '')) params.set('mapView', resolvedKind);
    else params.delete('mapView');
    const nextUrl = view + '?' + params.toString();
    if (prevId) history.replaceState(null, '', nextUrl);
    else history.pushState(null, '', nextUrl);
  }

  renderInlineMapView(entry, resolvedKind, { animateSwitch: Boolean(prevId) });
  syncActiveMapCards();
  if (scroll) {
    scrollToMapDrawerTop();
    document.querySelector('#mapInlineTitle')?.focus?.({ preventScroll: true });
  }
}

function closeInlineMap(updateUrl = true) {
  const prevId = mapArchive.activeId;
  if (!prevId && document.querySelector('#mapDetailDrawer')?.hidden) return;
  collapseMapDrawer(false);
  if (updateUrl) clearMapRoute();
  if (prevId) {
    const cardBtn = document.querySelector('[data-map-card-id="' + CSS.escape(prevId) + '"] .map-preview-button');
    cardBtn?.focus?.({ preventScroll: true });
  }
}

function resizeMapPreview(reset = false) {
  const viewport = document.querySelector('#mapViewport');
  const stage = document.querySelector('#mapImageStage');
  const image = document.querySelector('#mapDetailImage');
  fitStageToViewport(viewport, stage, image, mapArchive.zoom, reset);
  document.querySelector('#mapZoomValue').textContent = Math.round(mapArchive.zoom * 100) + '%';
  document.querySelector('[data-map-zoom="out"]').disabled = mapArchive.zoom <= 1;
  document.querySelector('[data-map-zoom="in"]').disabled = mapArchive.zoom >= MAP_ZOOM_MAX;
}

function openMapPreview(id, kind = 'cover') {
  const entry = mapArchive.entries.find((item) => item.id === id);
  if (!entry) return;
  const isPlan = kind === 'plan' && entry.planImageUrl;
  const isTileMap = hasInteractiveMap(entry);
  setEntryTitle(entry.name);
  document.querySelector('#mapDetailShare').innerHTML = shareLinkButton(entry.name, entryHash('maps', id, { mapView: isPlan ? 'plan' : 'cover' }));
  const imageUrl = isPlan ? entry.planImageUrl : entry.imageUrl;
  const sourceUrl = isPlan ? (entry.planCalloutSourceUrl || entry.planSourceUrl) : entry.sourceUrl;
  const wiki = document.querySelector('#mapDetailWiki');
  mapTrigger = document.activeElement;
  document.querySelector('#mapDetailTitle').textContent = entry.name;
  document.querySelector('#mapDetailSubtitle').textContent = isPlan
    ? entry.variant + ' · ' + entry.planType
    : entry.variant + ' · ' + (isTileMap ? '官方底图' : '官方地图视觉图');
  const description = document.querySelector('#mapDetailDescription');
  description.textContent = [mapDescription(entry), entry.mapSize ? '地图规模：' + entry.mapSize : '', entry.supportedModes ? '支持模式：' + entry.supportedModes : ''].filter(Boolean).join('  ');
  description.hidden = !description.textContent;
  const image = document.querySelector('#mapDetailImage');
  image.src = imageUrl;
  image.alt = entry.name + (isPlan ? '2D 游戏内平面图' : (isTileMap ? '官方俯视底图' : '官方地图视觉图'));
  image.hidden = false;
  document.querySelector('#mapImageError').hidden = true;
  document.querySelector('#mapDetailSource').href = sourceUrl;
  const official = document.querySelector('#mapDetailOfficial');
  official.href = entry.sourceUrl || '#';
  official.hidden = !isPlan || !entry.sourceUrl;
  wiki.href = entry.wikiUrl || '#';
  wiki.hidden = !entry.wikiUrl;
  const descriptionCredit = entry.descriptionSource ? '介绍：' + entry.descriptionSource + ' · ' : '';
  document.querySelector('#mapDetailCredit').textContent = isTileMap
    ? '底图 © 腾讯'
    : isPlan
      ? descriptionCredit + '平面图来源：' + entry.planSource
      : descriptionCredit + '图片来源：' + entry.game + '官方地图页';
  const callouts = document.querySelector('#mapDetailCallouts');
  const calloutLayer = document.querySelector('#mapCalloutLayer');
  calloutLayer.innerHTML = isPlan && entry.planCalloutPoints?.length
    ? entry.planCalloutPoints.map((point) => '<span class="map-callout-point" style="left:' + point.left + '%;top:' + point.top + '%" title="' + escapeHtml(point.name) + '">' + escapeHtml(point.name) + '</span>').join('')
    : '';
  calloutLayer.hidden = !(isPlan && entry.planCalloutPoints?.length);
  if (callouts) {
    callouts.hidden = true;
    callouts.textContent = '';
  }
  const download = document.querySelector('#mapDetailDownload');
  download.href = imageUrl;
  download.download = entry.name + (isPlan ? '-2d-plan' : '') + (imageUrl.endsWith('.png') ? '.png' : '.jpg');
  document.querySelector('#mapDialog').showModal();
  syncMapCollectButton(document.querySelector('#mapDetailCollect'), entry.id);
  document.body.classList.add('modal-open');
  mapArchive.zoom = 1;
  resizeMapPreview(true);
}

function closeMapPreview(updateUrl = true) {
  mapPan = null;
  document.querySelector('#mapViewport').classList.remove('is-panning');
  document.querySelector('#mapDialog').close();
  document.body.classList.remove('modal-open');
  if (updateUrl && !mapArchive.activeId) clearMapRoute();
  if (mapTrigger?.isConnected) mapTrigger.focus();
}

function loadMapArchive() {
  if (mapArchive.request) return mapArchive.request;
  if (!mapArchive.loading && !mapArchive.error) return;
  mapArchive.request = fetchMapArchive().finally(() => { mapArchive.request = null; });
  return mapArchive.request;
}

async function fetchMapArchive() {
  mapArchive.loading = true;
  mapArchive.error = false;
  if (state.view === 'maps' && !workspaceRoutePending) renderMapArchive();
  try {
    const response = await fetch('data/maps.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Map archive unavailable');
    const entries = await response.json();
    if (!Array.isArray(entries)) throw new Error('Invalid map archive');
    mapArchive.entries = entries;
    const validMapIds = new Set(entries.map((entry) => entry.id));
    mapArchive.mapCollected = new Set([...mapArchive.mapCollected].filter((id) => validMapIds.has(id)));
    saveMapCollected();
  } catch { mapArchive.error = true; }
  mapArchive.loading = false;
  document.querySelector('#navMapCount').textContent = mapArchive.entries.length || '—';
  if (state.ready) updateCounts();
  if (state.view === 'maps' && !workspaceRoutePending) renderMapArchive();
  if (state.view === 'collection' && !workspaceRoutePending) renderLibrary();
}

function openMapDetail(id, kind = '') {
  if (!mapArchive.entries.some(entry => entry.id === id)) return;
  if (state.view === 'maps' && document.querySelector('#mapDetailDrawer')) {
    openInlineMap(id, kind, { scroll: true, updateHistory: true });
    return;
  }
  const [view, query] = workspaceHash().split('?');
  const params = new URLSearchParams(query);
  params.set(view === '#collection' ? 'map' : 'entry', id);
  if (kind) params.set('mapView', kind);
  history.pushState(null, '', view + '?' + params.toString());
  showMapDetail(id, kind);
}

function showMapDetail(id, kind) {
  if (state.view === 'maps' && document.querySelector('#mapDetailDrawer')) {
    openInlineMap(id, kind || '', { scroll: true, updateHistory: false });
    return;
  }
  if (kind === 'plan' || kind === 'cover') openMapPreview(id, kind);
  else openInteractiveMap(id);
}

function clearMapRoute() {
  setEntryTitle();
  const [view, query] = location.hash.split('?');
  if (view !== '#maps' && view !== '#collection') return;
  const params = new URLSearchParams(query);
  params.delete(view === '#maps' ? 'entry' : 'map');
  params.delete('mapView');
  history.replaceState(null, '', view + (params.size ? '?' + params.toString() : ''));
  if (view === '#maps' && document.querySelector('#mapsSection').hidden) renderWorkspace();
}

function closeOpenMap(updateUrl) {
  if (document.querySelector('#mapDialog')?.open) closeMapPreview(updateUrl);
  if (document.querySelector('#interactiveMapDialog')?.open) closeInteractiveMap(updateUrl);
  if (mapArchive.activeId || !document.querySelector('#mapDetailDrawer')?.hidden) {
    collapseMapDrawer(!updateUrl);
  }
}

function bindPanViewport(viewport, getState, setState) {
  if (!viewport) return;
  viewport.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || (viewport.scrollWidth <= viewport.clientWidth && viewport.scrollHeight <= viewport.clientHeight)) return;
    setState({ pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, scrollLeft: viewport.scrollLeft, scrollTop: viewport.scrollTop });
    viewport.classList.add('is-panning');
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', (event) => {
    const pan = getState();
    if (!pan || event.pointerId !== pan.pointerId) return;
    event.preventDefault();
    viewport.scrollLeft = pan.scrollLeft - (event.clientX - pan.startX);
    viewport.scrollTop = pan.scrollTop - (event.clientY - pan.startY);
  });
  const stopPan = (event) => {
    const pan = getState();
    if (!pan || (event?.pointerId !== undefined && event.pointerId !== pan.pointerId)) return;
    if (event && viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    setState(null);
    viewport.classList.remove('is-panning');
  };
  viewport.addEventListener('pointerup', stopPan);
  viewport.addEventListener('pointercancel', stopPan);
  viewport.addEventListener('lostpointercapture', stopPan);
}

function initMapArchive() {
  document.querySelector('#mapFormatSelect').addEventListener('change', event => {
    mapArchive.format = event.target.value;
    syncFilterRoute(); renderMapArchive();
  });

  document.addEventListener('click', (event) => {
    const interactive = event.target.closest('[data-map-interactive]');
    if (interactive) { openMapDetail(interactive.dataset.mapInteractive); return; }
    const plan = event.target.closest('[data-map-plan]');
    if (plan) { openMapDetail(plan.dataset.mapPlan, 'plan'); return; }
    const open = event.target.closest('[data-map-open]');
    if (open) { openMapDetail(open.dataset.mapOpen, 'cover'); return; }
    const inlineMode = event.target.closest('[data-map-inline-mode]');
    if (inlineMode && mapArchive.activeId) {
      openInlineMap(mapArchive.activeId, inlineMode.dataset.mapInlineMode, { scroll: false, updateHistory: true });
      return;
    }
    const collect = event.target.closest('[data-map-collect]');
    if (collect) {
      toggleMapCollect(collect.dataset.mapCollect);
      if (!collect.isConnected) document.querySelector('[data-map-collect="' + CSS.escape(collect.dataset.mapCollect) + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (event.target.closest('#mapDetailCollect')) { toggleMapCollect(event.target.closest('#mapDetailCollect').dataset.mapCollect); return; }
    if (event.target.closest('#mapInlineCollect')) { toggleMapCollect(event.target.closest('#mapInlineCollect').dataset.mapCollect); return; }
    const game = event.target.closest('[data-map-game]');
    if (game) {
      if (game.dataset.mapGame === mapArchive.game) return;
      mapArchive.game = game.dataset.mapGame;
      mapArchive.format = 'all';
      syncFilterRoute(); renderMapArchive();
      return;
    }
    if (event.target.closest('[data-map-reset]')) {
      mapArchive.game = mapArchive.format = 'all'; state.query = ''; document.querySelector('#searchInput').value = '';
      syncFilterRoute(); renderMapArchive();
      document.querySelector('[data-map-game="all"]').focus();
      return;
    }
    if (event.target.closest('[data-map-retry]')) { readRoute(); return; }
    const zoom = event.target.closest('[data-map-zoom]');
    if (zoom) {
      mapArchive.zoom = zoom.dataset.mapZoom === 'reset' ? 1 : Math.max(1, Math.min(MAP_ZOOM_MAX, mapArchive.zoom + (zoom.dataset.mapZoom === 'in' ? .5 : -.5)));
      resizeMapPreview(zoom.dataset.mapZoom === 'reset');
      return;
    }
    const inlineZoom = event.target.closest('[data-map-inline-zoom]');
    if (inlineZoom) {
      mapArchive.inlineZoom = inlineZoom.dataset.mapInlineZoom === 'reset'
        ? 1
        : Math.max(1, Math.min(MAP_ZOOM_MAX, mapArchive.inlineZoom + (inlineZoom.dataset.mapInlineZoom === 'in' ? .5 : -.5)));
      resizeInlineMap(inlineZoom.dataset.mapInlineZoom === 'reset');
      return;
    }
  });

  // Inline drawer controls
  document.querySelector('#mapInlineClose')?.addEventListener('click', () => closeInlineMap(true));
  document.querySelector('#mapInlineDismiss')?.addEventListener('click', () => closeInlineMap(true));
  document.querySelector('#mapInlineFullscreen')?.addEventListener('click', () => {
    if (!mapArchive.activeId) return;
    if (mapArchive.activeKind === 'interactive') openInteractiveMap(mapArchive.activeId);
    else openMapPreview(mapArchive.activeId, mapArchive.activeKind);
  });
  document.querySelector('#mapInlineCalloutToggle')?.addEventListener('click', (event) => {
    mapArchive.inlineShowCallouts = !mapArchive.inlineShowCallouts;
    const layer = document.querySelector('#mapInlineCalloutLayer');
    if (layer) layer.hidden = !mapArchive.inlineShowCallouts;
    event.currentTarget.setAttribute('aria-pressed', String(mapArchive.inlineShowCallouts));
    event.currentTarget.textContent = mapArchive.inlineShowCallouts ? '隐藏点位标注' : '显示点位标注';
  });

  const inlineViewport = document.querySelector('#mapInlineViewport');
  bindPanViewport(inlineViewport, () => mapInlinePan, (val) => { mapInlinePan = val; });
  inlineViewport?.addEventListener('wheel', (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    if (document.querySelector('#mapInlineStage')?.hidden) return;
    event.preventDefault();
    const step = event.deltaY < 0 ? 0.5 : -0.5;
    const next = Math.max(1, Math.min(MAP_ZOOM_MAX, mapArchive.inlineZoom + step));
    if (next !== mapArchive.inlineZoom) {
      mapArchive.inlineZoom = next;
      resizeInlineMap(next === 1);
    }
  }, { passive: false });

  const inlineImage = document.querySelector('#mapInlineImage');
  inlineImage?.addEventListener('load', () => resizeInlineMap(true));
  inlineImage?.addEventListener('error', (event) => {
    event.target.hidden = true;
    document.querySelector('#mapInlineCalloutLayer').hidden = true;
    document.querySelector('#mapInlineError').hidden = false;
  });

  // Escape collapses inline drawer when no modal dialog is open
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !mapArchive.activeId) return;
    const section = document.querySelector('#mapsSection');
    if (!section || section.hidden) return;
    if (document.querySelector('dialog[open]')) return;
    event.preventDefault();
    closeInlineMap(true);
  });

  // Modal preview dialog
  const dialog = document.querySelector('#mapDialog');
  const viewport = document.querySelector('#mapViewport');
  bindPanViewport(viewport, () => mapPan, (val) => { mapPan = val; });
  document.querySelector('#mapDetailClose').addEventListener('click', () => closeMapPreview());
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); closeMapPreview(); });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) closeMapPreview(); });
  const detailImage = document.querySelector('#mapDetailImage');
  detailImage.addEventListener('load', () => { if (dialog.open) resizeMapPreview(true); });
  detailImage.addEventListener('error', (event) => {
    event.target.hidden = true;
    document.querySelector('#mapCalloutLayer').hidden = true;
    document.querySelector('#mapImageError').hidden = false;
  });
  document.querySelector('#mapArchiveGrid').addEventListener('error', (event) => {
    if (event.target.tagName !== 'IMG') return;
    const fallback = document.createElement('span');
    fallback.className = 'map-image-fallback';
    fallback.textContent = '预览暂时不可用 · 点击查看底图';
    event.target.replaceWith(fallback);
  }, true);
  window.addEventListener('resize', () => {
    if (dialog.open) resizeMapPreview();
    if (mapArchive.activeId && !document.querySelector('#mapDetailDrawer')?.hidden) resizeInlineMap();
  });
  const interactiveDialog = document.querySelector('#interactiveMapDialog');
  document.querySelector('#interactiveMapClose').addEventListener('click', () => closeInteractiveMap());
  interactiveDialog.addEventListener('cancel', (event) => { event.preventDefault(); closeInteractiveMap(); });
  window.addEventListener('message', (event) => {
    if (event.origin === location.origin && event.source === document.querySelector('#interactiveMapFrame').contentWindow && event.data?.type === 'delta-map-close') closeInteractiveMap();
  });
}

function openInteractiveMap(id) {
  const entry = mapArchive.entries.find(item => item.id === id);
  if (!entry) return;
  if (!hasInteractiveMap(entry)) {
    openMapPreview(id, entry.planImageUrl ? 'plan' : 'cover');
    return;
  }
  setEntryTitle(entry.name);
  document.querySelector('#interactiveMapShare').innerHTML = shareLinkButton(entry.name, entryHash('maps', id), '复制链接');
  mapTrigger = document.activeElement;
  const query = new URL(entry.sourceUrl).search;
  const base = 'assets/maps/delta-interactive/';
  const url = base + (window.innerWidth < 760 ? 'm/index.html' : 'index.html') + query;
  const frame = document.querySelector('#interactiveMapFrame');
  frame.title = entry.game + ' · ' + entry.name + '互动地图';
  document.querySelector('#interactiveMapTitle').textContent = entry.name + ' · 互动地图';
  document.querySelector('#interactiveMapSource').href = entry.sourceUrl;
  document.querySelector('#interactiveMapStandalone').href = url;
  document.querySelector('#interactiveMapDialog').showModal();
  document.body.classList.add('modal-open');
  frame.src = url;
}

function closeInteractiveMap(updateUrl = true) {
  document.querySelector('#interactiveMapDialog').close();
  document.querySelector('#interactiveMapFrame').src = 'about:blank';
  document.body.classList.remove('modal-open');
  if (updateUrl && !mapArchive.activeId) clearMapRoute();
  if (mapTrigger?.isConnected) mapTrigger.focus();
}
