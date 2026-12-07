/* Weapon cosmetics catalogue with minimalist roster cards & inline top showcase drawer (#skins). */
function isWeaponSkin(entry) { return entry?.contentKind === 'weapon_skin'; }
const WeaponSkins = (() => {
  'use strict';
  const games = [
    { id: 'valorant', name: '无畏契约', aliases: '瓦洛兰特 valorant', file: 'valorant.json' },
    { id: 'delta-force', name: '三角洲行动', aliases: 'delta force 三角洲', file: 'delta-force.json' },
    { id: 'call-of-duty', name: '使命召唤', aliases: 'call of duty cod 战区 mwii', file: 'call-of-duty.json' },
    { id: 'cod-mobile', name: '使命召唤手游', aliases: 'call of duty mobile codm cod mobile 使命召唤手游', file: 'cod-mobile.json' },
    { id: 'cf-mobile', name: '穿越火线手游', aliases: 'cfm cf mobile 穿越火线 枪战王者', file: 'cf-mobile.json' },
    { id: 'cfhd', name: 'CFHD', aliases: 'cfhd 穿越火线 高清竞技大区', file: 'cfhd.json' },
    { id: 'cs2', name: 'CS2', aliases: '反恐精英 counter strike csgo', file: 'cs2.json' },
    { id: 'apex', name: 'Apex Legends', aliases: 'apex 英雄 传家宝', file: 'apex.json' }
  ];
  const SPEED_STEPS = [1, 1.5, 2, 0.5];
  const archive = {
    entries: [], snapshots: new Map(), manifest: null, manifestPromise: null, promise: null,
    status: 'idle', failures: [],
    game: 'all', type: 'all', weapon: 'all', rarity: 'all', media: 'all', sort: 'featured', limit: 36,
    activeId: '', pendingEntryId: '', renderedId: '', activeMediaIndex: 0, activeChromaIndex: 0, focusTarget: null
  };
  const mediaKinds = {
    preview: '动作预览', showcase: '全动作演示', inspect: '检视动作',
    equip: '切出动作', reload: '换弹动作', fire: '开火效果', ads: '瞄准动作', finisher: '击杀特效'
  };
  const actionLabels = {
    equip: '切出', attack: '普通攻击', fire: '开火', reload: '换弹',
    ads: '瞄准', inspect: '检视', finisher: '击杀特效', unequip: '收刀'
  };
  let detailState = null;
  let preferredSpeed = 1;
  let preferredMuted = true;
  let drawerCloseTimer = null;
  let drawerOpenRaf = null;

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  function scrollToDetailTop() {
    if (typeof window === 'undefined') return;
    const behavior = prefersReducedMotion() ? 'instant' : 'smooth';
    const target = document.getElementById?.('skinDetailDrawer') || document.getElementById?.('skinsSection');
    if (target && typeof target.getBoundingClientRect === 'function') {
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 76);
      window.scrollTo({ top, behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  }
  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  function gameInfo(id) { return games.find(game => game.id === id) || games[0]; }
  function link(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      const url = new URL(value, document.baseURI);
      return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  function esc(value) { return escapeHtml(String(value ?? '')); }
  function cleanText(value) { return String(value || '').replace(/<[^>]*>/g, '').replace(/\\n/g, ' ').trim(); }
  function imageUrl(entry) { return link(entry.image?.url || entry.image?.path || entry.image?.assetSourceUrl); }
  function imageCredit(entry) {
    return entry.image?.sourceType === 'official' ? (['video_poster', 'poster'].includes(entry.image?.kind) ? '官方展示封面' :
      entry.image?.kind === 'bundle' ? '官方套装配图' : entry.image?.kind === 'collection' ? '官方系列配图' : '官方素材') :
      entry.image?.sourceType === 'game_asset' ? '游戏资源图 · 社区渠道提供' : '社区配图';
  }
  function detailImageCredit(image) {
    return imageCredit({ image }) + (image?.caption ? ' · ' + image.caption : '');
  }
  function containsInspect(media) {
    return media.kind === 'inspect' || (media.contains || media.containsActions || []).includes('inspect');
  }
  function isVideo(media) { return ['mp4', 'youtube', 'bilibili'].includes(media.provider); }
  function providerId(media) {
    try {
      const url = new URL(media.url);
      if (media.provider === 'youtube' && /(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) {
        const id = media.videoId || (url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v'));
        return /^[\w-]{11}$/.test(id || '') ? id : '';
      }
      if (media.provider === 'bilibili' && /(^|\.)bilibili\.com$/.test(url.hostname)) {
        const id = media.videoId || url.pathname.match(/BV[0-9A-Za-z]{10}/)?.[0];
        return /^BV[0-9A-Za-z]{10}$/.test(id || '') ? id : '';
      }
    } catch { /* Invalid media remains excluded. */ }
    return '';
  }
  function bilibiliPlayerUrl(media, id, autoplay) {
    const page = Number.isSafeInteger(media.bilibiliPage) && media.bilibiliPage > 0 ? media.bilibiliPage : 1;
    const t = Number.isFinite(media.startSeconds) && media.startSeconds > 0 ? '&t=' + Math.floor(media.startSeconds) : '';
    return 'https://player.bilibili.com/player.html?isOutside=true&bvid=' + id + '&p=' + page + t +
      '&autoplay=' + autoplay + '&danmaku=0&muted=1';
  }
  function mediaList(entry) {
    const seen = new Set();
    const list = (entry.media || []).filter(media => {
      const url = link(media.url);
      if (!url || seen.has(url)) return false;
      if (media.provider === 'mp4') {
        if (!/\.mp4(?:[?#]|$)/i.test(url)) return false;
      } else if (media.provider === 'gif') {
        if (!/\.gif(?:[?#]|$)/i.test(url)) return false;
      } else if (!providerId(media)) return false;
      seen.add(url);
      return true;
    });
    // Prefer official MP4 and Bilibili ahead of YouTube when keeping original order within same tier
    const providerRank = m => m.provider === 'mp4' ? 0 : m.provider === 'bilibili' ? 1 : m.provider === 'gif' ? 2 : 3;
    return list.map((m, i) => ({ m, i }))
      .sort((a, b) => {
        const ra = a.m.sourceType === 'official' ? providerRank(a.m) : providerRank(a.m) + 4;
        const rb = b.m.sourceType === 'official' ? providerRank(b.m) : providerRank(b.m) + 4;
        return ra - rb || a.i - b.i;
      })
      .map(x => x.m);
  }
  function normalise(raw, game) {
    const info = gameInfo(game);
    const entry = {
      ...raw, skinGame: game, game: info.name, kind: 'skins', contentKind: 'weapon_skin',
      modeName: raw.name, imageUrl: imageUrl(raw), imageSource: imageCredit(raw),
      type: [raw.weaponType === 'melee' ? '近战武器' : '枪械', raw.category, raw.rarity?.name].filter(Boolean),
      sourceModeIds: [], tags: raw.tags || [], oneLineRule: cleanText(raw.description) || '查看外观、变体及对应动作资料。',
      mechanicChange: '', tempoImpact: '', designObservation: '',
      launchDate: raw.releaseDateStatus === 'confirmed' ? raw.releaseDate : null,
      date: raw.firstSeenAt || '', createdAt: raw.firstSeenAt || ''
    };
    entry._search = [
      raw.name, raw.englishName, info.name, info.aliases, raw.weaponName,
      raw.weaponEnglishName, raw.category, raw.rarity?.name, raw.family, raw.gameTitle, raw.region,
      ...(raw.tags || []), ...(raw.searchAliases || []), ...(raw.chromas || []).map(chroma => chroma.name),
      raw.weaponType === 'melee' ? '刀 刀皮 近战 melee knife' : '枪 枪皮 gun'
    ].join(' ').toLocaleLowerCase();
    return entry;
  }
  function matchesQuery(entry, query = state.query) {
    return String(query || '').toLocaleLowerCase().trim().split(/\s+/).every(word => entry._search.includes(word));
  }
  function filterEntries(entries = archive.entries, filters = archive, query = state.query) {
    const mediaFilter = filters.media || 'all';
    return entries.filter(entry => {
      if (!matchesQuery(entry, query)) return false;
      if (filters.game !== 'all' && entry.skinGame !== filters.game) return false;
      if (filters.type !== 'all' && entry.weaponType !== filters.type) return false;
      if (filters.weapon !== 'all' && entry.weaponId !== filters.weapon) return false;
      if (filters.rarity !== 'all' && entry.rarity?.name !== filters.rarity && entry.rarity?.id !== filters.rarity) return false;
      if (mediaFilter === 'media' && !mediaList(entry).length) return false;
      if (mediaFilter === 'inspect' && !mediaList(entry).some(containsInspect)) return false;
      return true;
    });
  }
  function filtered() {
    const entries = filterEntries();
    if (archive.sort === 'name') return entries.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    if (archive.sort === 'weapon') return entries.sort((a, b) => a.weaponName.localeCompare(b.weaponName, 'zh-CN') || a.name.localeCompare(b.name, 'zh-CN'));
    if (archive.sort === 'collected') return entries.sort((a, b) => Number(state.collected.has(b.id)) - Number(state.collected.has(a.id)) || a.name.localeCompare(b.name, 'zh-CN'));
    const score = entry => {
      const m = mediaList(entry);
      return (m.some(containsInspect) ? 40 : 0) + (m.length ? 20 : 0) + (entry.featured ? 10 : 0) + (entry.skinGame === 'valorant' ? 2 : 0);
    };
    return entries.sort((a, b) => score(b) - score(a) || games.findIndex(game => game.id === a.skinGame) -
      games.findIndex(game => game.id === b.skinGame) || a.name.localeCompare(b.name, 'zh-CN'));
  }
  function findEntry(id) {
    return id ? archive.entries.find(entry => entry.id === id) : null;
  }
  function hash(id = archive.activeId) {
    const params = new URLSearchParams();
    for (const key of ['game', 'type', 'weapon', 'rarity', 'media']) if (archive[key] !== 'all') params.set(key, archive[key]);
    if (archive.sort !== 'featured') params.set('sort', archive.sort);
    if (state.query) params.set('q', state.query);
    if (id) params.set('entry', id);
    return '#skins' + (params.size ? '?' + params.toString() : '');
  }
  function clearEntry() {
    if (!archive.activeId && !archive.pendingEntryId) return;
    closeViewer();
    archive.activeId = '';
    archive.pendingEntryId = '';
    archive.activeMediaIndex = 0;
    archive.activeChromaIndex = 0;
    if (typeof setEntryTitle === 'function') setEntryTitle('');
  }
  function reset() {
    clearEntry();
    Object.assign(archive, { game: 'all', type: 'all', weapon: 'all', rarity: 'all', media: 'all', sort: 'featured', limit: 36 });
  }
  function readRoute(params) {
    archive.game = games.some(game => game.id === params.get('game')) ? params.get('game') : 'all';
    archive.type = ['gun', 'melee'].includes(params.get('type')) ? params.get('type') : 'all';
    archive.weapon = params.get('weapon') || 'all';
    archive.rarity = params.get('rarity') || 'all';
    archive.media = ['media', 'inspect'].includes(params.get('media')) ? params.get('media') : 'all';
    archive.sort = ['name', 'weapon', 'collected'].includes(params.get('sort')) ? params.get('sort') : 'featured';
    archive.limit = 36;

    const requested = params.get('entry') || '';
    if (!requested) {
      if (archive.activeId) archive.focusTarget = 'card:' + archive.activeId;
      archive.activeId = '';
      archive.pendingEntryId = '';
      archive.activeMediaIndex = 0;
      archive.activeChromaIndex = 0;
      if (typeof setEntryTitle === 'function') setEntryTitle('');
      return;
    }
    const resolved = findEntry(requested);
    if (resolved) {
      if (resolved.id !== archive.activeId) {
        archive.focusTarget = 'detail';
        archive.activeId = resolved.id;
        archive.activeMediaIndex = Math.max(0, mediaList(resolved).findIndex(containsInspect));
        archive.activeChromaIndex = 0;
      }
      archive.pendingEntryId = '';
      if (typeof setEntryTitle === 'function') setEntryTitle(resolved.name + ' · ' + resolved.game);
    } else if (archive.status === 'idle' || archive.status === 'loading') {
      archive.pendingEntryId = requested;
    } else {
      archive.activeId = '';
      archive.pendingEntryId = '';
      if (typeof setEntryTitle === 'function') setEntryTitle('');
    }
  }
  function focusRoute() {
    if (!archive.focusTarget) return;
    const target = archive.focusTarget;
    archive.focusTarget = null;
    if (target === 'detail') {
      scrollToDetailTop();
      document.getElementById?.('skinDetailHeading')?.focus?.({ preventScroll: true });
    } else if (target.startsWith('card:')) {
      const id = target.slice(5);
      const cardEl = typeof CSS !== 'undefined' ? document.querySelector?.('[data-skin-entry="' + CSS.escape(id) + '"]') : null;
      cardEl?.focus?.({ preventScroll: true });
    }
  }
  function syncEntries() {
    archive.entries = games.flatMap(game => (archive.snapshots.get(game.id)?.skins || [])
      .filter(raw => raw.publicationStatus === 'ready' && raw.id && raw.name && imageUrl(raw))
      .map(raw => normalise(raw, game.id)));
    state.entries = [...state.entries.filter(entry => !isWeaponSkin(entry)), ...archive.entries];
  }
  async function ensure(retry = false) {
    if (archive.promise && !retry) return archive.promise;
    archive.manifestPromise ||= loadManifest();
    archive.status = 'loading';
    archive.promise = (async () => {
      if (archive.manifestPromise) await archive.manifestPromise;
      const results = await Promise.allSettled(games.map(async game => {
        const base = 'data/weapon-skins/' + game.file;
        const configured = archive.manifest?.games.find(item => item.id === game.id)?.url;
        const url = [base, base + '.gz'].includes(configured) ? configured : base;
        const response = await fetch(url, { cache: 'no-cache' });
        if (!response.ok) throw new Error(game.name);
        let data;
        if (url.endsWith('.gz')) {
          const bytes = new Uint8Array(await response.arrayBuffer());
          data = bytes[0] === 0x1f && bytes[1] === 0x8b
            ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
            : JSON.parse(new TextDecoder().decode(bytes));
        } else data = await response.json();
        if (data.schemaVersion !== 1 || data.game !== game.id || !Array.isArray(data.skins)) throw new Error(game.name);
        archive.snapshots.set(game.id, data);
      }));
      archive.failures = results.flatMap((result, index) => result.status === 'rejected' ? [games[index].name] : []);
      syncEntries();
      archive.status = archive.failures.length ? 'partial' : 'ready';
      if (state.ready) {
        const id = archive.pendingEntryId || new URLSearchParams((location.hash || '').split('?')[1]).get('entry');
        archive.pendingEntryId = '';
        if (id && state.view === 'skins') {
          const resolved = findEntry(id);
          if (resolved) {
            archive.activeId = resolved.id;
            archive.activeMediaIndex = Math.max(0, mediaList(resolved).findIndex(containsInspect));
            archive.activeChromaIndex = 0;
            archive.focusTarget = 'detail';
            if (typeof setEntryTitle === 'function') setEntryTitle(resolved.name + ' · ' + resolved.game);
          }
        }
        renderWorkspace();
        if (state.view === 'skins' && archive.activeId) focusRoute();
        if (id && state.view === 'collection' && findEntry(id)) showDetail(id);
      }
    })().catch(() => { archive.status = 'partial'; archive.promise = null; if (state.ready) renderWorkspace(); });
    return archive.promise;
  }
  async function loadManifest() {
    try {
      const response = await fetch('data/weapon-skins/manifest.json', { cache: 'no-cache' });
      if (!response.ok) return;
      const data = await response.json();
      if (data.schemaVersion === 1 && Array.isArray(data.games)) archive.manifest = data;
      if (state.ready) updateCounts();
    } catch { /* The catalogue itself can still load independently. */ }
  }
  function count() { return archive.entries.length || Number(archive.manifest?.total || 0); }

  function selectOptions(id, options, selected) {
    const select = document.getElementById?.(id);
    if (!select) return;
    select.innerHTML = options.map(([value, label]) => '<option value="' + esc(value) + '">' + esc(label) + '</option>').join('');
    select.value = selected;
  }
  function renderFilterButtons() {
    const gameHost = document.getElementById?.('skinGameButtons');
    if (gameHost) {
      const gameOpts = [['all', '全部游戏'], ...games.map(g => [g.id, g.name])];
      gameHost.innerHTML = gameOpts.map(([val, label]) =>
        '<button type="button" data-skin-game="' + esc(val) + '" aria-pressed="' + (val === archive.game) + '">' + esc(label) + '</button>'
      ).join('');
    }
    const typeHost = document.getElementById?.('skinTypeButtons');
    if (typeHost) {
      const scoped = archive.entries.filter(e => archive.game === 'all' || e.skinGame === archive.game);
      const meleeCount = scoped.filter(e => e.weaponType === 'melee').length;
      const gunCount = scoped.filter(e => e.weaponType === 'gun').length;
      const suffix = (n) => archive.entries.length ? ' · ' + n.toLocaleString('zh-CN') : '';
      const typeOpts = [
        ['all', '全部武器' + suffix(scoped.length)],
        ['melee', '近战武器' + suffix(meleeCount)],
        ['gun', '枪械皮肤' + suffix(gunCount)]
      ];
      typeHost.innerHTML = typeOpts.map(([val, label]) =>
        '<button type="button" data-skin-type="' + esc(val) + '" aria-pressed="' + (val === archive.type) + '">' + esc(label) + '</button>'
      ).join('');
    }
  }

  /* ==================== MINIMALIST ROSTER CARD ==================== */
  function card(entry) {
    const videos = mediaList(entry);
    const inspection = videos.some(containsInspect);
    const isActive = entry.id === archive.activeId;
    const color = /^#[0-9a-f]{6}$/i.test(entry.rarity?.color || '') ? entry.rarity.color : '';
    const badge = entry.weaponType === 'melee'
      ? (entry.weaponName && entry.weaponName !== '近战武器' ? entry.weaponName : '近战')
      : (entry.weaponName || entry.category || '枪械');
    const subParts = [entry.game, entry.rarity?.name, (entry.chromas || []).length > 1 ? entry.chromas.length + '款炫彩' : ''].filter(Boolean);
    const fallbackLabel = esc((entry.name || entry.englishName || '?').slice(0, 2));
    return '<article class="skin-card" data-id="' + esc(entry.id) + '"' + (color ? ' style="--skin-rarity:' + color + '"' : '') + '>' +
      '<a class="skin-card-link' + (isActive ? ' is-active' : '') + '" data-skin-entry="' + esc(entry.id) +
      '" href="' + esc(hash(entry.id)) + '"' + (isActive ? ' aria-current="true"' : '') +
      ' aria-label="查看 ' + esc(entry.name) + ' 外观与演示">' +
        '<div class="skin-thumb-frame">' +
          '<img data-skin-thumb src="' + esc(imageUrl(entry)) + '" alt="' + esc(entry.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
          '<span class="skin-thumb-fallback" hidden>' + fallbackLabel + '</span>' +
          (videos.length
            ? '<span class="skin-demo-badge' + (inspection ? ' is-inspect' : '') + '" title="' + (inspection ? '含检视演示' : '含动作演示') + '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>'
            : '') +
        '</div>' +
        '<div class="skin-card-body">' +
          '<div class="skin-card-heading">' +
            '<h3 class="skin-card-name">' + esc(entry.name) + '</h3>' +
            (badge ? '<span class="skin-cat-badge' + (entry.weaponType === 'melee' ? ' is-melee' : '') + '">' + esc(badge) + '</span>' : '') +
          '</div>' +
          '<span class="skin-card-sub">' + esc(subParts.join(' · ')) + '</span>' +
        '</div>' +
      '</a></article>';
  }

  /* ==================== INLINE TOP SHOWCASE DRAWER & CUSTOM PLAYER ==================== */
  function shortMediaLabel(entry, media, index, allMedia) {
    const raw = cleanText(media.title || '');
    const stripped = raw
      .replace(entry.name || '', '')
      .replace(entry.englishName || '', '')
      .replace(/[·•]\s*(等级预览|动作预览|炫彩预览|外观展示|预览)\s*$/g, '')
      .trim();
    const isMelee = entry.weaponType === 'melee';
    const acts = media.contains || media.containsActions || [];
    let label = '';
    const chromaMatch = raw.match(/炫彩\s*(\d+)\s*([^()（）·•\s][^()（）·•]{0,12})/);
    const levelMatch = stripped.match(/等级\s*(\d+)/);
    if (chromaMatch) {
      label = '炫彩' + chromaMatch[1] + ' · ' + chromaMatch[2].trim();
    } else if (levelMatch) {
      const lv = levelMatch[1];
      if (/终结|击杀特效|finisher/i.test(raw)) label = '等级 ' + lv + ' · 击杀特效';
      else if (/检视|inspect/i.test(raw)) label = '等级 ' + lv + ' · 检视';
      else if (/光效|特效|动画|动画升级/i.test(raw)) label = '等级 ' + lv + ' · 特效';
      else label = '等级 ' + lv;
    } else if (/等级预览/.test(raw) && !levelMatch) {
      label = '等级 1';
    } else if (media.kind === 'finisher') {
      label = '击杀特效';
    } else if (media.kind === 'equip') {
      label = '切出动作';
    } else if (media.kind === 'reload') {
      label = '换弹动作';
    } else if (media.kind === 'fire') {
      label = isMelee ? '普通攻击' : '开火效果';
    } else if (media.kind === 'ads') {
      label = '瞄准动作';
    } else if (media.kind === 'inspect') {
      label = acts.length >= 3 ? '全动作与检视' : '检视动作';
    } else if (media.kind === 'showcase') {
      if (containsInspect(media)) label = acts.length >= 2 ? '全动作演示' : '检视动作';
      else if (acts.includes('attack')) label = '攻击与实机';
      else label = '动作演示';
    } else if (media.provider === 'gif') {
      label = containsInspect(media) ? '检视动图' : '动作动图';
    } else if (stripped && stripped.length <= 12) {
      label = stripped;
    } else {
      label = mediaKinds[media.kind] || ('动作 ' + (index + 1));
    }
    if (allMedia && allMedia.length > 1) {
      let dupIdx = 0;
      for (let i = 0; i < index; i++) {
        if (shortMediaLabel(entry, allMedia[i], i, null) === label) dupIdx++;
      }
      if (dupIdx > 0) label += ' ' + (dupIdx + 1);
    }
    return label;
  }
  function actionTagsHtml(entry, media) {
    const acts = [...new Set([
      ...(media.contains || media.containsActions || []),
      ...(media.kind === 'inspect' ? ['inspect'] : []),
      ...(media.kind === 'finisher' ? ['finisher'] : []),
      ...(media.kind === 'equip' ? ['equip'] : []),
      ...(media.kind === 'reload' ? ['reload'] : []),
      ...(media.kind === 'fire' ? [entry.weaponType === 'melee' ? 'attack' : 'fire'] : [])
    ])].filter(a => Object.hasOwn(actionLabels, a));
    if (!acts.length) return '';
    return '<div class="skin-action-tags" aria-label="包含动作">' +
      acts.map(a => '<span class="skin-action-tag' + (a === 'inspect' || a === 'finisher' ? ' is-accent' : '') + '">' + esc(actionLabels[a]) + '</span>').join('') +
      '</div>';
  }
  function shortChromaLabel(entry, chroma, index) {
    const raw = cleanText(chroma.name || '');
    if (chroma.id === null || !raw || raw === entry.name) return '默认';
    const paren = raw.match(/[（(]\s*(?:炫彩\s*\d+\s*)?([^)）]+)[)）]/);
    if (paren) return paren[1].trim();
    const cleaned = raw
      .replace(entry.name || '', '')
      .replace(/等级\s*\d+/g, '')
      .replace(/^[\s·•\-—:：]+|[\s·•\-—:：]+$/g, '')
      .trim();
    if (!cleaned) return index === 0 ? '默认' : '变体 ' + (index + 1);
    return cleaned.length > 14 ? cleaned.slice(0, 13) + '…' : cleaned;
  }
  function mediaLabel(media) {
    return (mediaKinds[media.kind] || '外观展示') + (containsInspect(media) && media.kind !== 'inspect' ? ' · 含检视' : '') +
      (media.provider === 'gif' ? ' · GIF 动图' : '');
  }
  function detailChromas(entry) {
    const variants = (entry.chromas || []).filter(chroma => link(chroma.imageUrl || chroma.fullRender));
    if (entry.skinGame === 'cfhd' && variants.length) {
      return [{ id: null, name: '默认外观', imageUrl: imageUrl(entry) }, ...variants];
    }
    return variants;
  }
  function buildCustomPlayerMarkup(src, poster, label) {
    const speedLabel = preferredSpeed === 1 ? '倍速' : preferredSpeed + 'x';
    return '<div class="skin-custom-player">' +
      '<video id="skinVideo" src="' + esc(src) + '"' + (poster ? ' poster="' + esc(poster) + '"' : '') +
      ' autoplay loop playsinline preload="metadata"' + (preferredMuted ? ' muted' : '') +
      ' aria-label="' + esc(label || '武器动作演示') + '"></video>' +
      '<div class="skin-player-hud">' +
        '<div class="skin-player-progress" role="slider" aria-label="播放进度" tabindex="0">' +
          '<div class="skin-player-progress-fill"></div>' +
        '</div>' +
        '<div class="skin-player-controls-row">' +
          '<div class="skin-player-left">' +
            '<button type="button" class="skin-hud-btn" data-skin-hud="play" aria-label="播放或暂停">' +
              '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>' +
            '</button>' +
            '<button type="button" class="skin-hud-btn" data-skin-hud="mute" aria-label="静音切换">' +
              (preferredMuted
                ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="m22 9-6 6m0-6 6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'
                : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>') +
            '</button>' +
            '<span class="skin-hud-time" data-skin-hud-time>00:00 / 00:00</span>' +
          '</div>' +
          '<div class="skin-player-right">' +
            '<button type="button" class="skin-hud-pill" data-skin-hud="back" title="后退 1 秒" aria-label="后退 1 秒">-1s</button>' +
            '<button type="button" class="skin-hud-pill" data-skin-hud="speed" aria-label="切换播放倍速">' + esc(speedLabel) + '</button>' +
            '<button type="button" class="skin-hud-btn" data-skin-hud="wide" title="宽屏视图" aria-label="宽屏视图">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="1.5"/></svg>' +
            '</button>' +
            '<button type="button" class="skin-hud-btn" data-skin-hud="fullscreen" title="全屏" aria-label="全屏">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }
  function wireCustomPlayer(container) {
    const player = container?.querySelector?.('.skin-custom-player');
    const video = player?.querySelector?.('video');
    if (!player || !video) return;

    video.muted = preferredMuted;
    video.playbackRate = preferredSpeed;

    const fill = player.querySelector('.skin-player-progress-fill');
    const progress = player.querySelector('.skin-player-progress');
    const timeEl = player.querySelector('[data-skin-hud-time]');
    const playBtn = player.querySelector('[data-skin-hud="play"]');
    const muteBtn = player.querySelector('[data-skin-hud="mute"]');
    const speedBtn = player.querySelector('[data-skin-hud="speed"]');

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
      if (timeEl) timeEl.textContent = formatSeconds(cur) + ' / ' + formatSeconds(dur);
    };

    video.addEventListener('loadedmetadata', () => {
      video.playbackRate = preferredSpeed;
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
      const btn = e.target.closest('[data-skin-hud]');
      if (!btn) return;
      const action = btn.dataset.skinHud;
      if (action === 'play') {
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (action === 'mute') {
        video.muted = !video.muted;
        preferredMuted = video.muted;
        syncMuteIcon();
      } else if (action === 'back') {
        video.currentTime = Math.max(0, video.currentTime - 1);
      } else if (action === 'speed') {
        const nextIdx = (SPEED_STEPS.indexOf(preferredSpeed) + 1) % SPEED_STEPS.length;
        preferredSpeed = SPEED_STEPS[nextIdx];
        video.playbackRate = preferredSpeed;
        if (speedBtn) speedBtn.textContent = preferredSpeed === 1 ? '倍速' : preferredSpeed + 'x';
      } else if (action === 'wide') {
        player.closest('.skin-showcase-stage')?.classList.toggle('is-wide-stage');
      } else if (action === 'fullscreen') {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else (player.requestFullscreen || video.requestFullscreen)?.call(player)?.catch?.(() => {});
      }
    });
    video.play().catch(() => { syncPlayIcon(); });
  }

  function renderStageMedia(entry, mediaIdx = 0, chromaIdx = 0, activated = false) {
    const media = mediaList(entry);
    const chromas = detailChromas(entry);
    const currentImage = link(chromas[chromaIdx]?.imageUrl || chromas[chromaIdx]?.fullRender) || imageUrl(entry);
    const currentImageAlt = (chromas[chromaIdx] && chromas[chromaIdx].id !== null ? chromas[chromaIdx].name : entry.name) || entry.name;

    if (media.length) {
      const safeIdx = Math.max(0, Math.min(mediaIdx, media.length - 1));
      const item = media[safeIdx];
      let viewport = '';
      if (item.provider === 'mp4') {
        viewport = buildCustomPlayerMarkup(link(item.url), currentImage, item.title || entry.name + ' 动作演示');
      } else if (item.provider === 'gif') {
        viewport = '<div class="skin-stage-image-box">' +
          '<img id="skinAnimation" src="' + esc(link(item.url)) + '" alt="' + esc(item.title || entry.name + ' 检视动图') + '" referrerpolicy="no-referrer">' +
          '<span class="skin-stage-badge">GIF 动图</span>' +
          '</div>';
      } else if (!activated) {
        const poster = link(item.thumbnailUrl) || currentImage;
        viewport = '<button type="button" class="skin-embed-poster" data-skin-stage-activate aria-label="静音播放：' + esc(item.title || entry.name) + '">' +
          '<img src="' + esc(poster) + '" alt="" loading="eager" decoding="async" referrerpolicy="no-referrer">' +
          '<span class="skin-embed-play-pill"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>播放动作演示（默认静音）</span></button>';
      } else {
        const id = providerId(item);
        const embedUrl = item.provider === 'bilibili'
          ? bilibiliPlayerUrl(item, id, 1)
          : 'https://www.youtube.com/embed/' + id + '?autoplay=1&mute=1&playsinline=1&rel=0';
        viewport = '<iframe src="' + esc(embedUrl) + '" title="' + esc(item.title || entry.name + ' 外观展示') +
          '" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      }
      const originLabel = item.sourceType === 'official' ? '官方素材' : item.provider === 'gif' ? '社区动图' : '社区实录';
      const platformLabel = item.provider === 'bilibili' ? 'B站' : item.provider === 'youtube' ? 'YouTube' : '';
      return {
        hasMedia: true,
        viewport,
        caption: '<div class="skin-stage-caption">' +
          '<div class="skin-stage-caption-main">' +
            '<span class="skin-stage-caption-text">' + esc(item.title || mediaLabel(item)) + '</span>' +
            actionTagsHtml(entry, item) +
          '</div>' +
          '<span class="skin-stage-caption-meta">' +
            esc([originLabel, item.sourceName, platformLabel].filter(Boolean).join(' · ')) +
            ' · <a href="' + esc(link(item.url)) + '" target="_blank" rel="noopener noreferrer">原片 ↗</a>' +
            (link(item.sourcePageUrl) && item.sourcePageUrl !== item.url
              ? ' · <a href="' + esc(link(item.sourcePageUrl)) + '" target="_blank" rel="noopener noreferrer">出处 ↗</a>'
              : '') +
          '</span></div>'
      };
    }

    const original = link(entry.image?.assetSourceUrl) || currentImage;
    const pictureSource = link(entry.image?.sourcePageUrl);
    return {
      hasMedia: false,
      viewport: '<div class="skin-stage-image-box">' +
        '<a class="skin-stage-image-link" id="skinStageOriginalLink" href="' + esc(currentImage) + '" target="_blank" rel="noopener noreferrer" aria-label="打开 ' + esc(currentImageAlt) + ' 原图">' +
          '<img id="skinStageImage" src="' + esc(currentImage) + '" alt="' + esc(currentImageAlt) + '" loading="eager" decoding="async" referrerpolicy="no-referrer">' +
        '</a>' +
        '<span class="skin-stage-badge">' + esc(imageCredit(entry)) + '</span>' +
      '</div>',
      caption: '<div class="skin-stage-caption">' +
        '<span class="skin-stage-caption-text">高清外观图（动作视频待补）</span>' +
        '<span class="skin-stage-caption-meta">' +
          esc(detailImageCredit(entry.image)) +
          (pictureSource ? ' · <a href="' + esc(pictureSource) + '" target="_blank" rel="noopener noreferrer">图片出处 ↗</a>' : '') +
          ' · <a href="' + esc(original) + '" target="_blank" rel="noopener noreferrer">打开原图 ↗</a>' +
        '</span></div>'
    };
  }

  function renderShowcase(entry, mediaIdx = 0, chromaIdx = 0) {
    const entries = filtered();
    const pos = entries.findIndex(e => e.id === entry.id);
    const prev = pos > 0 ? entries[pos - 1] : null;
    const next = pos >= 0 && pos < entries.length - 1 ? entries[pos + 1] : null;
    const media = mediaList(entry);
    const chromas = detailChromas(entry);
    const safeMediaIdx = media.length ? Math.max(0, Math.min(mediaIdx, media.length - 1)) : 0;
    const safeChromaIdx = chromas.length ? Math.max(0, Math.min(chromaIdx, chromas.length - 1)) : 0;
    const stage = renderStageMedia(entry, safeMediaIdx, safeChromaIdx, false);
    const collected = state.collected.has(entry.id);
    const color = /^#[0-9a-f]{6}$/i.test(entry.rarity?.color || '') ? entry.rarity.color : '';
    const thumbImg = link(chromas[safeChromaIdx]?.imageUrl || chromas[safeChromaIdx]?.fullRender) || imageUrl(entry);
    const release = entry.releaseDateStatus === 'confirmed' && entry.releaseDate ? entry.releaseDate :
      entry.releaseDateStatus === 'scheduled' && entry.releaseDate ? '预告 ' + entry.releaseDate : '';
    const floatStr = entry.floatRange && (Array.isArray(entry.floatRange) || (entry.floatRange.min != null && entry.floatRange.max != null))
      ? (Array.isArray(entry.floatRange) ? entry.floatRange.join(' → ') : entry.floatRange.min + ' → ' + entry.floatRange.max) : '';
    const facts = [
      ['武器', entry.weaponName + (entry.category && entry.category !== entry.weaponName ? ' · ' + entry.category : '')],
      ['首发', release],
      ['系列', entry.gameTitle || entry.family || ''],
      ['地区', entry.region || ''],
      ['磨损', floatStr],
      ['编号', entry.paintIndex != null ? String(entry.paintIndex) : '']
    ].filter(([, v]) => v);
    const source = link(entry.sourceUrl);
    const pictureSource = link(entry.image?.sourcePageUrl);
    const original = link(entry.image?.assetSourceUrl) || thumbImg;
    const identification = (entry.image?.identificationSources || []).map(ref => {
      const u = link(ref.url);
      return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + esc(ref.title) + ' ↗</a>' : '';
    }).join('');
    const desc = cleanText(entry.description);

    return '<header class="skin-page-topbar">' +
      '<a class="skin-back-link" href="' + esc(hash('')) + '" data-skin-back>← 收起详情</a>' +
      '<div class="skin-topbar-nav">' +
        (prev ? '<a class="skin-sibling-link" href="' + esc(hash(prev.id)) + '" data-skin-entry="' + esc(prev.id) + '" title="上一款：' + esc(prev.name) + '">← ' + esc(prev.name) + '</a>' : '') +
        (next ? '<a class="skin-sibling-link" href="' + esc(hash(next.id)) + '" data-skin-entry="' + esc(next.id) + '" title="下一款：' + esc(next.name) + '">' + esc(next.name) + ' →</a>' : '') +
        '<button type="button" class="skin-action-btn' + (collected ? ' is-collected' : '') + '" data-action="collect" data-skin-inline-collect data-id="' + esc(entry.id) + '" aria-pressed="' + collected + '">' + icon('bookmark') + '<span>' + (collected ? '已收藏' : '收藏') + '</span></button>' +
        '<button type="button" class="skin-action-btn" data-skin-copy-link data-id="' + esc(entry.id) + '">复制链接</button>' +
        '<button type="button" class="skin-action-btn" data-action="copy" data-id="' + esc(entry.id) + '">Markdown</button>' +
      '</div>' +
    '</header>' +

    '<section class="skin-showcase-stage"' + (color ? ' style="--skin-rarity:' + color + '"' : '') + '>' +
      '<span class="skin-bp-mark skin-bp-dots-quad" aria-hidden="true"></span>' +
      '<span class="skin-bp-mark skin-bp-dash-bottom" aria-hidden="true"></span>' +

      '<div class="skin-stage-info-col">' +
        '<div class="skin-dossier-head">' +
          '<div class="skin-dossier-thumb"><img id="skinDossierThumb" src="' + esc(thumbImg) + '" alt="' + esc(entry.name) + '" referrerpolicy="no-referrer"></div>' +
          '<div class="skin-dossier-titles">' +
            '<div class="skin-dossier-meta-line">' +
              '<span>' + esc(entry.game) + '</span>' +
              '<span class="skin-dossier-tag' + (entry.weaponType === 'melee' ? ' is-melee' : '') + '">' + esc(entry.weaponType === 'melee' ? '近战武器' : '枪械皮肤') + '</span>' +
              (entry.rarity?.name ? '<span class="skin-dossier-rarity">' + esc(entry.rarity.name) + '</span>' : '') +
            '</div>' +
            '<h2 id="skinDetailHeading" tabindex="-1">' + esc(entry.name) + '</h2>' +
            (entry.englishName && entry.englishName !== entry.name
              ? '<span class="skin-dossier-en" lang="en">' + esc(entry.englishName) + '</span>'
              : '') +
          '</div>' +
        '</div>' +

        (media.length > 1
          ? '<div class="skin-clip-strip"><span class="skin-strip-label">演示片段（' + media.length + '）</span><div class="skin-clip-tabs" role="tablist" aria-label="演示视频切换">' +
              media.map((item, idx) =>
                '<button type="button" class="skin-clip-tab" role="tab" data-skin-media-tab="' + idx + '" aria-selected="' + (idx === safeMediaIdx) + '" tabindex="' + (idx === safeMediaIdx ? '0' : '-1') + '" title="' + esc(item.title || mediaLabel(item)) + '">' +
                esc(shortMediaLabel(entry, item, idx, media)) + '</button>'
              ).join('') +
            '</div></div>'
          : '') +

        (chromas.length > 1
          ? '<div class="skin-chroma-strip"><span class="skin-strip-label">炫彩 / 变体（' + chromas.length + '）</span><div class="skin-chroma-pills">' +
              chromas.map((chroma, idx) =>
                '<button type="button" class="skin-chroma-pill" data-skin-stage-chroma="' + idx + '" aria-pressed="' + (idx === safeChromaIdx) + '" title="' + esc(cleanText(chroma.name || '默认外观')) + '">' +
                '<img src="' + esc(link(chroma.swatchUrl) || link(chroma.imageUrl || chroma.fullRender)) + '" alt="" loading="lazy" referrerpolicy="no-referrer">' +
                '<span>' + esc(shortChromaLabel(entry, chroma, idx)) + '</span></button>'
              ).join('') +
            '</div></div>'
          : '') +

        (desc ? '<p class="skin-stage-summary">' + esc(desc) + '</p>' : '') +

        (facts.length
          ? '<dl class="skin-profile-facts">' + facts.map(([label, val]) =>
              '<div><dt>' + esc(label) + '</dt><dd>' + esc(val) + '</dd></div>'
            ).join('') + '</dl>'
          : '') +
      '</div>' +

      '<div class="skin-stage-media-col">' +
        '<div class="skin-stage-frame">' +
          '<div class="skin-stage-viewport" id="skinStageViewport">' + stage.viewport + '</div>' +
        '</div>' +
        '<div id="skinStageCaption">' + stage.caption + '</div>' +
      '</div>' +
    '</section>' +

    '<footer class="skin-blueprint-footer">' +
      (stage.hasMedia
        ? '<details class="skin-disclosure"><summary>高清外观原图</summary>' +
            '<figure class="skin-detail-figure"><a id="skinBlueprintOriginal" href="' + esc(thumbImg) + '" target="_blank" rel="noopener noreferrer">' +
              '<img id="skinBlueprintImage" src="' + esc(thumbImg) + '" alt="' + esc(entry.name) + '" loading="lazy" referrerpolicy="no-referrer">' +
            '</a><figcaption>' + esc(detailImageCredit(entry.image)) + ' · <a href="' + esc(original) + '" target="_blank" rel="noopener noreferrer">查看原图 ↗</a></figcaption></figure>' +
          '</details>'
        : '') +
      ((entry.levels || []).length > 1
        ? '<details class="skin-disclosure"><summary>升级等级（' + entry.levels.length + ' 级）</summary>' +
            '<div class="weapon-level-list">' + entry.levels.map((lvl, idx) => '<span>' + esc(cleanText(lvl.name || '等级 ' + (idx + 1))) + '</span>').join('') + '</div>' +
          '</details>'
        : '') +
      '<details class="skin-disclosure"><summary>资料来源与出处</summary>' +
        '<div class="weapon-source-links">' +
          (source ? '<a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">' + esc(entry.sourceName || '目录来源') + ' ↗</a>' : '') +
          (pictureSource && pictureSource !== source ? '<a href="' + esc(pictureSource) + '" target="_blank" rel="noopener noreferrer">图片出处 ↗</a>' : '') +
          '<a href="' + esc(original) + '" target="_blank" rel="noopener noreferrer">查看原图 ↗</a>' +
          identification +
        '</div>' +
        '<p class="weapon-source-note">' + esc(imageCredit(entry)) + (entry.image?.provider ? ' · ' + esc(entry.image.provider) : '') + ' · 收录日期：' + esc(String(entry.firstSeenAt || '').slice(0, 10)) + '</p>' +
      '</details>' +
    '</footer>';
  }

  function stopStageMedia(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('video, iframe').forEach(el => {
      if (el.tagName === 'VIDEO') {
        try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
      }
      el.remove();
    });
  }
  function selectStageMedia(entry, nextIdx, activated = false) {
    const media = mediaList(entry);
    if (!media.length) return;
    preferredMuted = true;
    archive.activeMediaIndex = Math.max(0, Math.min(nextIdx, media.length - 1));
    const detailRoot = document.getElementById?.('skinDetailView');
    if (!detailRoot) return;
    detailRoot.querySelectorAll('[data-skin-media-tab]').forEach(btn => {
      const active = Number(btn.dataset.skinMediaTab) === archive.activeMediaIndex;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    });
    const stage = renderStageMedia(entry, archive.activeMediaIndex, archive.activeChromaIndex, activated);
    const viewport = document.getElementById?.('skinStageViewport');
    const captionHost = document.getElementById?.('skinStageCaption');
    if (captionHost) captionHost.innerHTML = stage.caption;
    if (!viewport) return;
    stopStageMedia(viewport);
    viewport.innerHTML = stage.viewport;
    wireCustomPlayer(viewport);
  }
  function selectStageChroma(entry, idx) {
    const chromas = detailChromas(entry);
    const chroma = chromas[idx];
    if (!chroma) return;
    archive.activeChromaIndex = idx;
    const url = link(chroma.imageUrl || chroma.fullRender) || imageUrl(entry);
    const alt = chroma.id === null ? entry.name : chroma.name || entry.name;
    const detailRoot = document.getElementById?.('skinDetailView');
    if (!detailRoot) return;
    detailRoot.querySelectorAll('[data-skin-stage-chroma]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.skinStageChroma) === idx));
    });
    const thumb = document.getElementById?.('skinDossierThumb');
    if (thumb) { thumb.src = url; thumb.alt = alt; }
    const bpImg = document.getElementById?.('skinBlueprintImage');
    const bpLink = document.getElementById?.('skinBlueprintOriginal');
    if (bpImg) { bpImg.src = url; bpImg.alt = alt; }
    if (bpLink) bpLink.href = url;
    const stageImg = document.getElementById?.('skinStageImage');
    const stageLink = document.getElementById?.('skinStageOriginalLink');
    if (stageImg) { stageImg.src = url; stageImg.alt = alt; }
    if (stageLink) stageLink.href = url;
    const matching = mediaList(entry).findIndex(media =>
      chroma.id === null ? !media.chromaId : media.chromaId === chroma.id || (chroma.videoUrl && media.url === chroma.videoUrl));
    if (matching >= 0) selectStageMedia(entry, matching, false);
  }

  function collapseDrawer(immediate = false) {
    const drawer = document.getElementById?.('skinDetailDrawer');
    const detailView = document.getElementById?.('skinDetailView');
    if (drawerOpenRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(drawerOpenRaf);
      drawerOpenRaf = null;
    }
    if (drawerCloseTimer) {
      clearTimeout(drawerCloseTimer);
      drawerCloseTimer = null;
    }
    if (detailView) stopStageMedia(detailView);
    archive.renderedId = '';
    if (!drawer) {
      if (detailView) detailView.innerHTML = '';
      return;
    }
    const finish = () => {
      if (archive.activeId) return;
      drawer.hidden = true;
      if (detailView) {
        detailView.classList?.remove?.('is-switching');
        detailView.innerHTML = '';
      }
    };
    if (immediate || drawer.hidden || prefersReducedMotion() || typeof setTimeout !== 'function') {
      drawer.classList?.remove?.('is-open');
      finish();
      return;
    }
    drawer.classList?.remove?.('is-open');
    const onEnd = e => {
      if (e.target !== drawer || e.propertyName !== 'grid-template-rows') return;
      drawer.removeEventListener('transitionend', onEnd);
      if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
      finish();
    };
    drawer.addEventListener?.('transitionend', onEnd);
    drawerCloseTimer = setTimeout(() => {
      drawer.removeEventListener?.('transitionend', onEnd);
      drawerCloseTimer = null;
      finish();
    }, 420);
  }
  function closeViewer() {
    document.body?.classList?.remove?.('has-skin-detail');
    collapseDrawer(true);
  }
  function openEntry(id) {
    const entry = findEntry(id);
    if (!entry) return;
    if (archive.activeId === entry.id) {
      scrollToDetailTop();
      return;
    }
    const prevId = archive.activeId;
    preferredMuted = true;
    archive.activeId = entry.id;
    archive.activeMediaIndex = Math.max(0, mediaList(entry).findIndex(containsInspect));
    archive.activeChromaIndex = 0;
    if (typeof setEntryTitle === 'function') setEntryTitle(entry.name + ' · ' + entry.game);
    if (prevId) history.replaceState(null, '', hash(entry.id));
    else history.pushState(null, '', hash(entry.id));
    render();
    scrollToDetailTop();
    document.getElementById?.('skinDetailHeading')?.focus?.({ preventScroll: true });
  }
  function closeEntry() {
    if (!archive.activeId) return;
    const prev = archive.activeId;
    archive.activeId = '';
    archive.activeMediaIndex = 0;
    archive.activeChromaIndex = 0;
    if (typeof setEntryTitle === 'function') setEntryTitle('');
    history.pushState(null, '', hash(''));
    render();
    if (prev && typeof CSS !== 'undefined') {
      document.getElementById?.('skinsSection')?.querySelector?.('[data-skin-entry="' + CSS.escape(prev) + '"]')?.focus?.({ preventScroll: true });
    }
  }
  function syncInlineCollect(id) {
    const btn = document.getElementById?.('skinDetailView')?.querySelector?.('[data-skin-inline-collect]');
    if (!btn || btn.dataset.id !== id) return;
    const collected = state.collected.has(id);
    btn.classList.toggle('is-collected', collected);
    btn.setAttribute('aria-pressed', String(collected));
    const label = btn.querySelector('span');
    if (label) label.textContent = collected ? '已收藏' : '收藏';
  }

  function render() {
    const grid = document.getElementById?.('skinGrid');
    if (!grid) return;
    if (archive.status === 'idle') ensure();
    const loading = archive.status === 'loading' && !archive.entries.length;

    const drawer = document.getElementById?.('skinDetailDrawer');
    const detailView = document.getElementById?.('skinDetailView');
    const activeEntry = archive.activeId ? findEntry(archive.activeId) : null;
    document.body?.classList?.toggle?.('has-skin-detail', Boolean(activeEntry));

    if (activeEntry && detailView) {
      if (archive.renderedId !== activeEntry.id) {
        if (drawerCloseTimer) { clearTimeout(drawerCloseTimer); drawerCloseTimer = null; }
        if (drawerOpenRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(drawerOpenRaf);
          drawerOpenRaf = null;
        }
        const wasOpen = Boolean(drawer && !drawer.hidden && drawer.classList?.contains?.('is-open'));
        stopStageMedia(detailView);
        detailView.innerHTML = renderShowcase(activeEntry, archive.activeMediaIndex, archive.activeChromaIndex);
        archive.renderedId = activeEntry.id;
        wireCustomPlayer(detailView.querySelector?.('#skinStageViewport'));
        if (drawer) {
          if (wasOpen) {
            detailView.classList?.remove?.('is-switching');
            void detailView.offsetWidth;
            detailView.classList?.add?.('is-switching');
          } else {
            detailView.classList?.remove?.('is-switching');
            drawer.hidden = false;
            drawer.classList?.remove?.('is-open');
            if (typeof requestAnimationFrame === 'function' && !prefersReducedMotion()) {
              drawerOpenRaf = requestAnimationFrame(() => {
                drawerOpenRaf = requestAnimationFrame(() => {
                  drawerOpenRaf = null;
                  if (archive.activeId === activeEntry.id) drawer.classList?.add?.('is-open');
                });
              });
            } else {
              drawer.classList?.add?.('is-open');
            }
          }
        }
      }
    } else if (archive.renderedId || (drawer && !drawer.hidden)) {
      collapseDrawer(false);
    }

    renderFilterButtons();
    const scoped = archive.entries.filter(entry => archive.game === 'all' || entry.skinGame === archive.game);
    const weaponScope = scoped.filter(entry => archive.type === 'all' || entry.weaponType === archive.type);
    const weapons = [...new Map(weaponScope.map(entry => [entry.weaponId, entry.weaponName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN'));
    const rarities = [...new Map(scoped.filter(entry => entry.rarity?.name).map(entry => [entry.rarity.name, entry.rarity.name])).entries()];
    selectOptions('skinWeaponSelect', [['all', '全部武器'], ...weapons], weapons.some(([id]) => id === archive.weapon) ? archive.weapon : 'all');
    selectOptions('skinRaritySelect', [['all', '全部品质'], ...rarities], rarities.some(([name]) => name === archive.rarity) ? archive.rarity : 'all');
    const mediaSelect = document.getElementById?.('skinMediaSelect');
    if (mediaSelect) mediaSelect.value = archive.media;
    const sortSelect = document.getElementById?.('skinSortSelect');
    if (sortSelect) sortSelect.value = archive.sort;

    const entries = filtered();
    const visible = entries.slice(0, archive.limit);
    grid.innerHTML = loading
      ? '<div class="loading-state">正在读取武器外观与动作资料…</div>'
      : visible.length
        ? visible.map(card).join('')
        : '<div class="empty-state">' + icon('search') + '<h3>没有找到匹配的武器外观</h3><p>可搜索皮肤、英文名、枪型或刀，例如“RGX”“狂徒”“蝴蝶”。</p><button type="button" class="button" data-skin-reset>清除筛选</button></div>';
    grid.setAttribute('aria-busy', String(loading));
    const countEl = document.getElementById?.('skinResultCount');
    if (countEl) countEl.textContent = loading ? '加载中' : entries.length.toLocaleString('zh-CN') + ' 款';
    const shownEl = document.getElementById?.('skinShownCount');
    if (shownEl) shownEl.textContent = '已展示 ' + visible.length + ' / ' + entries.length + ' 款';
    const loadMoreBtn = document.getElementById?.('loadMoreSkins');
    if (loadMoreBtn) loadMoreBtn.hidden = visible.length >= entries.length;
    const resetBtn = document.getElementById?.('resetSkins');
    if (resetBtn) resetBtn.disabled = !(state.query || archive.game !== 'all' || archive.type !== 'all' ||
      archive.weapon !== 'all' || archive.rarity !== 'all' || archive.media !== 'all' || archive.sort !== 'featured');

    const note = document.getElementById?.('skinLoadStatus');
    if (note) {
      note.hidden = !archive.failures.length;
      note.innerHTML = archive.failures.length
        ? esc(archive.failures.join('、') + '资料暂时无法读取，已保留其余目录。') + ' <button type="button" data-skin-retry>重新加载</button>'
        : '';
    }
    const chosen = archive.game === 'all' ? null : archive.snapshots.get(archive.game);
    const coverageNote = chosen?.coverage?.scope || chosen?.coverage?.note ||
      '各游戏按已核对的公开目录收录，选择游戏可查看覆盖范围。动作视频与静态图分别统计；历史收录不代表当前在售。';
    const pendingImages = Number(chosen?.coverage?.pendingImageCount || 0);
    const scopeEl = document.getElementById?.('skinScopeNote');
    if (scopeEl) scopeEl.textContent = coverageNote + (pendingImages > 0 ?
      ' 已对账 ' + Number(chosen.coverage.cataloguedCount).toLocaleString('zh-CN') + ' 款，其中 ' + scoped.length.toLocaleString('zh-CN') +
      ' 款有图可浏览，' + pendingImages.toLocaleString('zh-CN') + ' 款缺图待补。' : '');
  }

  /* ==================== LEGACY MODAL DETAIL (for #collection & tests) ==================== */
  function playerHtml(entry, media, activated = false) {
    if (!media) return '<div class="weapon-media-empty"><p>已收录外观图，动作视频待补。</p></div>';
    if (media.provider === 'gif') return '<figure class="weapon-animation"><img id="skinAnimation" src="' + esc(link(media.url)) +
      '" alt="' + esc(media.title || entry.name + '检视动图') + '" referrerpolicy="no-referrer"><figcaption>GIF 动图 · 由原始图片循环展示</figcaption></figure>' +
      '<p class="weapon-animation-error" hidden>动图暂时无法读取，可通过下方原片链接打开。</p>';
    if (media.provider === 'mp4') return '<video id="skinVideo" controls playsinline preload="none" poster="' + esc(imageUrl(entry)) +
      '" src="' + esc(link(media.url)) + '" aria-label="' + esc(media.title || entry.name + '动作预览') + '"></video>' +
      '<div class="weapon-video-tools"><button type="button" data-skin-speed="0.5">0.5×</button><button type="button" data-skin-speed="1" aria-pressed="true">1×</button>' +
      '<button type="button" data-skin-replay>重播</button><button type="button" data-skin-loop aria-pressed="false">循环</button></div>' +
      '<p class="weapon-video-error" hidden>视频暂时无法播放，可通过下方原片链接打开。</p>';
    if (!activated) return '<div class="weapon-embed-cover"><img src="' + esc(link(media.thumbnailUrl) || imageUrl(entry)) + '" alt="' +
      esc(media.title || entry.name + '视频封面') + '" loading="lazy" referrerpolicy="no-referrer"><button type="button" class="button primary" data-skin-activate>在此播放 ' +
      (media.provider === 'bilibili' ? '哔哩哔哩' : 'YouTube') + ' 视频</button></div>';
    const id = providerId(media);
    const url = media.provider === 'bilibili' ? bilibiliPlayerUrl(media, id, 0) :
      'https://www.youtube.com/embed/' + id + '?autoplay=0&mute=1&playsinline=1&rel=0';
    return '<iframe src="' + esc(url) + '" title="' + esc(media.title || entry.name + '外观展示') +
      '" loading="lazy" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
  }
  function mediaCaption(media) {
    if (!media) return '';
    return '<strong>' + esc(media.title || mediaLabel(media)) + '</strong><p>' +
      esc((media.sourceType === 'official' ? '官方素材' : media.provider === 'gif' ? '社区动图' : '社区录像') + ' · ' + (media.sourceName || '') + ' · ' + mediaLabel(media)) +
      '</p>' + (media.note || media.reviewNote ? '<p>' + esc(media.note || media.reviewNote) + '</p>' : '') +
      '<a href="' + esc(link(media.url)) + '" target="_blank" rel="noopener noreferrer">打开原片 ↗</a>' +
      (link(media.sourcePageUrl) && media.sourcePageUrl !== media.url ? ' · <a href="' + esc(link(media.sourcePageUrl)) +
        '" target="_blank" rel="noopener noreferrer">资料出处 ↗</a>' : '');
  }
  function detail(entry) {
    const media = mediaList(entry), chromas = detailChromas(entry);
    const firstMedia = Math.max(0, media.findIndex(item => containsInspect(item)));
    const initialImage = link(chromas[0]?.imageUrl || chromas[0]?.fullRender) || imageUrl(entry);
    detailState = { id: entry.id, media: firstMedia, chroma: 0 };
    const release = entry.releaseDateStatus === 'confirmed' && entry.releaseDate ? '首发：' + entry.releaseDate :
      entry.releaseDateStatus === 'scheduled' && entry.releaseDate ? '预告日期：' + entry.releaseDate : '首发日期待核实';
    const fact = (label, value) => value ? '<div><dt>' + esc(label) + '</dt><dd>' + esc(value) + '</dd></div>' : '';
    const source = link(entry.sourceUrl), pictureSource = link(entry.image?.sourcePageUrl), original = link(entry.image?.assetSourceUrl) || imageUrl(entry);
    const identification = (entry.image?.identificationSources || []).map(reference => {
      const url = link(reference.url);
      return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(reference.title) + ' ↗</a>' : '';
    }).join('');
    return '<div class="weapon-detail-art"><a id="skinOriginalImage" href="' + esc(initialImage) + '" target="_blank" rel="noopener noreferrer"><img id="skinDetailImage" src="' +
      esc(initialImage) + '" alt="' + esc(entry.name) +
      '" referrerpolicy="no-referrer"><span class="weapon-art-fallback" hidden>图片暂时无法读取</span></a><span id="skinImageCredit">' +
      esc(detailImageCredit(entry.image)) + '</span></div>' +
      '<div class="detail-inner weapon-detail"><div class="detail-kicker">武器外观 / ' + esc(entry.game) + '</div><h2 id="detailTitle">' + esc(entry.name) +
      '</h2><p class="weapon-detail-english" lang="en">' + esc(entry.englishName || entry.weaponEnglishName || '') + '</p>' +
      '<div class="detail-meta"><span>' + esc(entry.weaponName) + '</span><span>' + esc(entry.rarity?.name || entry.category) +
      '</span><span>' + esc(entry.region || '适用地区待核实') + '</span></div>' +
      (entry.description ? '<p class="detail-summary">' + esc(cleanText(entry.description)) + '</p>' : '') +
      (chromas.length > 1 ? '<section class="weapon-chromas"><h3>外观与炫彩</h3><div class="weapon-chroma-list">' + chromas.map((chroma, index) =>
        '<button type="button" data-skin-chroma="' + index + '" aria-pressed="' + (index === 0) + '" title="' + esc(chroma.name) + '">' +
        '<img src="' + esc(link(chroma.swatchUrl) || link(chroma.imageUrl || chroma.fullRender)) + '" alt="" loading="lazy"><span>' +
        esc(cleanText(chroma.name || '默认外观')) + '</span></button>').join('') + '</div></section>' : '') +
      '<section class="detail-section weapon-media-section"><h3>展示与动作</h3>' +
      (media.length ? '<label class="sr-only" for="skinVideoSelect">选择等级、炫彩或动作视频</label><select id="skinVideoSelect">' + media.map((item, index) =>
        '<option value="' + index + '"' + (index === firstMedia ? ' selected' : '') + '>' + esc(item.title || mediaLabel(item) + ' ' + (index + 1)) + '</option>').join('') + '</select>' : '') +
      '<div id="skinPlayer" class="weapon-player">' + playerHtml(entry, media[firstMedia]) + '</div>' +
      '<div id="skinMediaCaption" class="weapon-media-caption">' + mediaCaption(media[firstMedia]) + '</div></section>' +
      ((entry.levels || []).length > 1 ? '<section class="detail-section"><h3>皮肤等级</h3><div class="weapon-level-list">' +
        entry.levels.map((level, index) => '<span>' + esc(cleanText(level.name || '等级 ' + (index + 1))) + '</span>').join('') + '</div></section>' : '') +
      '<section class="detail-section"><h3>资料与出处</h3><dl class="weapon-facts">' + fact('武器分类', entry.category) +
      fact('收录日期', String(entry.firstSeenAt || '').slice(0, 10)) + fact('上线信息', release) +
      fact('版本 / 系列', entry.gameTitle || entry.family || '') +
      fact('磨损范围', entry.floatRange && (Array.isArray(entry.floatRange) || (entry.floatRange.min != null && entry.floatRange.max != null)) ? (Array.isArray(entry.floatRange) ? entry.floatRange.join(' → ') : entry.floatRange.min + ' → ' + entry.floatRange.max) : '') +
      fact('图案编号', entry.paintIndex) + '</dl>' +
      '<div class="weapon-source-links">' +
      (source ? '<a href="' + esc(source) + '" target="_blank" rel="noopener noreferrer">' + esc(entry.sourceName || '目录来源') + ' ↗</a>' : '') +
      (pictureSource && pictureSource !== source ? '<a href="' + esc(pictureSource) + '" target="_blank" rel="noopener noreferrer">图片出处 ↗</a>' : '') +
      '<a id="skinImageSource" href="' + esc(original) + '" target="_blank" rel="noopener noreferrer">查看原图 ↗</a>' +
      identification + '</div>' +
      '<p id="skinImageProvider" class="weapon-source-note">' + esc(imageCredit(entry)) + (entry.image?.provider ? ' · ' + esc(entry.image.provider) : '') + '</p></section>' +
      '<div class="detail-actions">' + detailButton(entry) + '<button type="button" class="button" data-action="copy" data-id="' + esc(entry.id) +
      '">' + icon('book-open') + '复制 Markdown</button><button type="button" class="button" data-skin-copy-link>复制详情链接</button></div></div>';
  }
  function stop(root = document) {
    root.querySelectorAll?.('#skinPlayer video, #skinStageViewport video').forEach(video => { video.pause(); video.removeAttribute('src'); video.load(); });
    root.querySelectorAll?.('#skinPlayer iframe, #skinStageViewport iframe').forEach(frame => frame.remove());
    root.querySelectorAll?.('#skinAnimation').forEach(picture => picture.removeAttribute('src'));
  }
  function showPlayer(index, activated = false) {
    const entry = archive.entries.find(item => item.id === detailState?.id);
    const media = entry && mediaList(entry)[index];
    if (!entry || !media) return;
    stop(detailDialog);
    detailState.media = index;
    document.getElementById('skinPlayer').innerHTML = playerHtml(entry, media, activated);
    document.getElementById('skinMediaCaption').innerHTML = mediaCaption(media);
    const select = document.getElementById('skinVideoSelect');
    if (select) select.value = index;
  }

  /* ==================== EXPORT & BINDING ==================== */
  function markdown(entry) {
    return ['# ' + entry.name, '', '- 资料类型：武器外观', '- 游戏：' + entry.game,
      '- 英文名：' + (entry.englishName || ''), '- 基础武器：' + entry.weaponName,
      '- 分类：' + entry.category, '- 品质：' + (entry.rarity?.name || '未标注'),
      '- 地区 / 版本：' + (entry.region || '待核实') + (entry.gameTitle ? ' / ' + entry.gameTitle : ''),
      '- 上线信息：' + (entry.releaseDateStatus === 'confirmed' ? entry.releaseDate : '待核实；收录日期不作为首发日期'),
      '- 收录日期：' + (entry.firstSeenAt || ''), '- 来源：' + (entry.sourceUrl || ''),
      '', '## 外观图', '', '![' + entry.name.replace(/[\[\]]/g, '') + '](' + (entry.image?.assetSourceUrl || imageUrl(entry)) + ')',
      '', imageCredit(entry), '', '- 图片出处：' + (entry.image?.sourcePageUrl || entry.sourceUrl || ''),
      '', '## 介绍', '', cleanText(entry.description),
      '', '## 展示与动作', '', ...mediaList(entry).flatMap(media => ['- [' + (media.title || mediaLabel(media)).replace(/[\[\]]/g, '') + '](' + media.url + ')',
        '  - ' + mediaLabel(media) + ' · ' + (media.sourceType === 'official' ? '官方素材' : media.provider === 'gif' ? '社区动图' : '社区录像') + ' · ' + (media.sourceName || ''),
        '  - 原片出处：' + (media.sourcePageUrl || media.url)]),
      '', '历史外观目录不代表当前在售；动作预览可能包含多种动作。', ''
    ].join('\n');
  }
  function exportList() {
    const entries = filtered();
    if (!entries.length) { showToast('当前筛选没有可导出的武器外观'); return; }
    downloadFile('weapon-skins.md', '# 武器外观资料\n\n' + entries.length + ' 款；资料来自各游戏的独立目录。\n\n' + entries.map(markdown).join('\n---\n\n'));
    showToast('已导出 ' + entries.length + ' 款武器外观');
  }

  function bind() {
    const section = document.getElementById?.('skinsSection');
    if (!section) return;

    section.addEventListener('click', event => {
      const backLink = event.target.closest('[data-skin-back]');
      if (backLink) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        closeEntry();
        return;
      }

      const entryLink = event.target.closest('[data-skin-entry]');
      if (entryLink) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openEntry(entryLink.dataset.skinEntry);
        return;
      }

      const mediaTab = event.target.closest('[data-skin-media-tab]');
      if (mediaTab) {
        const entry = findEntry(archive.activeId);
        if (entry) selectStageMedia(entry, Number(mediaTab.dataset.skinMediaTab), false);
        return;
      }

      const stageChroma = event.target.closest('[data-skin-stage-chroma]');
      if (stageChroma) {
        const entry = findEntry(archive.activeId);
        if (entry) selectStageChroma(entry, Number(stageChroma.dataset.skinStageChroma));
        return;
      }

      const stageActivate = event.target.closest('[data-skin-stage-activate]');
      if (stageActivate) {
        const entry = findEntry(archive.activeId);
        if (entry) selectStageMedia(entry, archive.activeMediaIndex, true);
        return;
      }

      const copyLink = event.target.closest('[data-skin-copy-link]');
      if (copyLink) {
        const id = copyLink.dataset.id || archive.activeId;
        if (id) {
          navigator.clipboard.writeText(new URL(hash(id), location.href).href)
            .then(() => showToast('已复制武器外观链接'))
            .catch(() => showToast('复制失败，可复制地址栏链接'));
        }
        return;
      }

      const gameBtn = event.target.closest('[data-skin-game]');
      if (gameBtn) {
        archive.game = gameBtn.dataset.skinGame;
        archive.weapon = archive.rarity = 'all';
        archive.limit = 36;
        syncFilterRoute(); render();
        gameBtn.focus({ preventScroll: true });
        return;
      }

      const typeBtn = event.target.closest('[data-skin-type]');
      if (typeBtn) {
        archive.type = typeBtn.dataset.skinType;
        archive.weapon = 'all';
        archive.limit = 36;
        syncFilterRoute(); render();
        typeBtn.focus({ preventScroll: true });
        return;
      }

      const target = event.target.closest('[data-skin-reset], [data-skin-retry]');
      if (!target) return;
      if (target.hasAttribute('data-skin-retry')) { ensure(true); render(); return; }
      reset(); state.query = ''; document.getElementById('searchInput').value = '';
      syncFilterRoute(); render();
      document.getElementById('skinWeaponSelect')?.focus({ preventScroll: true });
    });

    document.addEventListener?.('keydown', event => {
      if (event.key !== 'Escape' || !archive.activeId || section.hidden) return;
      if (document.querySelector?.('dialog[open]')) return;
      event.preventDefault();
      closeEntry();
    });

    section.addEventListener('keydown', event => {
      const tab = event.target.closest('[data-skin-media-tab]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const entry = findEntry(archive.activeId);
      const media = entry ? mediaList(entry) : [];
      if (!media.length) return;
      event.preventDefault();
      const len = media.length;
      const cur = Number(tab.dataset.skinMediaTab);
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? len - 1
        : (cur + (event.key === 'ArrowLeft' ? -1 : 1) + len) % len;
      selectStageMedia(entry, next, false);
      section.querySelector('[data-skin-media-tab="' + next + '"]')?.focus();
    });

    for (const [id, key] of [['skinWeaponSelect', 'weapon'], ['skinRaritySelect', 'rarity'], ['skinMediaSelect', 'media'], ['skinSortSelect', 'sort']]) {
      document.getElementById?.(id)?.addEventListener('change', event => {
        archive[key] = event.target.value;
        archive.limit = 36;
        syncFilterRoute(); render();
      });
    }

    document.getElementById?.('loadMoreSkins')?.addEventListener('click', () => {
      const previous = archive.limit;
      archive.limit += 60;
      render();
      document.querySelectorAll('#skinGrid [data-skin-entry]')[previous]?.focus({ preventScroll: true });
    });

    for (const id of ['downloadSkinsList', 'exportSkinsMarkdown']) {
      document.getElementById?.(id)?.addEventListener('click', exportList);
    }

    document.getElementById?.('detailContent')?.addEventListener('change', event => {
      if (event.target.id === 'skinVideoSelect') showPlayer(Number(event.target.value));
    });
    document.getElementById?.('detailContent')?.addEventListener('click', event => {
      const target = event.target.closest('[data-skin-chroma], [data-skin-activate], [data-skin-speed], [data-skin-replay], [data-skin-loop], [data-skin-copy-link]');
      if (!target || !detailState) return;
      const entry = archive.entries.find(item => item.id === detailState.id);
      if (!entry) return;
      if (target.dataset.skinChroma !== undefined) {
        const chromas = detailChromas(entry);
        const index = Number(target.dataset.skinChroma), chroma = chromas[index];
        if (!chroma) return;
        detailState.chroma = index;
        const url = link(chroma.imageUrl || chroma.fullRender);
        const picture = document.getElementById('skinDetailImage');
        picture.hidden = false; picture.src = url; picture.alt = chroma.id === null ? entry.name : chroma.name || entry.name;
        picture.parentElement.querySelector('.weapon-art-fallback')?.setAttribute('hidden', '');
        document.getElementById('skinOriginalImage').href = url;
        if (entry.skinGame === 'cfhd') {
          const image = chroma.image || entry.image;
          document.getElementById('skinImageCredit').textContent = detailImageCredit(image);
          document.getElementById('skinImageProvider').textContent = imageCredit({ image }) + (image?.provider ? ' · ' + image.provider : '');
          document.getElementById('skinImageSource').href = link(image?.assetSourceUrl) || url;
        }
        document.querySelectorAll('[data-skin-chroma]').forEach(button => button.setAttribute('aria-pressed', String(button === target)));
        const matching = mediaList(entry).findIndex(media =>
          chroma.id === null ? !media.chromaId : media.chromaId === chroma.id || (chroma.videoUrl && media.url === chroma.videoUrl));
        if (matching >= 0) showPlayer(matching);
      }
      if (target.hasAttribute('data-skin-activate')) showPlayer(detailState.media, true);
      if (target.hasAttribute('data-skin-copy-link')) {
        navigator.clipboard.writeText(new URL(hash(entry.id), location.href).href).then(() => showToast('已复制武器外观链接')).catch(() => showToast('复制失败，可复制地址栏链接'));
      }
      const video = document.getElementById('skinVideo');
      if (!video) return;
      if (target.dataset.skinSpeed) {
        video.playbackRate = Number(target.dataset.skinSpeed);
        document.querySelectorAll('[data-skin-speed]').forEach(button => button.setAttribute('aria-pressed', String(button === target)));
      }
      if (target.hasAttribute('data-skin-loop')) { video.loop = !video.loop; target.setAttribute('aria-pressed', String(video.loop)); }
      if (target.hasAttribute('data-skin-replay')) { video.currentTime = 0; video.play().catch(() => showToast('请使用播放器的播放按钮')); }
    });

    document.addEventListener?.('error', event => {
      const target = event.target;
      if (target.id === 'skinVideo') { document.querySelector('.weapon-video-error')?.removeAttribute('hidden'); return; }
      if (target.id === 'skinAnimation') { target.hidden = true; document.querySelector('.weapon-animation-error')?.removeAttribute('hidden'); return; }
      if (target.matches?.('img[data-skin-thumb]')) {
        target.hidden = true;
        target.closest('.skin-thumb-frame')?.querySelector('.skin-thumb-fallback')?.removeAttribute('hidden');
        return;
      }
      if (target.tagName === 'IMG' && target.closest('.weapon-detail-art')) {
        target.hidden = true;
        target.parentElement.querySelector('.weapon-art-fallback')?.removeAttribute('hidden');
      }
    }, true);
  }

  return {
    archive, games, count, ensure, bind, render, reset, readRoute, focusRoute, clearEntry, closeViewer, syncInlineCollect,
    hash, filtered, card, detail, stop, markdown,
    matchesQuery, normalise, filterEntries, mediaList, containsInspect, isVideo, link, providerId, exportList
  };
})();
