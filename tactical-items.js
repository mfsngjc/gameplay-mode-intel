/* Thematic item catalogue with inline top showcase drawer & minimalist roster cards. */
const itemArchive = {
  entries: [], categories: [], category: 'all', objectGroup: 'all',
  researchStatus: 'all', sort: 'catalogue', limit: 24, edition: 'all',
  activeId: '', renderedId: '', activeClipIndex: 0, focusTarget: null
};
const ITEM_SPEED_STEPS = [1, 1.5, 2, 0.5];
let itemPreferredSpeed = 1;
let itemPreferredMuted = true;
let itemDrawerCloseTimer = null;
let itemDrawerOpenRaf = null;

const splatoonSeries = '喷射战士系列';
const splatoonEditions = { '1': '喷射战士（初代）', '2': '喷射战士 2', '3': '喷射战士 3' };
function itemGameFamily(game) { return Object.values(splatoonEditions).includes(game) ? splatoonSeries : game; }
const itemGroupLabels = {
  equipment: '道具与功能装备', vehicle: '载具与炮台', world: '场景交互物', creative: '创意模式道具',
  main_weapon: '主武器配装', sub_weapon: '次要武器（副武器）', special_weapon: '特殊武器（大招）',
  gear_ability: '装备能力', mode_weapon: '模式专用武器'
};
const itemShortGroupLabels = {
  equipment: '道具', vehicle: '载具', world: '交互物', creative: '创意',
  main_weapon: '主武器', sub_weapon: '副武器', special_weapon: '大招',
  gear_ability: '能力', mode_weapon: '模式专用'
};
const itemStatusLabels = { documented: '含机制详录', catalogued: '目录已收录' };

function itemPrefersReducedMotion() {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function scrollToItemDetailTop() {
  const behavior = itemPrefersReducedMotion() ? 'instant' : 'smooth';
  const target = $('#itemDetailDrawer') || $('#itemsSection');
  if (target && typeof target.getBoundingClientRect === 'function') {
    const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 76);
    window.scrollTo({ top, behavior });
  } else {
    window.scrollTo({ top: 0, behavior });
  }
}
function isTacticalItem(entry) { return entry.contentKind === 'tactical_item'; }
function itemCategory(id) { return itemArchive.categories.find((category) => category.id === id); }
function normalizeTacticalItem(entry) {
  return {
    ...entry, kind: 'items', contentKind: 'tactical_item', modeName: entry.name,
    imageUrl: entry.image?.path || '', imageSource: entry.image?.caption || '',
    oneLineRule: entry.mechanic, type: [itemCategory(entry.category)?.label || entry.category, entry.objectType],
    tags: [], sourceModeIds: []
  };
}
function itemVersions(entry) {
  return (entry.coreUpdateIds || []).map((id) => (state.coreUpdates || []).find((version) => version.id === id))
    .filter((version) => version?.publicationStatus === 'ready');
}
function resolveTacticalItem(id) {
  if (!id) return undefined;
  return itemArchive.entries.find((entry) => entry.id === id || entry.legacyIds.includes(id));
}
function loadTacticalCatalogue(data) {
  if (!Array.isArray(data.items) || !Array.isArray(data.categories)) throw new Error('主题道具资料格式有误');
  itemArchive.categories = data.categories;
  itemArchive.entries = data.items.filter((entry) => entry.publicationStatus === 'ready').map(normalizeTacticalItem);
  let migrated = false;
  for (const entry of itemArchive.entries) {
    for (const id of entry.legacyIds) {
      if (state.collected.delete(id)) { state.collected.add(entry.id); migrated = true; }
    }
  }
  if (migrated) saveCollected();
}
function modeCoreUpdates() {
  // Version evidence stays in the item dossier; do not duplicate it in the mode library.
  const linkedIds = new Set(itemArchive.entries.flatMap(entry => entry.coreUpdateIds));
  return state.coreUpdates.filter(entry => entry.publicationStatus === 'ready' && !linkedIds.has(entry.id));
}
function normalizedItemText(text) {
  return String(text || '').normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
function itemMatchesQuery(entry, query = state.query) {
  const text = normalizedItemText([entry.name, entry.englishName, entry.game, entry.mechanic, entry.objectType,
    itemCategory(entry.category)?.label, itemCategory(entry.category)?.description, itemGroupLabels[entry.objectGroup],
    entry.tacticalProfile?.operation, entry.tacticalProfile?.effect, ...entry.searchAliases,
    ...itemVersions(entry).map((version) => [version.versionLabel, version.tacticalProfile?.role].join(' '))].join(' '));
  const compact = text.replaceAll(' ', '');
  return normalizedItemText(query).split(/\s+/).every((word) => text.includes(word) || compact.includes(word));
}
function matchesTacticalItem(entry, { ignoreCategory = false } = {}) {
  return (ignoreCategory || itemArchive.category === 'all' || entry.category === itemArchive.category) &&
    (state.gameFilter === 'all' || itemGameFamily(entry.game) === state.gameFilter) &&
    (itemArchive.edition === 'all' || entry.game === splatoonEditions[itemArchive.edition]) &&
    (itemArchive.objectGroup === 'all' || entry.objectGroup === itemArchive.objectGroup) &&
    (itemArchive.researchStatus === 'all' || entry.researchStatus === itemArchive.researchStatus) &&
    itemMatchesQuery(entry);
}
function getFilteredTacticalItems() {
  return itemArchive.entries.filter((entry) => matchesTacticalItem(entry)).sort((a, b) => {
    if (itemArchive.sort === 'name') return a.name.localeCompare(b.name, 'zh-CN');
    if (itemArchive.sort === 'documented' && a.researchStatus !== b.researchStatus) return a.researchStatus === 'documented' ? -1 : 1;
    return a.catalogOrder - b.catalogOrder;
  });
}
function clearItemEntry() {
  if (!itemArchive.activeId) return;
  closeItemViewer();
  itemArchive.activeId = '';
  itemArchive.activeClipIndex = 0;
  if (typeof setEntryTitle === 'function') setEntryTitle('');
}
function resetItemFilters() {
  clearItemEntry();
  itemArchive.category = 'all'; itemArchive.objectGroup = 'all'; itemArchive.researchStatus = 'all'; itemArchive.edition = 'all';
  itemArchive.sort = 'catalogue'; itemArchive.limit = 24;
}
function readItemRoute(params) {
  const oldEdition = Object.keys(splatoonEditions).find(key => splatoonEditions[key] === params.get('game'));
  if (oldEdition) state.gameFilter = splatoonSeries;
  itemArchive.edition = oldEdition || (state.gameFilter === splatoonSeries && Object.hasOwn(splatoonEditions, params.get('edition')) ? params.get('edition') : 'all');
  itemArchive.category = itemCategory(params.get('category')) ? params.get('category') : 'all';
  itemArchive.objectGroup = Object.hasOwn(itemGroupLabels, params.get('object')) ? params.get('object') : 'all';
  itemArchive.researchStatus = Object.hasOwn(itemStatusLabels, params.get('status')) ? params.get('status') : 'all';
  itemArchive.sort = ['name', 'documented'].includes(params.get('sort')) ? params.get('sort') : 'catalogue';
  itemArchive.limit = 24;

  const requested = params.get('entry') || '';
  const resolved = resolveTacticalItem(requested);
  const nextId = resolved ? resolved.id : '';
  if (nextId !== itemArchive.activeId) {
    itemArchive.focusTarget = nextId ? 'detail' : (itemArchive.activeId ? 'card:' + itemArchive.activeId : null);
    itemArchive.activeId = nextId;
    itemArchive.activeClipIndex = 0;
  }
  if (typeof setEntryTitle === 'function') {
    setEntryTitle(resolved ? (resolved.name + ' · ' + resolved.game) : '');
  }
}
function focusItemRoute() {
  if (!itemArchive.focusTarget) return;
  const target = itemArchive.focusTarget;
  itemArchive.focusTarget = null;
  if (target === 'detail') {
    scrollToItemDetailTop();
    $('#itemDetailHeading')?.focus?.({ preventScroll: true });
  } else if (target.startsWith('card:')) {
    const id = target.slice(5);
    const card = document.querySelector?.('[data-item-entry="' + CSS.escape(id) + '"]');
    card?.focus?.({ preventScroll: true });
  }
}
function itemHash(entryId = itemArchive.activeId) {
  const params = new URLSearchParams();
  if (state.gameFilter !== 'all') params.set('game', state.gameFilter);
  if (state.gameFilter === splatoonSeries && itemArchive.edition !== 'all') params.set('edition', itemArchive.edition);
  if (itemArchive.category !== 'all') params.set('category', itemArchive.category);
  if (itemArchive.objectGroup !== 'all') params.set('object', itemArchive.objectGroup);
  if (itemArchive.researchStatus !== 'all') params.set('status', itemArchive.researchStatus);
  if (itemArchive.sort !== 'catalogue') params.set('sort', itemArchive.sort);
  if (state.query) params.set('q', state.query);
  if (entryId) params.set('entry', entryId);
  return '#items' + (params.size ? '?' + params.toString() : '');
}
function tacticalImageLabel(entry) {
  const picture = entry.image;
  if (!picture) return '';
  if (picture.sourceType === 'game_asset') return '游戏图标';
  if (picture.sourceType === 'replica_asset') return '复制品外观参考';
  if (picture.sourceType === 'video_cover') return '实机原片封面';
  if (picture.sourceType === 'rule_icon') return '规则图标';
  if (picture.sourceType === 'gameplay_frame') return '实机画面';
  const origin = picture.sourceType === 'official' ? '官方' : '社区';
  return origin + ({ icon: '道具图', art: '配图', scene: '场景图', group: '合照' }[picture.kind] || '配图');
}
function tacticalImage(entry, { detail = false } = {}) {
  const picture = entry.image;
  if (!picture || !safeUrl(picture.path)) return '';
  const background = /^#[0-9a-f]{6}$/i.test(picture.background) ? picture.background : '#edf1e8';
  const label = tacticalImageLabel(entry);
  const original = safeUrl(picture.originalSha256 ? picture.assetSourceUrl : picture.path);
  const media = '<span class="item-image-surface" style="--item-image-bg:' + background + '">' +
    '<img data-item-image src="' + escapeHtml(safeUrl(picture.path)) + '" alt="' + escapeHtml(picture.alt) + '" width="' + picture.width + '" height="' + picture.height + '" ' + (detail ? 'loading="eager"' : 'loading="lazy" fetchpriority="low"') + ' decoding="async">' +
    '<span class="item-image-unavailable" hidden>图片暂不可用</span></span>';
  if (!detail) return '<button type="button" class="item-card-image" tabindex="-1" data-action="open-item" data-id="' + escapeHtml(entry.id) + '" aria-label="查看 ' + escapeHtml(entry.name) + ' 的图片与资料">' +
    media + '<span class="item-image-label ' + (picture.sourceType === 'community' ? 'is-community' : '') + '">' + label + '</span>' +
    (picture.kind === 'group' ? '<span class="item-image-hint">' + escapeHtml(picture.caption) + '</span>' : '') + '</button>';
  return '<figure class="item-detail-figure"><a class="item-original-image" href="' + escapeHtml(original) + '" target="_blank" rel="noopener noreferrer" aria-label="打开 ' + escapeHtml(entry.name) + ' 原图">' + media + '</a>' +
    '<figcaption><span class="item-image-label ' + (picture.sourceType === 'community' ? 'is-community' : '') + '">' + label + '</span><span>' + escapeHtml(picture.caption) + '</span>' +
    '<span class="item-image-credit">' + escapeHtml(picture.sourceName) + ' · <a href="' + escapeHtml(safeUrl(picture.sourcePageUrl)) + '" target="_blank" rel="noopener noreferrer">图片出处 ↗</a> · ' +
    '<a href="' + escapeHtml(original) + '" target="_blank" rel="noopener noreferrer">打开原图 ↗</a></span>' +
    (picture.sourceType === 'community' ? '<span class="item-image-community-note">官方缺图补充 · 社区来源</span>' : '') + '</figcaption></figure>';
}
function handleTacticalImageError(event) {
  if (!event.target.matches?.('img[data-item-image]')) return false;
  event.target.hidden = true;
  const surface = event.target.closest('.item-image-surface, .item-thumb-frame, .item-dossier-thumb');
  surface?.classList.add('has-image-error');
  const fallback = surface?.querySelector('.item-image-unavailable, .item-thumb-fallback');
  if (fallback) fallback.hidden = false;
  return true;
}

function itemShortBadge(entry) {
  const cat = itemCategory(entry.category);
  if (entry.objectGroup && ['main_weapon', 'sub_weapon', 'special_weapon', 'gear_ability', 'mode_weapon'].includes(entry.objectGroup)) {
    return itemShortGroupLabels[entry.objectGroup];
  }
  const raw = String(cat?.label || entry.objectType || '').trim();
  if (raw.includes('与')) return raw.split('与')[0];
  return raw.slice(0, 4);
}
function itemHasDemoMedia(entry) {
  if (entry.weaponDemo) return true;
  return typeof ItemDemos !== 'undefined' && ItemDemos.clips(entry).length > 0;
}
function renderItemThumb(entry, className) {
  const picture = entry.image;
  const src = picture && safeUrl(picture.path);
  const bg = picture && /^#[0-9a-f]{6}$/i.test(picture.background) ? picture.background : '';
  const fallbackLabel = escapeHtml((entry.name || entry.englishName || '?').slice(0, 2));
  const hasDemo = itemHasDemoMedia(entry);
  return '<div class="' + className + '"' + (bg ? ' style="--item-thumb-bg:' + bg + '"' : '') + '>' +
    (src
      ? '<img data-item-image src="' + escapeHtml(src) + '" alt="' + escapeHtml(entry.name) + '" loading="lazy" decoding="async">' +
        '<span class="item-thumb-fallback" hidden>' + fallbackLabel + '</span>'
      : '<span class="item-thumb-fallback">' + fallbackLabel + '</span>') +
    (hasDemo && className === 'item-thumb-frame'
      ? '<span class="item-demo-badge" title="含实机演示" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>'
      : '') +
    '</div>';
}

// Minimalist Roster Card: Thumbnail + Name + Short Category Badge + 1-line Core Mechanic
function tacticalCard(entry) {
  const isActive = entry.id === itemArchive.activeId;
  const badge = itemShortBadge(entry);
  const subtitle = entry.mechanic || entry.englishName || '';
  return '<article class="item-card" data-id="' + escapeHtml(entry.id) + '">' +
    '<a class="item-card-link' + (isActive ? ' is-active' : '') + '" data-item-entry="' + escapeHtml(entry.id) +
    '" href="' + escapeHtml(itemHash(entry.id)) + '"' + (isActive ? ' aria-current="true"' : '') +
    ' aria-label="查看 ' + escapeHtml(entry.name) + ' 演示与资料">' +
      renderItemThumb(entry, 'item-thumb-frame') +
      '<div class="item-card-body">' +
        '<div class="item-card-heading">' +
          '<h3 class="item-card-name">' + escapeHtml(entry.name) + '</h3>' +
          (badge ? '<span class="item-cat-badge">' + escapeHtml(badge) + '</span>' : '') +
        '</div>' +
        (subtitle ? '<span class="item-card-sub">' + escapeHtml(subtitle) + '</span>' : '') +
      '</div>' +
    '</a></article>';
}

/* ==================== INLINE TOP SHOWCASE PLAYER & DRAWER ==================== */
function formatItemSeconds(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
function itemClipRevision(path, hash) {
  return /^[a-f0-9]{64}$/.test(hash) ? path + '?v=' + hash.slice(0, 16) : path;
}
function itemClipSourceLink(clip) {
  try {
    const url = new URL(clip.sourceUrl);
    if (url.hostname === 'www.youtube.com' && Number.isFinite(clip.sourceStartSeconds)) {
      url.searchParams.set('t', Math.floor(clip.sourceStartSeconds) + 's');
    }
    return url.href;
  } catch { return ''; }
}
function buildItemCustomPlayerMarkup(src, poster, label) {
  const speedLabel = itemPreferredSpeed === 1 ? '倍速' : itemPreferredSpeed + 'x';
  return '<div class="item-custom-player">' +
    '<video src="' + escapeHtml(src) + '"' + (poster ? ' poster="' + escapeHtml(poster) + '"' : '') +
    ' autoplay loop playsinline preload="metadata"' + (itemPreferredMuted ? ' muted' : '') +
    ' aria-label="' + escapeHtml(label || '道具实机演示') + '"></video>' +
    '<div class="item-player-hud">' +
      '<div class="item-player-progress" role="slider" aria-label="播放进度" tabindex="0">' +
        '<div class="item-player-progress-fill"></div>' +
      '</div>' +
      '<div class="item-player-controls-row">' +
        '<div class="item-player-left">' +
          '<button type="button" class="item-hud-btn" data-item-hud="play" aria-label="播放或暂停">' +
            '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>' +
          '</button>' +
          '<button type="button" class="item-hud-btn" data-item-hud="mute" aria-label="静音切换">' +
            (itemPreferredMuted
              ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'
              : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>') +
          '</button>' +
          '<span class="item-hud-time" data-item-hud-time>00:00 / 00:00</span>' +
        '</div>' +
        '<div class="item-player-right">' +
          '<button type="button" class="item-hud-pill" data-item-hud="back" title="后退 1 秒" aria-label="后退 1 秒">-1s</button>' +
          '<button type="button" class="item-hud-pill" data-item-hud="speed" aria-label="切换播放倍速">' + escapeHtml(speedLabel) + '</button>' +
          '<button type="button" class="item-hud-btn" data-item-hud="wide" title="宽屏视图" aria-label="宽屏视图">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="1.5"/></svg>' +
          '</button>' +
          '<button type="button" class="item-hud-btn" data-item-hud="fullscreen" title="全屏" aria-label="全屏">' +
            '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}
function wireItemCustomPlayer(container) {
  const player = container?.querySelector('.item-custom-player');
  const video = player?.querySelector('video');
  if (!player || !video) return;

  video.muted = itemPreferredMuted;
  video.playbackRate = itemPreferredSpeed;

  const fill = player.querySelector('.item-player-progress-fill');
  const progress = player.querySelector('.item-player-progress');
  const timeEl = player.querySelector('[data-item-hud-time]');
  const playBtn = player.querySelector('[data-item-hud="play"]');
  const muteBtn = player.querySelector('[data-item-hud="mute"]');
  const speedBtn = player.querySelector('[data-item-hud="speed"]');

  const syncPlayIcon = () => {
    if (!playBtn) return;
    playBtn.innerHTML = video.paused
      ? '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>';
  };
  const syncMuteIcon = () => {
    if (!muteBtn) return;
    muteBtn.innerHTML = video.muted
      ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
  };
  const syncTime = () => {
    const dur = video.duration || 0;
    const cur = video.currentTime || 0;
    if (fill) fill.style.width = (dur > 0 ? Math.min(100, (cur / dur) * 100) : 0) + '%';
    if (timeEl) timeEl.textContent = formatItemSeconds(cur) + ' / ' + formatItemSeconds(dur);
  };

  video.addEventListener('loadedmetadata', () => {
    video.playbackRate = itemPreferredSpeed;
    syncTime();
  });
  video.addEventListener('timeupdate', syncTime);
  video.addEventListener('play', syncPlayIcon);
  video.addEventListener('pause', syncPlayIcon);
  video.addEventListener('volumechange', syncMuteIcon);
  video.addEventListener('click', () => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  });

  progress?.addEventListener('click', e => {
    if (!video.duration) return;
    const rect = progress.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
  });

  player.addEventListener('click', e => {
    const btn = e.target.closest('[data-item-hud]');
    if (!btn) return;
    const action = btn.dataset.itemHud;
    if (action === 'play') {
      if (video.paused) video.play().catch(() => {});
      else video.pause();
    } else if (action === 'mute') {
      video.muted = !video.muted;
      itemPreferredMuted = video.muted;
      syncMuteIcon();
    } else if (action === 'back') {
      video.currentTime = Math.max(0, video.currentTime - 1);
    } else if (action === 'speed') {
      const nextIdx = (ITEM_SPEED_STEPS.indexOf(itemPreferredSpeed) + 1) % ITEM_SPEED_STEPS.length;
      itemPreferredSpeed = ITEM_SPEED_STEPS[nextIdx];
      video.playbackRate = itemPreferredSpeed;
      if (speedBtn) speedBtn.textContent = itemPreferredSpeed === 1 ? '倍速' : itemPreferredSpeed + 'x';
    } else if (action === 'wide') {
      player.closest('.item-showcase-stage')?.classList.toggle('is-wide-stage');
    } else if (action === 'fullscreen') {
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      else (player.requestFullscreen || video.requestFullscreen)?.call(player)?.catch?.(() => {});
    }
  });

  video.play().catch(() => { syncPlayIcon(); });
}

function renderItemStageMedia(entry, clipIdx = 0) {
  const clips = typeof ItemDemos === 'undefined' ? [] : ItemDemos.clips(entry);
  if (clips.length) {
    const safeIdx = Math.max(0, Math.min(clipIdx, clips.length - 1));
    const clip = clips[safeIdx];
    const videoSrc = itemClipRevision(clip.path, clip.sha256);
    const posterSrc = itemClipRevision(clip.posterPath, clip.posterSha256);
    const title = entry.name + ' · ' + (clip.title || '操作演示');
    const srcUrl = itemClipSourceLink(clip);
    return {
      hasVideo: true,
      viewport: buildItemCustomPlayerMarkup(videoSrc, posterSrc, title),
      caption: '<div class="item-stage-caption">' +
        '<span class="item-stage-caption-text">' + escapeHtml(clip.caption || clip.title || '实机演示节选') + '</span>' +
        '<span class="item-stage-caption-meta">' +
          escapeHtml((clip.sourceType === 'official' ? '官方' : '社区') + ' · ' + clip.sourceName + (clip.versionLabel ? ' · ' + clip.versionLabel : '')) +
          (srcUrl ? ' · <a href="' + escapeHtml(srcUrl) + '" target="_blank" rel="noopener noreferrer">原视频 ↗</a>' : '') +
        '</span></div>'
    };
  }
  if (entry.weaponDemo) {
    const d = entry.weaponDemo;
    const scopes = { exact: '本件演示', main: '同主武器演示', family: '同系列型号合讲', mode: '模式实机' };
    const label = (scopes[d.scope] || '实机演示') + ' · ' + d.subject;
    const whole = Math.floor(d.start || 0);
    const mins = Math.floor(whole / 60);
    const time = (mins >= 60 ? Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0') : mins) + ':' + String(whole % 60).padStart(2, '0');
    const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(d.video) + '&t=' + whole + 's';
    if (d.local && safeUrl(d.local)) {
      return {
        hasVideo: true,
        viewport: buildItemCustomPlayerMarkup(safeUrl(d.local), '', label),
        caption: '<div class="item-stage-caption">' +
          '<span class="item-stage-caption-text">' + escapeHtml(label) + '</span>' +
          '<span class="item-stage-caption-meta">' + escapeHtml([d.channel, d.date].filter(Boolean).join(' · ')) +
          ' · <a href="' + escapeHtml(watchUrl) + '" target="_blank" rel="noopener noreferrer">从 ' + time + ' 打开原片 ↗</a></span></div>'
      };
    }
    const ytPoster = 'https://i.ytimg.com/vi/' + encodeURIComponent(d.video) + '/hqdefault.jpg';
    return {
      hasVideo: true,
      viewport: '<button type="button" class="item-yt-poster" data-item-yt-play="' + escapeHtml(entry.id) + '" aria-label="播放：' + escapeHtml(label) + '">' +
        '<img src="' + escapeHtml(ytPoster) + '" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer">' +
        '<span class="item-yt-play-pill"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>播放实机演示（' + time + '）</span></button>',
      caption: '<div class="item-stage-caption">' +
        '<span class="item-stage-caption-text">' + escapeHtml(label) + '</span>' +
        '<span class="item-stage-caption-meta">' + escapeHtml([d.channel, d.date].filter(Boolean).join(' · ')) +
        ' · <a href="' + escapeHtml(watchUrl) + '" target="_blank" rel="noopener noreferrer">原片 ↗</a></span></div>'
    };
  }
  const picture = entry.image;
  if (picture && safeUrl(picture.path)) {
    const bg = /^#[0-9a-f]{6}$/i.test(picture.background) ? picture.background : '#edf1e8';
    const original = safeUrl(picture.originalSha256 ? picture.assetSourceUrl : picture.path);
    return {
      hasVideo: false,
      viewport: '<div class="item-stage-image-box" style="--item-image-bg:' + bg + '">' +
        '<img data-item-image src="' + escapeHtml(safeUrl(picture.path)) + '" alt="' + escapeHtml(picture.alt) + '" loading="eager" decoding="async">' +
        '<span class="item-image-label ' + (picture.sourceType === 'community' ? 'is-community' : '') + '">' + tacticalImageLabel(entry) + '</span>' +
        '</div>',
      caption: '<div class="item-stage-caption">' +
        '<span class="item-stage-caption-text">' + escapeHtml(picture.caption) + '</span>' +
        '<span class="item-stage-caption-meta">' + escapeHtml(picture.sourceName) +
        ' · <a href="' + escapeHtml(safeUrl(picture.sourcePageUrl)) + '" target="_blank" rel="noopener noreferrer">出处 ↗</a>' +
        ' · <a href="' + escapeHtml(original) + '" target="_blank" rel="noopener noreferrer">原图 ↗</a></span></div>'
    };
  }
  return {
    hasVideo: false,
    viewport: '<span class="item-video-status">该道具的演示画面待补充</span>',
    caption: ''
  };
}

function renderItemCompactProfile(entry) {
  const p = entry.tacticalProfile;
  if (!p) return '';
  const rows = [];
  const mainSummary = String(entry.weaponOperation || entry.mechanic || '').trim();
  if (p.operation && p.operation.trim() !== mainSummary) rows.push(['操作', p.operation]);
  if (p.effect && p.effect.trim() !== mainSummary && p.effect.trim() !== p.operation?.trim()) rows.push(['效果', p.effect]);
  if (p.acquisition) rows.push(['获取', p.acquisition]);
  if (p.limits) rows.push(['限制', p.limits]);
  if (!rows.length) return '';
  return '<dl class="item-profile-facts">' + rows.map(([k, v]) =>
    '<div><dt>' + escapeHtml(k) + '</dt><dd>' + escapeHtml(v) + '</dd></div>'
  ).join('') + '</dl>';
}

function renderItemShowcase(entry, clipIdx = 0) {
  const category = itemCategory(entry.category);
  const clips = typeof ItemDemos === 'undefined' ? [] : ItemDemos.clips(entry);
  const safeClipIdx = Math.max(0, Math.min(clipIdx, Math.max(0, clips.length - 1)));
  const stage = renderItemStageMedia(entry, safeClipIdx);
  const collected = state.collected.has(entry.id);
  const sourceUrl = safeUrl(entry.sourceUrl);

  const list = getFilteredTacticalItems();
  const pool = list.some(e => e.id === entry.id) ? list : itemArchive.entries;
  const pos = pool.findIndex(e => e.id === entry.id);
  const prevItem = pos > 0 ? pool[pos - 1] : pool[pool.length - 1];
  const nextItem = pos >= 0 && pos < pool.length - 1 ? pool[pos + 1] : pool[0];

  const kit = entry.weaponKit || [];
  const summaryText = entry.weaponOperation || entry.mechanic || '';

  return '<div class="item-page-topbar">' +
      '<a class="item-back-link" href="' + escapeHtml(itemHash('')) + '" data-item-back>✕ 收起演示</a>' +
      '<div class="item-topbar-nav">' +
        (pool.length > 1 && prevItem
          ? '<a class="item-sibling-link" href="' + escapeHtml(itemHash(prevItem.id)) + '" data-item-entry="' + escapeHtml(prevItem.id) + '">‹ ' + escapeHtml(prevItem.name) + '</a>'
          : '') +
        (pool.length > 1 && nextItem
          ? '<a class="item-sibling-link" href="' + escapeHtml(itemHash(nextItem.id)) + '" data-item-entry="' + escapeHtml(nextItem.id) + '">' + escapeHtml(nextItem.name) + ' ›</a>'
          : '') +
        '<button type="button" class="item-action-btn' + (collected ? ' is-collected' : '') + '" data-action="collect" data-item-inline-collect data-id="' + escapeHtml(entry.id) + '" aria-pressed="' + collected + '">' + icon('bookmark') + '<span>' + (collected ? '已收藏' : '收藏') + '</span></button>' +
        '<button type="button" class="item-action-btn" data-action="copy" data-id="' + escapeHtml(entry.id) + '">复制 MD</button>' +
        (sourceUrl ? '<a class="item-action-btn" href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">资料来源 ↗</a>' : '') +
      '</div>' +
    '</div>' +

    '<section class="item-showcase-stage" aria-label="道具实机演示">' +
      '<span class="item-bp-mark item-bp-dots-quad" aria-hidden="true"></span>' +
      '<span class="item-bp-mark item-bp-dash-bottom" aria-hidden="true"></span>' +

      '<div class="item-stage-info-col">' +
        '<div class="item-dossier-head">' +
          renderItemThumb(entry, 'item-dossier-thumb') +
          '<div class="item-dossier-titles">' +
            '<div class="item-dossier-meta-line">' +
              '<span class="item-dossier-tag">' + escapeHtml(category?.label || entry.objectType) + '</span>' +
              '<span>' + escapeHtml(entry.game) + '</span>' +
              (entry.researchStatus === 'documented' ? '<span class="item-dossier-doc">机制详录</span>' : '') +
            '</div>' +
            '<h2 id="itemDetailHeading" tabindex="-1">' + escapeHtml(entry.name) + '</h2>' +
            (entry.englishName
              ? '<span class="item-dossier-en" lang="en">' + escapeHtml(entry.englishName) + (entry.japaneseName ? ' · ' + escapeHtml(entry.japaneseName) : '') + '</span>'
              : '') +
          '</div>' +
        '</div>' +

        (clips.length > 1
          ? '<div class="item-clip-tabs-track"><div class="item-clip-tabs" role="tablist" aria-label="演示片段切换">' +
              clips.map((c, idx) =>
                '<button type="button" class="item-clip-tab" role="tab" data-item-clip-tab="' + idx + '" aria-selected="' + (idx === safeClipIdx) + '" tabindex="' + (idx === safeClipIdx ? '0' : '-1') + '">' +
                escapeHtml(c.title || ('片段 ' + (idx + 1))) + '</button>'
              ).join('') +
            '</div></div>'
          : '') +

        (summaryText ? '<p class="item-stage-summary">' + escapeHtml(summaryText) + '</p>' : '') +

        (kit.length
          ? '<div class="item-kit-row">' + kit.map((ref, i) =>
              '<a class="item-kit-chip" href="' + escapeHtml(itemHash(ref.id)) + '" data-item-entry="' + escapeHtml(ref.id) + '">' +
              '<small>' + (entry.startingKit ? '起始' : '') + (i === 0 ? '副武器' : '大招') + '</small>' +
              '<strong>' + escapeHtml(ref.name) + ' ↗</strong></a>'
            ).join('') + '</div>'
          : '') +

        renderItemCompactProfile(entry) +
      '</div>' +

      '<div class="item-stage-media-col">' +
        '<div class="item-stage-frame">' +
          '<div class="item-stage-viewport" id="itemStageViewport">' + stage.viewport + '</div>' +
        '</div>' +
        '<div id="itemStageCaption">' + stage.caption + '</div>' +
      '</div>' +
    '</section>' +

    (stage.hasVideo && entry.image
      ? '<section class="item-blueprint-section"><details class="item-disclosure"><summary>查看道具外观与图片出处</summary>' + tacticalImage(entry, { detail: true }) + '</details></section>'
      : '') +

    (entry.coreUpdateIds?.length
      ? '<section class="item-blueprint-section"><details class="item-disclosure"><summary>历史版本详录（' + entry.coreUpdateIds.length + ' 个版本）</summary><div id="itemVersionDetails">' + tacticalItemVersionDetail(entry) + '</div></details></section>'
      : '') +

    (entry.evidenceLinks?.length
      ? '<section class="item-blueprint-section"><details class="item-disclosure"><summary>参考资料与出处（' + entry.evidenceLinks.length + '）</summary>' + coreUpdateEvidenceDetail(entry) + '</details></section>'
      : '');
}

function selectItemClip(entry, nextIdx) {
  const clips = typeof ItemDemos === 'undefined' ? [] : ItemDemos.clips(entry);
  if (!clips.length) return;
  itemArchive.activeClipIndex = Math.max(0, Math.min(nextIdx, clips.length - 1));
  const detailRoot = $('#itemDetailView');
  if (!detailRoot) return;

  detailRoot.querySelectorAll('[data-item-clip-tab]').forEach(btn => {
    const active = Number(btn.dataset.itemClipTab) === itemArchive.activeClipIndex;
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
  });

  const stage = renderItemStageMedia(entry, itemArchive.activeClipIndex);
  const viewport = $('#itemStageViewport');
  const captionHost = $('#itemStageCaption');
  if (captionHost) captionHost.innerHTML = stage.caption;
  if (!viewport) return;

  stopItemMedia(viewport);
  viewport.innerHTML = stage.viewport;
  wireItemCustomPlayer(viewport);
}

function stopItemMedia(root) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('iframe, video').forEach(el => {
    if (el.tagName === 'VIDEO') {
      try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
    }
    el.remove();
  });
}

function collapseItemDetailDrawer(immediate = false) {
  const drawer = $('#itemDetailDrawer');
  const detailView = $('#itemDetailView');
  if (itemDrawerOpenRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(itemDrawerOpenRaf);
    itemDrawerOpenRaf = null;
  }
  if (itemDrawerCloseTimer) {
    clearTimeout(itemDrawerCloseTimer);
    itemDrawerCloseTimer = null;
  }
  if (detailView) stopItemMedia(detailView);
  itemArchive.renderedId = '';
  if (!drawer) {
    if (detailView) detailView.innerHTML = '';
    return;
  }
  const finish = () => {
    if (itemArchive.activeId) return;
    drawer.hidden = true;
    if (detailView) {
      detailView.classList?.remove?.('is-switching');
      detailView.innerHTML = '';
    }
  };
  if (immediate || drawer.hidden || itemPrefersReducedMotion() || typeof setTimeout !== 'function') {
    drawer.classList?.remove?.('is-open');
    finish();
    return;
  }
  drawer.classList?.remove?.('is-open');
  const onEnd = e => {
    if (e.target !== drawer || e.propertyName !== 'grid-template-rows') return;
    drawer.removeEventListener('transitionend', onEnd);
    if (itemDrawerCloseTimer) { clearTimeout(itemDrawerCloseTimer); itemDrawerCloseTimer = null; }
    finish();
  };
  drawer.addEventListener?.('transitionend', onEnd);
  itemDrawerCloseTimer = setTimeout(() => {
    drawer.removeEventListener?.('transitionend', onEnd);
    itemDrawerCloseTimer = null;
    finish();
  }, 420);
}

function closeItemViewer() {
  document.body?.classList?.remove?.('has-item-detail');
  collapseItemDetailDrawer(true);
}

function openItemEntry(id) {
  const entry = resolveTacticalItem(id);
  if (!entry) return;
  if (itemArchive.activeId === entry.id) {
    scrollToItemDetailTop();
    return;
  }
  const prevId = itemArchive.activeId;
  itemArchive.activeId = entry.id;
  itemArchive.activeClipIndex = 0;
  if (typeof setEntryTitle === 'function') setEntryTitle(entry.name + ' · ' + entry.game);
  if (prevId) history.replaceState(null, '', itemHash(entry.id));
  else history.pushState(null, '', itemHash(entry.id));
  renderTacticalItems();
  if (entry.coreUpdateIds?.length && typeof loadItemDetailVersions === 'function' && !workspaceDataReady.has('coreUpdates')) {
    loadItemDetailVersions(entry);
  }
  scrollToItemDetailTop();
  $('#itemDetailHeading')?.focus?.({ preventScroll: true });
}

function closeItemEntry() {
  if (!itemArchive.activeId) return;
  const prev = itemArchive.activeId;
  itemArchive.activeId = '';
  itemArchive.activeClipIndex = 0;
  if (typeof setEntryTitle === 'function') setEntryTitle('');
  history.pushState(null, '', itemHash(''));
  renderTacticalItems();
  if (prev) {
    $('#itemsSection')?.querySelector?.('[data-item-entry="' + CSS.escape(prev) + '"]')?.focus?.({ preventScroll: true });
  }
}

function syncItemInlineCollect(id) {
  const btn = $('#itemDetailView')?.querySelector('[data-item-inline-collect]');
  if (!btn || btn.dataset.id !== id) return;
  const collected = state.collected.has(id);
  btn.classList.toggle('is-collected', collected);
  btn.setAttribute('aria-pressed', String(collected));
  const label = btn.querySelector('span');
  if (label) label.textContent = collected ? '已收藏' : '收藏';
}

function renderItemGames() {
  const families = [...new Set(itemArchive.entries.map(entry => itemGameFamily(entry.game)))];
  const buttons = (options, group, selected) => options.map(([value, label]) =>
    '<button type="button" data-item-' + group + '="' + escapeHtml(value) + '" aria-pressed="' + (value === selected) + '">' + escapeHtml(label) + '</button>').join('');
  $('#itemGameField').hidden = families.length < 2 && !families.includes(splatoonSeries);
  $('#itemGameButtons').innerHTML = buttons([['all', '全部游戏'], ...families.map(game => [game, game === 'Fortnite' ? 'Fortnite · 堡垒之夜' : game])], 'game', state.gameFilter);
  $('#itemEditionField').hidden = state.gameFilter !== splatoonSeries;
  $('#itemEditionButtons').innerHTML = buttons([['all', '全部代数'], ['1', '初代'], ['2', '二代'], ['3', '三代']], 'edition', itemArchive.edition);
  const isSeries = state.gameFilter === splatoonSeries;
  $('#itemWeaponField').hidden = !isSeries;
  $('#itemObjectField').hidden = isSeries;
  if (isSeries) $('#itemWeaponButtons').innerHTML = buttons([['all', '全部'], ['main_weapon', '主武器'],
    ['sub_weapon', '副武器'], ['special_weapon', '大招'], ['gear_ability', '装备能力'], ['mode_weapon', '模式专用']], 'group', itemArchive.objectGroup);
}

function renderTacticalItems() {
  const drawer = $('#itemDetailDrawer');
  const detailView = $('#itemDetailView');
  const activeEntry = itemArchive.activeId ? resolveTacticalItem(itemArchive.activeId) : null;

  document.body?.classList?.toggle?.('has-item-detail', Boolean(activeEntry));

  if (activeEntry && detailView) {
    if (itemArchive.renderedId !== activeEntry.id) {
      if (itemDrawerCloseTimer) { clearTimeout(itemDrawerCloseTimer); itemDrawerCloseTimer = null; }
      if (itemDrawerOpenRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(itemDrawerOpenRaf);
        itemDrawerOpenRaf = null;
      }
      const wasOpen = Boolean(drawer && !drawer.hidden && drawer.classList?.contains?.('is-open'));
      stopItemMedia(detailView);
      detailView.innerHTML = renderItemShowcase(activeEntry, itemArchive.activeClipIndex);
      itemArchive.renderedId = activeEntry.id;
      wireItemCustomPlayer(detailView.querySelector?.('#itemStageViewport'));
      if (activeEntry.coreUpdateIds?.length && typeof loadItemDetailVersions === 'function' && !workspaceDataReady.has('coreUpdates')) {
        loadItemDetailVersions(activeEntry);
      }

      if (drawer) {
        if (wasOpen) {
          detailView.classList?.remove?.('is-switching');
          void detailView.offsetWidth;
          detailView.classList?.add?.('is-switching');
        } else {
          detailView.classList?.remove?.('is-switching');
          drawer.hidden = false;
          drawer.classList?.remove?.('is-open');
          if (typeof requestAnimationFrame === 'function' && !itemPrefersReducedMotion()) {
            itemDrawerOpenRaf = requestAnimationFrame(() => {
              itemDrawerOpenRaf = requestAnimationFrame(() => {
                itemDrawerOpenRaf = null;
                if (itemArchive.activeId === activeEntry.id) {
                  drawer.classList?.add?.('is-open');
                }
              });
            });
          } else {
            drawer.classList?.add?.('is-open');
          }
        }
      }
    }
  } else if (itemArchive.renderedId || (drawer && !drawer.hidden)) {
    collapseItemDetailDrawer(false);
  }

  const entries = getFilteredTacticalItems();
  const scoped = itemArchive.entries.filter((entry) => matchesTacticalItem(entry, { ignoreCategory: true }));
  const categorySelect = $('#itemCategorySelect');
  const visibleCategories = itemArchive.categories.filter(category => state.gameFilter === 'all' || category.id === itemArchive.category ||
    scoped.some(entry => entry.category === category.id));
  categorySelect.innerHTML = [{ id: 'all', label: '全部道具' }, ...visibleCategories].map((category) => {
    const count = category.id === 'all' ? scoped.length : scoped.filter((entry) => entry.category === category.id).length;
    return '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.label) + '（' + count + '）</option>';
  }).join('');
  categorySelect.value = itemArchive.category;
  renderItemGames();
  $('#itemObjectSelect').innerHTML = '<option value="all">全部对象</option>' + Object.entries(itemGroupLabels)
    .map(([value, label]) => '<option value="' + value + '">' + escapeHtml(label) + '</option>').join('');
  $('#itemObjectSelect').value = itemArchive.objectGroup;
  $('#itemStatusSelect').value = itemArchive.researchStatus;
  $('#itemSortSelect').value = itemArchive.sort;
  $('#itemResultsTitle').textContent = itemArchive.category === 'all' ? '道具目录' : itemCategory(itemArchive.category).label;
  const visible = entries.slice(0, itemArchive.limit);
  $('#itemGrid').innerHTML = visible.length ? visible.map(tacticalCard).join('') :
    '<div class="empty-state">' + icon('search') + '<h3>没有找到匹配的道具</h3><p>可以搜索中英文名、作用或关键词，例如“躲猫猫”“位移”。</p><button class="button" type="button" data-reset-items>清除筛选</button></div>';
  $('#itemResultCount').textContent = entries.length + ' 项';
  $('#itemShownCount').textContent = '已展示 ' + visible.length + ' / ' + entries.length + ' 项';
  $('#loadMoreItems').hidden = visible.length >= entries.length;
  $('#resetItems').disabled = !(state.query || state.gameFilter !== 'all' || itemArchive.category !== 'all' ||
    itemArchive.objectGroup !== 'all' || itemArchive.researchStatus !== 'all' || itemArchive.sort !== 'catalogue');
}

function tacticalItemVersionDetail(entry) {
  if (entry.tacticalProfile && !entry.coreUpdateIds.length) return '';
  if (!entry.coreUpdateIds.length) return '<section class="item-pending"><h3>已收录目录，详录待补</h3><p>已收录外观配图、机制摘要与资料入口。具体数值、适用版本及生效日期仍待核对。</p><ul><li>操作、获取方式与限制：待逐版本整理</li><li>完整视频与版本对应：待逐版本核对</li><li>操作过程截图：待补</li></ul></section>';
  if (!state.coreUpdates) return '<p class="item-detail-note" role="status">正在读取历史版本详录…</p>';
  const section = (title, text) => text ? '<section class="detail-section"><h3>' + title + '</h3><p>' + escapeHtml(text) + '</p></section>' : '';
  return itemVersions(entry).map((version) => '<section class="item-version"><div class="item-version-heading"><h3>' + escapeHtml(version.versionLabel) + '</h3><span>' + escapeHtml(coreUpdateDateLabel(version)) + '</span></div>' +
    section('适用范围', [...version.affectedModes, ...version.mapNames].join(' · ')) + tacticalProfileDetail(version) +
    coreUpdateMediaDetail(version) + section('玩家行为变化 · 分析', version.playerImpact) + section('设计观察 · 分析', version.designObservation.replace(/^设计推断：/, '')) +
    section('版本与时间依据', version.launchNote) + coreUpdateEvidenceDetail(version) + '</section>').join('');
}

// Legacy modal fallback (e.g. if opened from outside #items)
function tacticalItemDetail(entry) {
  const category = itemCategory(entry.category);
  const hasClips = typeof ItemDemos !== 'undefined' && ItemDemos.clips(entry).length > 0;
  const weapon = !!entry.weaponDemo;
  return (hasClips || weapon ? '' : tacticalImage(entry, { detail: true })) +
    '<div class="detail-inner"><div class="detail-kicker">主题道具 / ' + escapeHtml(entry.game) + '</div>' +
    '<h2 id="detailTitle">' + escapeHtml(entry.name) + '</h2><p class="item-detail-english" lang="en">' + escapeHtml(entry.englishName) + '</p>' +
    '<div class="detail-meta"><span>' + escapeHtml(category.label) + '</span><span>' + escapeHtml(entry.objectType) + '</span><span class="item-status ' + (entry.researchStatus === 'documented' ? 'has-dossier' : '') + '">' + itemStatusLabels[entry.researchStatus] + '</span></div>' +
    '<p class="detail-summary">' + escapeHtml(entry.weaponOperation || entry.mechanic) + '</p>' +
    (weapon ? SplatoonWeapons.facts(entry) + SplatoonWeapons.player(entry) : hasClips ? ItemDemos.render(entry) : '') +
    ((hasClips || weapon) && entry.image ? '<details class="item-appearance"><summary>道具外观与图片出处</summary>' + tacticalImage(entry, { detail: true }) + '</details>' : '') +
    (weapon ? '<section class="detail-section"><h3>使用条件</h3><p>' + escapeHtml(entry.tacticalProfile.acquisition) + ' ' +
      escapeHtml(entry.tacticalProfile.limits) + '</p></section>' : tacticalProfileDetail(entry)) +
    '<div id="itemVersionDetails">' + tacticalItemVersionDetail(entry) + '</div>' +
    (entry.scopeNote ? '<p class="item-detail-note">' + escapeHtml(entry.scopeNote) + '</p>' : '') +
    (entry.evidenceLinks?.length ? coreUpdateEvidenceDetail(entry) :
      '<section class="detail-section"><h3>资料入口</h3><a class="item-source-link" href="' + escapeHtml(safeUrl(entry.sourceUrl)) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(new URL(entry.sourceUrl).hostname) + ' ' + icon('external-link') + '</a></section>') +
    '<div class="detail-actions">' + detailButton(entry) + '<button type="button" class="button" data-action="copy" data-id="' + escapeHtml(entry.id) + '">' + icon('book-open') + '复制 Markdown</button><a class="button" href="' + escapeHtml(safeUrl(entry.sourceUrl)) + '" target="_blank" rel="noopener noreferrer">' + icon('external-link') + '打开资料来源</a></div></div>';
}

function tacticalItemMarkdown(entry) {
  const versions = itemVersions(entry);
  const picture = entry.image;
  return ['# ' + entry.name + ' · ' + entry.englishName, '', '- 资料类型：主题道具', '- 游戏：' + entry.game,
    '- 功能分类：' + itemCategory(entry.category).label, '- 对象类型：' + entry.objectType,
    '- 资料进度：' + itemStatusLabels[entry.researchStatus], '- 目录收录：' + entry.cataloguedAt,
    '- 资料入口：' + entry.sourceUrl, '- 来源性质：' + (entry.sourceStatus === 'official_reference' ? '官方资料入口' : '社区资料，待官方复核'), '',
    ...(picture ? ['## 道具图片', '', '![' + picture.alt.replace(/[\[\]]/g, '') + '](' +
      (Number.isFinite(picture.sourceFrameSeconds) ? new URL(picture.path, document.baseURI).href : picture.assetSourceUrl) + ')', '',
      picture.caption, '', '- 图片性质：' + tacticalImageLabel(entry) + (picture.sourceType === 'community' ? '（官方缺图补充）' : ''),
      '- 图片出处：[' + picture.sourceName + '](' + picture.sourcePageUrl + ')', '- 图片归档日期：' + picture.retrievedAt, ''] : []),
    ...(typeof ItemDemos === 'undefined' ? [] : ItemDemos.markdown(entry)),
    ...(entry.weaponDemo ? SplatoonWeapons.markdown(entry) : []),
    '## 机制摘要', '', entry.mechanic, '', entry.scopeNote || '历史对象目录，不代表当前赛季可用；中文名含说明性译法。',
    ...(entry.objectGroup === 'creative' ? ['', '范围：创意模式道具，不据此推定大逃杀中的获取方式或数值。'] : []),
    ...(entry.englishName.includes(' / ') ? ['', '按道具族收录，相关变体的参数及限制需分别核对。'] : []), '',
    ...tacticalProfileMarkdown(entry),
    ...versions.flatMap((version) => ['## 历史版本：' + version.versionLabel, '',
      '- 日期：' + coreUpdateDateLabel(version), '- 适用范围：' + [...version.affectedModes, ...version.mapNames].join(' / '),
      '- 官方图片来源：' + version.imageSource, '- 图片原始地址：' + version.imageAssetSourceUrl, '',
      ...tacticalProfileMarkdown(version), '### 玩家行为变化（分析）', '', version.playerImpact, '',
      '### 设计观察（分析）', '', version.designObservation, '', '### 版本与时间依据', '', version.launchNote, '']),
    ...(!versions.length && !entry.tacticalProfile ? ['## 待补资料', '', '操作、获取方式、限制、逐版本参数、生效日期、YouTube 演示与操作过程截图仍待整理。', ''] : [])].join('\n');
}

async function exportTacticalList() {
  try { await ensureCoreUpdates(); }
  catch { showToast('版本详录暂时无法读取，请重试导出'); return; }
  const entries = getFilteredTacticalItems();
  if (!entries.length) { showToast('当前筛选没有可导出的道具'); return; }
  const header = ['# 主题与战术道具清单', '', entries.length + ' 项；历史目录，包含道具族，不代表当前赛季可用物资。', ''].join('\n');
  const md = header + '\n' + entries.map(tacticalItemMarkdown).join('\n\n---\n\n');
  downloadFile('tactical-items.md', md);
  showToast('已导出 ' + entries.length + ' 项道具资料');
}

function bindTacticalItemEvents() {
  const section = $('#itemsSection');
  if (!section) return;

  section.addEventListener('error', handleTacticalImageError, true);
  $('#detailDialog')?.addEventListener('click', SplatoonWeapons.activate);

  section.addEventListener('click', (event) => {
    const backLink = event.target.closest('[data-item-back]');
    if (backLink) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      closeItemEntry();
      return;
    }

    const entryLink = event.target.closest('[data-item-entry]');
    if (entryLink) {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openItemEntry(entryLink.dataset.itemEntry);
      return;
    }

    const clipTab = event.target.closest('[data-item-clip-tab]');
    if (clipTab) {
      const entry = resolveTacticalItem(itemArchive.activeId);
      if (entry) selectItemClip(entry, Number(clipTab.dataset.itemClipTab));
      return;
    }

    const ytBtn = event.target.closest('[data-item-yt-play]');
    if (ytBtn) {
      const entry = resolveTacticalItem(ytBtn.dataset.itemYtPlay);
      const d = entry?.weaponDemo;
      const viewport = ytBtn.closest('.item-stage-viewport');
      if (!d || !viewport) return;
      const frame = document.createElement('iframe');
      frame.title = entry.name + ' · ' + d.channel + ' 实机演示';
      frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(d.video) + '?start=' + Math.floor(d.start || 0) + '&autoplay=1&playsinline=1&rel=0';
      frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      viewport.replaceChildren(frame);
      return;
    }

    const resetBtn = event.target.closest('[data-reset-items]');
    if (resetBtn) {
      resetItemFilters(); state.query = ''; state.gameFilter = 'all'; $('#searchInput').value = '';
      syncFilterRoute(); renderTacticalItems();
      $('#itemCategorySelect')?.focus({ preventScroll: true });
    }
  });

  document.addEventListener?.('keydown', event => {
    if (event.key !== 'Escape' || !itemArchive.activeId || section.hidden) return;
    if (document.querySelector?.('dialog[open]')) return;
    event.preventDefault();
    closeItemEntry();
  });

  section.addEventListener('keydown', event => {
    const tab = event.target.closest('[data-item-clip-tab]');
    if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const entry = resolveTacticalItem(itemArchive.activeId);
    const clips = entry && typeof ItemDemos !== 'undefined' ? ItemDemos.clips(entry) : [];
    if (!clips.length) return;
    event.preventDefault();
    const len = clips.length;
    const cur = Number(tab.dataset.itemClipTab);
    const next = event.key === 'Home' ? 0
      : event.key === 'End' ? len - 1
      : (cur + (event.key === 'ArrowLeft' ? -1 : 1) + len) % len;
    selectItemClip(entry, next);
    section.querySelector('[data-item-clip-tab="' + next + '"]')?.focus();
  });

  $('#itemCategorySelect').addEventListener('change', event => {
    itemArchive.category = event.target.value;
    itemArchive.objectGroup = itemArchive.researchStatus = 'all';
    itemArchive.limit = 24; syncFilterRoute(); renderTacticalItems();
  });
  $('#itemGameField').addEventListener('click', event => {
    const button = event.target.closest('button[data-item-game],button[data-item-edition],button[data-item-group]');
    if (!button) return;
    const family = button.dataset.itemGame;
    if (family) {
      state.gameFilter = family;
      itemArchive.edition = 'all';
      if (family !== 'all') {
        const entries = itemArchive.entries.filter(entry => itemGameFamily(entry.game) === family);
        if (!entries.some(entry => entry.objectGroup === itemArchive.objectGroup)) itemArchive.objectGroup = 'all';
        if (!entries.some(entry => entry.category === itemArchive.category)) itemArchive.category = 'all';
      }
    } else if (button.dataset.itemGroup) {
      itemArchive.objectGroup = button.dataset.itemGroup;
      itemArchive.category = 'all';
    } else {
      itemArchive.edition = button.dataset.itemEdition;
    }
    itemArchive.limit = 24;
    syncFilterRoute(); renderTacticalItems();
    $(family ? '#itemGameButtons' : button.dataset.itemGroup ? '#itemWeaponButtons' : '#itemEditionButtons')
      ?.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
  });
  [['#itemObjectSelect', 'objectGroup'], ['#itemStatusSelect', 'researchStatus'], ['#itemSortSelect', 'sort']].forEach(([selector, key]) => {
    $(selector).addEventListener('change', (event) => {
      itemArchive[key] = event.target.value;
      itemArchive.limit = 24; syncFilterRoute(); renderTacticalItems();
    });
  });
  $('#loadMoreItems').addEventListener('click', () => {
    const previous = itemArchive.limit;
    itemArchive.limit += 60; renderTacticalItems();
    $('#itemGrid').querySelectorAll('[data-item-entry]')[previous]?.focus({ preventScroll: true });
  });
  $('#downloadItemsList').addEventListener('click', exportTacticalList);
  $('#exportItemsMarkdown').addEventListener('click', exportTacticalList);
}
