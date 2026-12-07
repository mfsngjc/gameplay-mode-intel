/* Minimalist Hero Roster & Unified Per-Skill Video Showcase (#heroes). */
const HeroesCatalog = (() => {
  const CROSS_GAME_ROLES = [
    { id: 'all', label: '全部定位', match: () => true },
    { id: 'offense', label: '输出 / 突击 / 决斗', match: r => ['damage', 'duelist', 'assault', 'skirmisher', 'carry', 'assassin'].includes(r) },
    { id: 'frontline', label: '重装 / 前排', match: r => ['tank', 'frontline'].includes(r) },
    { id: 'recon', label: '侦察 / 先锋', match: r => ['recon', 'initiator'].includes(r) },
    { id: 'control', label: '控场 / 哨卫 / 工程', match: r => ['controller', 'sentinel', 'engineer', 'control'].includes(r) },
    { id: 'support', label: '支援', match: r => ['support'].includes(r) }
  ];

  const SPEED_STEPS = [1, 1.5, 2, 0.5];

  let games = [];
  let gameMap = new Map();
  let entries = [];
  let entryMap = new Map();
  let gameFilter = 'all';
  let roleFilter = 'all';
  let activeEntryId = '';
  let renderedEntryId = '';
  let activeSkillIndex = 0;
  let preferredSpeed = 1;
  let preferredMuted = true;
  let focusTarget = null;
  let closeTimer = null;
  let openRaf = null;

  function prefersReducedMotion() {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function scrollToDetailTop() {
    const behavior = prefersReducedMotion() ? 'instant' : 'smooth';
    const target = $('#heroDetailDrawer') || $('#heroesSection');
    if (target && typeof target.getBoundingClientRect === 'function') {
      const top = Math.max(0, target.getBoundingClientRect().top + window.scrollY - 76);
      window.scrollTo({ top, behavior });
    } else {
      window.scrollTo({ top: 0, behavior });
    }
  }

  function setData(payload) {
    games = Array.isArray(payload?.games) ? payload.games : [];
    gameMap = new Map(games.map(g => [g.id, g]));
    entries = (Array.isArray(payload?.heroes) ? payload.heroes : []).filter(h => h.publicationStatus !== 'draft');
    entryMap = new Map(entries.map(h => [h.id, h]));
  }

  function validRoleForState(role) {
    if (!role || role === 'all') return 'all';
    if (gameFilter === 'all') {
      return CROSS_GAME_ROLES.some(r => r.id === role) ? role : 'all';
    }
    const g = gameMap.get(gameFilter);
    return g?.roles?.some(r => r.id === role) ? role : 'all';
  }

  function readRoute(params) {
    const g = params.get('game') || 'all';
    gameFilter = gameMap.has(g) ? g : 'all';
    roleFilter = validRoleForState(params.get('role'));
    const requested = params.get('entry') || '';
    const nextEntry = entryMap.has(requested) ? requested : '';
    if (nextEntry !== activeEntryId) {
      focusTarget = nextEntry ? 'detail' : (activeEntryId ? 'card:' + activeEntryId : null);
      activeEntryId = nextEntry;
      activeSkillIndex = 0;
    }
    const hero = entryMap.get(activeEntryId);
    if (typeof setEntryTitle === 'function') {
      setEntryTitle(hero ? (hero.name + ' · ' + hero.game) : '');
    }
    if (params.has('entry') && !nextEntry) {
      history.replaceState(null, '', hash(''));
      if (typeof showToast === 'function') showToast('没有找到该角色');
    }
  }

  function hash(entryId = activeEntryId) {
    const params = new URLSearchParams();
    if (gameFilter !== 'all') params.set('game', gameFilter);
    if (roleFilter !== 'all') params.set('role', roleFilter);
    if (state.query) params.set('q', state.query);
    if (entryId) params.set('entry', entryId);
    return '#heroes' + (params.size ? '?' + params.toString() : '');
  }

  function clearEntry() {
    if (!activeEntryId) return;
    closeViewer();
    activeEntryId = '';
    activeSkillIndex = 0;
    if (typeof setEntryTitle === 'function') setEntryTitle('');
  }

  function reset() {
    clearEntry();
    gameFilter = 'all';
    roleFilter = 'all';
  }

  function focusRoute() {
    if (!focusTarget) return;
    const target = focusTarget;
    focusTarget = null;
    if (target === 'detail') {
      scrollToDetailTop();
      $('#heroDetailHeading')?.focus?.({ preventScroll: true });
    } else if (target.startsWith('card:')) {
      const id = target.slice(5);
      const card = document.querySelector?.('[data-hero-entry="' + CSS.escape(id) + '"]');
      card?.focus?.({ preventScroll: true });
    }
  }

  function matchesRole(entry) {
    if (roleFilter === 'all') return true;
    if (gameFilter === 'all') {
      const def = CROSS_GAME_ROLES.find(r => r.id === roleFilter);
      return def ? def.match(entry.role) : true;
    }
    return entry.role === roleFilter;
  }

  function searchBlob(entry) {
    if (!entry._searchBlob) {
      const parts = [
        entry.name,
        entry.originalName,
        entry.game,
        entry.roleLabel,
        entry.summary,
        ...(entry.aliases || []),
        ...(entry.abilities || []).flatMap(a => [a.slot, a.name, a.originalName, a.description])
      ].filter(Boolean);
      entry._searchBlob = parts.join(' ').toLowerCase();
    }
    return entry._searchBlob;
  }

  function matchesQuery(entry, words) {
    if (!words.length) return true;
    const blob = searchBlob(entry);
    return words.every(w => blob.includes(w));
  }

  // Separate primary interactive skills (with dedicated clips) from auxiliary weapon/passive traits
  function partitionAbilities(entry) {
    const all = entry.abilities || [];
    const primary = [];
    const traits = [];
    for (const ab of all) {
      const slot = String(ab.slot || '');
      if (slot === '职业特性' || slot === '专属主武器') {
        traits.push(ab);
      } else if (entry.gameId === 'valorant' && slot === '被动' && !ab.videoUrl) {
        traits.push(ab);
      } else {
        primary.push(ab);
      }
    }
    return { primary: primary.length ? primary : all, traits };
  }

  function skillKeyPrefix(ability, gameId, index) {
    const s = String(ability?.slot || '').trim();
    if (gameId === 'valorant') {
      const m = /\b([CQEX])\b/i.exec(s);
      if (m) return m[1].toUpperCase();
      if (/被动/.test(s)) return '被动';
    }
    if (gameId === 'overwatch') {
      if (/^辅助攻击/.test(s)) return '右键';
      if (/^技能\s*1/.test(s)) return 'SHIFT';
      if (/^技能\s*2/.test(s)) return 'E';
      if (/^技能\s*3/.test(s)) return '技能3';
      if (/^终极技能/.test(s)) return s.includes('（') ? ('Q' + s.slice(s.indexOf('（'))) : 'Q';
      if (/^被动/.test(s)) return '被动';
      if (/^武器/.test(s)) return s.replace(/\s+/g, '');
    }
    if (gameId === 'apex') {
      if (/被动/.test(s)) return '被动';
      if (/战术/.test(s)) return 'Q';
      if (/绝招|终极/.test(s)) return 'Z';
      if (/特性/.test(s)) return '特性';
    }
    if (gameId === 'delta-force') {
      if (/战术装备/.test(s)) return 'X';
      if (/道具\s*1/.test(s)) return 'V';
      if (/道具\s*2/.test(s)) return 'G';
      if (/特长/.test(s)) return '特长';
    }
    if (gameId === 'deadlock') {
      const m = /(\d)/.exec(s);
      if (m) return m[1];
      if (/武器/.test(s)) return '武器';
    }
    return s || String(index + 1);
  }

  function formatSkillHeading(ability, gameId, index) {
    const prefix = skillKeyPrefix(ability, gameId, index);
    return prefix + '-' + ability.name;
  }

  // Keep skill descriptions crisp and scannable (strip secondary patch/upgrade walls of text)
  function conciseSkillDesc(raw) {
    let text = String(raw || '').trim();
    if (!text) return '';
    text = text
      .replace(/升级效果[：:][\s\S]*$/g, '')
      .replace(/（冷却[^）]*）/g, '')
      .replace(/^(?:第\s*\d+\s*赛季|S\d+)[^：:]*[：:]\s*/g, '')
      .replace(/（(?:S\d+|第\s*\d+\s*赛季|13\.\d+|骨折状态|溢出伤害|受击、开火)[^）]*）/g, '')
      .replace(/[；;]\s*(?:烽火地带中|另具「)[\s\S]*$/g, '。')
      .replace(/\s*此道具可在【购买阶段】回收。?/g, '')
      .replace(/\s+/g, ' ')
      .replace(/([。！？；，])\s+/g, '$1')
      .trim();
    if (text.length <= 78) return text;
    const sentences = text.split(/(?<=[。！？])/).filter(Boolean);
    let acc = '';
    for (const s of sentences) {
      if (!acc) {
        acc = s;
      } else if ((acc + s).length <= 82) {
        acc += s;
      } else {
        break;
      }
    }
    if (acc.length > 90) {
      const clauses = acc.split(/(?<=[；，])/).filter(Boolean);
      let shortAcc = '';
      for (const c of clauses) {
        if (!shortAcc || (shortAcc + c).length <= 82) shortAcc += c;
        else break;
      }
      if (shortAcc) acc = shortAcc.replace(/[；，]$/, '。');
    }
    return acc;
  }

  function fallbackSkillSvg(ability, role) {
    const slot = String(ability?.slot || '');
    if (/武器/.test(slot)) {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M3 14h13l3-3h2v3l-2 2h-4l-2 3h-3l1-3H6l-3 2v-4Z"/><path d="M7 14v-3h6v3"/><line x1="16" y1="9" x2="19" y2="9"/></svg>';
    }
    if (role === 'recon' || role === 'initiator') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></svg>';
    }
    if (role === 'support') {
      return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5V4Z"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg>';
  }

  function renderFilters(words) {
    const gameHost = $('#heroGames');
    const roleHost = $('#heroRoles');
    if (!gameHost || !roleHost) return;

    const queryScoped = entries.filter(e => matchesQuery(e, words));
    const gameButtons = [
      { id: 'all', name: '全部游戏', count: queryScoped.length },
      ...games.map(g => ({
        id: g.id,
        name: g.name,
        count: queryScoped.filter(e => e.gameId === g.id).length
      }))
    ];
    gameHost.innerHTML = gameButtons.map(item =>
      '<button type="button" data-hero-game="' + escapeHtml(item.id) + '" aria-pressed="' + (gameFilter === item.id) + '">' +
      '<span>' + escapeHtml(item.name) + '</span><small>' + item.count + '</small></button>'
    ).join('');

    const gameScoped = gameFilter === 'all' ? queryScoped : queryScoped.filter(e => e.gameId === gameFilter);
    let roleDefs;
    if (gameFilter === 'all') {
      roleDefs = CROSS_GAME_ROLES.map(r => ({
        id: r.id,
        label: r.label,
        count: r.id === 'all' ? gameScoped.length : gameScoped.filter(e => r.match(e.role)).length
      }));
    } else {
      const g = gameMap.get(gameFilter);
      roleDefs = [
        { id: 'all', label: '全部定位', count: gameScoped.length },
        ...(g?.roles || []).map(r => ({
          id: r.id,
          label: r.label,
          count: gameScoped.filter(e => e.role === r.id).length
        }))
      ];
    }

    roleHost.innerHTML = roleDefs.map(r =>
      '<button type="button" data-hero-role="' + escapeHtml(r.id) + '" aria-pressed="' + (roleFilter === r.id) + '">' +
      '<span>' + escapeHtml(r.label) + '</span><small>' + r.count + '</small></button>'
    ).join('');
  }

  function renderPortrait(entry, className) {
    const src = safeUrl(entry.portrait);
    const fallbackLabel = escapeHtml((entry.name || entry.originalName || '?').slice(0, 2));
    return '<div class="' + className + '">' +
      (src
        ? '<img src="' + escapeHtml(src) + '" alt="' + escapeHtml(entry.name) + '" loading="lazy" decoding="async" data-hero-img>'
        : '<span class="hero-portrait-fallback">' + fallbackLabel + '</span>') +
      '</div>';
  }

  // Minimalist Roster Card: ONLY Portrait + Name + Short Role Badge + English Callsign
  function renderCard(entry) {
    const shortRole = String(entry.roleLabel || entry.role).split('·')[0].split('/')[0].trim();
    const isActive = entry.id === activeEntryId;
    return '<article class="hero-card">' +
      '<a class="hero-card-link' + (isActive ? ' is-active' : '') + '" data-hero-entry="' + escapeHtml(entry.id) + '" href="' + escapeHtml(hash(entry.id)) +
      '"' + (isActive ? ' aria-current="true"' : '') + ' aria-label="查看 ' + escapeHtml(entry.name) + ' 技能">' +
      renderPortrait(entry, 'hero-portrait-frame') +
      '<div class="hero-card-body">' +
        '<div class="hero-card-heading">' +
          '<h3 class="hero-card-name">' + escapeHtml(entry.name) + '</h3>' +
          '<span class="hero-role-badge">' + escapeHtml(shortRole) + '</span>' +
        '</div>' +
        (entry.originalName && entry.originalName !== entry.name
          ? '<span class="hero-card-en" lang="en">' + escapeHtml(entry.originalName) + '</span>'
          : '') +
      '</div></a></article>';
  }

  function resolveVideoEmbed(video) {
    if (!video) return null;
    const rawUrl = safeUrl(video.url);
    const rawEmbed = safeUrl(video.embedUrl);
    const clipCandidate = rawEmbed || rawUrl;
    if (video.kind === 'official_clip' || (clipCandidate && /\.(mp4|webm)(\?|$)/i.test(clipCandidate))) {
      const src = clipCandidate;
      if (!src) return null;
      return {
        kind: 'video',
        platform: '官方短片',
        src,
        watchUrl: rawUrl || src,
        poster: safeUrl(video.poster),
        title: video.title || '官方演示短片'
      };
    }
    const biliMatch = /bilibili\.com\/video\/(BV[A-Za-z0-9]{10})/i.exec(rawUrl || '') ||
      /bvid=(BV[A-Za-z0-9]{10})/i.exec(rawEmbed || '');
    if (video.kind === 'bilibili' || biliMatch) {
      const bvid = video.bvid || biliMatch?.[1];
      if (!bvid) return null;
      return {
        kind: 'iframe',
        platform: '哔哩哔哩',
        src: 'https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(bvid) + '&page=1&high_quality=1&danmaku=0&autoplay=0',
        autoplaySrc: 'https://player.bilibili.com/player.html?bvid=' + encodeURIComponent(bvid) + '&page=1&high_quality=1&danmaku=0&autoplay=1',
        watchUrl: rawUrl || ('https://www.bilibili.com/video/' + encodeURIComponent(bvid) + '/'),
        poster: safeUrl(video.poster),
        title: video.title || '实机参考视频'
      };
    }
    const ytMatch = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube(?:-nocookie)?\.com\/embed\/)([A-Za-z0-9_-]{11})/.exec(rawUrl || rawEmbed || '');
    if (video.kind === 'youtube' || ytMatch) {
      const ytId = video.ytId || ytMatch?.[1];
      if (!ytId) return null;
      return {
        kind: 'iframe',
        platform: 'YouTube',
        src: 'https://www.youtube.com/embed/' + encodeURIComponent(ytId) + '?mute=1&playsinline=1&rel=0',
        autoplaySrc: 'https://www.youtube.com/embed/' + encodeURIComponent(ytId) + '?autoplay=1&mute=1&playsinline=1&rel=0',
        watchUrl: rawUrl || ('https://www.youtube.com/watch?v=' + encodeURIComponent(ytId)),
        poster: safeUrl(video.poster) || ('https://i.ytimg.com/vi/' + encodeURIComponent(ytId) + '/hqdefault.jpg'),
        title: video.title || '实机参考视频'
      };
    }
    if (rawUrl) {
      return {
        kind: 'link',
        platform: '外部视频',
        src: '',
        watchUrl: rawUrl,
        poster: safeUrl(video.poster),
        title: video.title || '参考视频'
      };
    }
    return null;
  }

  function formatSeconds(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function buildCustomVideoMarkup(src, poster) {
    const speedLabel = preferredSpeed === 1 ? '倍速' : preferredSpeed + 'x';
    return '<div class="hero-custom-player">' +
      '<video src="' + escapeHtml(src) + '"' + (poster ? ' poster="' + escapeHtml(poster) + '"' : '') +
      ' autoplay loop playsinline preload="metadata"' + (preferredMuted ? ' muted' : '') + '></video>' +
      '<div class="hero-player-hud">' +
        '<div class="hero-player-progress" role="slider" aria-label="播放进度" tabindex="0">' +
          '<div class="hero-player-progress-fill"></div>' +
        '</div>' +
        '<div class="hero-player-controls-row">' +
          '<div class="hero-player-left">' +
            '<button type="button" class="hero-hud-btn" data-hud-action="play" aria-label="播放或暂停">' +
              '<svg viewBox="0 0 24 24" data-hud-icon="play"><path d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>' +
            '</button>' +
            '<button type="button" class="hero-hud-btn" data-hud-action="mute" aria-label="静音切换">' +
              (preferredMuted
                ? '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5zm11 4-6 6m0-6 6 6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>'
                : '<svg viewBox="0 0 24 24"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>') +
            '</button>' +
            '<span class="hero-hud-time" data-hud-time>00:00 / 00:00</span>' +
          '</div>' +
          '<div class="hero-player-right">' +
            '<span class="hero-hud-pill hero-hud-pill-static" data-hud-quality>HD</span>' +
            '<button type="button" class="hero-hud-pill" data-hud-action="speed" aria-label="切换播放倍速">' + escapeHtml(speedLabel) + '</button>' +
            '<button type="button" class="hero-hud-btn" data-hud-action="pip" title="画中画" aria-label="画中画">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="1.5"/><rect x="12" y="11" width="7" height="6" fill="currentColor"/></svg>' +
            '</button>' +
            '<button type="button" class="hero-hud-btn" data-hud-action="wide" title="宽屏视图" aria-label="宽屏视图">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="6" width="18" height="12" rx="1.5"/></svg>' +
            '</button>' +
            '<button type="button" class="hero-hud-btn" data-hud-action="fullscreen" title="全屏" aria-label="全屏">' +
              '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function wireCustomPlayer(container) {
    const player = container?.querySelector('.hero-custom-player');
    const video = player?.querySelector('video');
    if (!player || !video) return;

    video.muted = preferredMuted;
    video.playbackRate = preferredSpeed;

    const fill = player.querySelector('.hero-player-progress-fill');
    const progress = player.querySelector('.hero-player-progress');
    const timeEl = player.querySelector('[data-hud-time]');
    const playIconHost = player.querySelector('[data-hud-action="play"]');
    const muteBtn = player.querySelector('[data-hud-action="mute"]');
    const qualityEl = player.querySelector('[data-hud-quality]');
    const speedBtn = player.querySelector('[data-hud-action="speed"]');

    const syncPlayIcon = () => {
      if (!playIconHost) return;
      playIconHost.innerHTML = video.paused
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
      if (qualityEl && video.videoHeight) {
        qualityEl.textContent = video.videoHeight <= 540 ? '480P' : video.videoHeight <= 760 ? '720P' : '1080P';
      }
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
      const btn = e.target.closest('[data-hud-action]');
      if (!btn) return;
      const action = btn.dataset.hudAction;
      if (action === 'play') {
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (action === 'mute') {
        video.muted = !video.muted;
        preferredMuted = video.muted;
        syncMuteIcon();
      } else if (action === 'speed') {
        const nextIdx = (SPEED_STEPS.indexOf(preferredSpeed) + 1) % SPEED_STEPS.length;
        preferredSpeed = SPEED_STEPS[nextIdx];
        video.playbackRate = preferredSpeed;
        if (speedBtn) speedBtn.textContent = preferredSpeed === 1 ? '倍速' : preferredSpeed + 'x';
      } else if (action === 'pip') {
        if (document.pictureInPictureElement) document.exitPictureInPicture?.().catch(() => {});
        else video.requestPictureInPicture?.().catch(() => {});
      } else if (action === 'wide') {
        player.closest('.hero-abilities-stage')?.classList.toggle('is-wide-stage');
      } else if (action === 'fullscreen') {
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
        else (player.requestFullscreen || video.requestFullscreen)?.call(player)?.catch?.(() => {});
      }
    });

    video.play().catch(() => { syncPlayIcon(); });
  }

  function renderVideoCard(video, index, hero) {
    const resolved = resolveVideoEmbed(video);
    if (!resolved) return '';
    const title = video.title || (hero.name + ' 实机参考视频');
    const poster = resolved.poster || safeUrl(hero.portrait);
    const playable = resolved.kind === 'iframe' || resolved.kind === 'video';
    return '<article class="hero-video-card">' +
      '<div class="hero-video-stage" id="hero-video-stage-' + escapeHtml(hero.id + '-' + index) + '">' +
        (playable
          ? '<button type="button" class="hero-video-poster" data-hero-video-play="' + index +
            '" data-hero-id="' + escapeHtml(hero.id) + '" aria-label="播放：' + escapeHtml(title) + '">' +
            (poster ? '<img src="' + escapeHtml(poster) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-hero-poster-img>' : '') +
            '<span class="hero-video-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>播放</span>' +
          '</button>'
          : '<a class="hero-video-poster" href="' + escapeHtml(resolved.watchUrl) + '" target="_blank" rel="noopener noreferrer">' +
            (poster ? '<img src="' + escapeHtml(poster) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-hero-poster-img>' : '') +
            '<span class="hero-video-play">观看 ↗</span></a>') +
      '</div>' +
      '<div class="hero-video-meta">' +
        '<span class="hero-video-title" title="' + escapeHtml(title) + '">' + escapeHtml(title) + '</span>' +
        '<a href="' + escapeHtml(resolved.watchUrl) + '" target="_blank" rel="noopener noreferrer">原片 ↗</a>' +
      '</div>' +
    '</article>';
  }

  function renderSkillVideo(ability) {
    const clip = safeUrl(ability?.videoUrl);
    return clip ? buildCustomVideoMarkup(clip, '')
      : '<span class="hero-video-status">该技能的演示待补充</span>';
  }

  function skillSourceLink(ability) {
    const url = safeUrl(ability?.videoSourceUrl);
    return url ? '<a class="hero-action-btn" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">查看「' +
      escapeHtml(ability.name) + '」演示原片 ↗</a>' : '';
  }

  function detail(entry, skillIdx = 0) {
    const { primary: abilities } = partitionAbilities(entry);
    const safeIdx = Math.max(0, Math.min(skillIdx, Math.max(0, abilities.length - 1)));
    const activeAb = abilities[safeIdx] || { slot: '技能', name: entry.name, description: '' };
    const perks = entry.perks || [];
    const videos = entry.videos || [];
    const sourceUrl = safeUrl(entry.sourceUrl);
    const portraitSrc = safeUrl(entry.portrait);

    const sameGame = entries.filter(e => e.gameId === entry.gameId);
    const pos = sameGame.findIndex(e => e.id === entry.id);
    const prevHero = pos > 0 ? sameGame[pos - 1] : sameGame[sameGame.length - 1];
    const nextHero = pos >= 0 && pos < sameGame.length - 1 ? sameGame[pos + 1] : sameGame[0];

    return '<div class="hero-page-topbar">' +
        '<a class="hero-back-link" href="' + escapeHtml(hash('')) + '" data-hero-back>✕ 收起详情</a>' +
        '<div class="hero-topbar-nav">' +
          (sameGame.length > 1 && prevHero
            ? '<a class="hero-sibling-link" href="' + escapeHtml(hash(prevHero.id)) + '" data-hero-entry="' + escapeHtml(prevHero.id) + '">‹ ' + escapeHtml(prevHero.name) + '</a>'
            : '') +
          (sameGame.length > 1 && nextHero
            ? '<a class="hero-sibling-link" href="' + escapeHtml(hash(nextHero.id)) + '" data-hero-entry="' + escapeHtml(nextHero.id) + '">' + escapeHtml(nextHero.name) + ' ›</a>'
            : '') +
          (sourceUrl ? '<a class="hero-action-btn" href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">官方页 ↗</a>' : '') +
        '</div>' +
      '</div>' +

      '<div class="hero-dossier-banner">' +
        '<div class="hero-dossier-portrait">' +
          (portraitSrc
            ? '<img src="' + escapeHtml(portraitSrc) + '" alt="' + escapeHtml(entry.name) + '" decoding="async" data-hero-img>'
            : '<span class="hero-portrait-fallback">' + escapeHtml(entry.name.slice(0, 2)) + '</span>') +
        '</div>' +
        '<div class="hero-dossier-copy">' +
          '<div class="hero-dossier-meta-line">' +
            '<span class="hero-dossier-role-tag">' + escapeHtml(entry.roleLabel || entry.role) + '</span>' +
            '<span>' + escapeHtml(entry.game) + '</span>' +
          '</div>' +
          '<div class="hero-dossier-title-row">' +
            '<h2 id="heroDetailHeading" tabindex="-1">' + escapeHtml(entry.name) + '</h2>' +
            (entry.originalName && entry.originalName !== entry.name
              ? '<span class="hero-dossier-callsign" lang="en">' + escapeHtml(entry.originalName) + '</span>'
              : '') +
          '</div>' +
        '</div>' +
      '</div>' +

      '<section class="hero-abilities-stage" aria-label="专属技能">' +
        '<span class="hero-bp-mark hero-bp-dots-quad" aria-hidden="true"></span>' +
        '<span class="hero-bp-mark hero-bp-dots-pair" aria-hidden="true"></span>' +
        '<span class="hero-bp-mark hero-bp-dash-right" aria-hidden="true"></span>' +
        '<span class="hero-bp-mark hero-bp-dash-bottom" aria-hidden="true"></span>' +
        '<span class="hero-fiducial-box" aria-hidden="true">' +
          '<svg viewBox="0 0 28 28"><line x1="0" y1="0" x2="28" y2="28" stroke="currentColor" stroke-opacity="0.22" stroke-width="1"/><rect x="12.5" y="12.5" width="3" height="3" fill="currentColor"/></svg>' +
        '</span>' +

        '<div class="hero-skill-info-col">' +
          '<h3 class="hero-stage-heading">专属技能</h3>' +
          '<div class="hero-skill-indented">' +
            '<div class="hero-skill-tabs-track">' +
              '<div class="hero-skill-tabs" role="tablist" aria-label="技能切换"' + (abilities.length >= 5 ? ' data-many="true"' : '') + '>' +
                abilities.map((ab, idx) => {
                  const iconUrl = safeUrl(ab.icon);
                  const selected = idx === safeIdx;
                  const label = formatSkillHeading(ab, entry.gameId, idx);
                  return '<button type="button" class="hero-skill-tab" role="tab" data-hero-skill-tab="' + idx +
                    '" aria-selected="' + selected + '" tabindex="' + (selected ? '0' : '-1') +
                    '" title="' + escapeHtml(label) + '" aria-label="' + escapeHtml(label) + '">' +
                    (iconUrl
                      ? '<img src="' + escapeHtml(iconUrl) + '" alt="" decoding="async" referrerpolicy="no-referrer" data-hero-ability-img>'
                      : fallbackSkillSvg(ab, entry.role)) +
                  '</button>';
                }).join('') +
              '</div>' +
            '</div>' +
            '<div class="hero-active-skill-copy" id="heroActiveSkillCopy" aria-live="polite">' +
              '<h4 class="hero-active-skill-title" id="heroActiveSkillTitle">' + escapeHtml(formatSkillHeading(activeAb, entry.gameId, safeIdx)) + '</h4>' +
              '<p class="hero-active-skill-desc" id="heroActiveSkillDesc">' + escapeHtml(conciseSkillDesc(activeAb.description)) + '</p>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="hero-skill-media-col">' +
          '<div class="hero-skill-video-frame">' +
            '<div class="hero-stage-viewport" id="heroStageViewport">' +
              renderSkillVideo(activeAb) +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>' +

      (perks.length
        ? '<section class="hero-blueprint-section" aria-label="天赋、威能与升级">' +
            '<details class="hero-perks-disclosure">' +
              '<summary>查看天赋 / 威能升级（' + perks.length + ' 项）</summary>' +
              '<div class="hero-perks-grid">' +
                perks.map(p =>
                  '<div class="hero-perk-card">' +
                    (p.tier ? '<span class="hero-perk-tier">' + escapeHtml(p.tier) + '</span>' : '') +
                    '<strong>' + escapeHtml(p.name) + '</strong>' +
                    '<p>' + escapeHtml(conciseSkillDesc(p.description)) + '</p>' +
                  '</div>'
                ).join('') +
              '</div>' +
            '</details>' +
          '</section>'
        : '') +

      (videos.length
        ? '<section class="hero-blueprint-section" aria-label="参考视频">' +
            '<details class="hero-perks-disclosure">' +
              '<summary>参考视频 · 完整实机原片（' + videos.length + '）</summary>' +
              '<div id="heroSkillSource">' + skillSourceLink(activeAb) + '</div>' +
              '<div class="hero-video-grid">' +
                videos.map((v, idx) => renderVideoCard(v, idx, entry)).join('') +
              '</div>' +
            '</details>' +
          '</section>'
        : '');
  }

  function selectSkill(entry, nextIdx) {
    const { primary: abilities } = partitionAbilities(entry);
    if (!abilities.length) return;
    activeSkillIndex = Math.max(0, Math.min(nextIdx, abilities.length - 1));
    const ab = abilities[activeSkillIndex];
    const detailRoot = $('#heroDetailView');
    if (!detailRoot) return;

    detailRoot.querySelectorAll('[data-hero-skill-tab]').forEach(btn => {
      const active = Number(btn.dataset.heroSkillTab) === activeSkillIndex;
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    });

    const copyHost = $('#heroActiveSkillCopy');
    if (copyHost) {
      copyHost.innerHTML =
        '<h4 class="hero-active-skill-title" id="heroActiveSkillTitle">' + escapeHtml(formatSkillHeading(ab, entry.gameId, activeSkillIndex)) + '</h4>' +
        '<p class="hero-active-skill-desc" id="heroActiveSkillDesc">' + escapeHtml(conciseSkillDesc(ab.description)) + '</p>';
    }

    const viewport = $('#heroStageViewport');
    const sourceHost = $('#heroSkillSource');
    if (sourceHost) sourceHost.innerHTML = skillSourceLink(ab);
    if (!viewport) return;

    stop(viewport);
    viewport.innerHTML = renderSkillVideo(ab);
    wireCustomPlayer(viewport);
  }

  function collapseDetailDrawer(immediate = false) {
    const drawer = $('#heroDetailDrawer');
    const detailView = $('#heroDetailView');
    if (openRaf && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(openRaf);
      openRaf = null;
    }
    if (closeTimer) {
      clearTimeout(closeTimer);
      closeTimer = null;
    }
    if (detailView) stop(detailView);
    renderedEntryId = '';
    if (!drawer) {
      if (detailView) detailView.innerHTML = '';
      return;
    }
    const finish = () => {
      if (activeEntryId) return;
      drawer.hidden = true;
      if (detailView) {
        detailView.classList?.remove('is-switching');
        detailView.innerHTML = '';
      }
    };
    if (immediate || drawer.hidden || prefersReducedMotion() || typeof setTimeout !== 'function') {
      drawer.classList?.remove('is-open');
      finish();
      return;
    }
    drawer.classList?.remove('is-open');
    const onEnd = e => {
      if (e.target !== drawer || e.propertyName !== 'grid-template-rows') return;
      drawer.removeEventListener('transitionend', onEnd);
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = null; }
      finish();
    };
    drawer.addEventListener?.('transitionend', onEnd);
    closeTimer = setTimeout(() => {
      drawer.removeEventListener?.('transitionend', onEnd);
      closeTimer = null;
      finish();
    }, 420);
  }

  function render() {
    const listView = $('#heroListView');
    const drawer = $('#heroDetailDrawer');
    const detailView = $('#heroDetailView');
    const activeHero = activeEntryId ? entryMap.get(activeEntryId) : null;

    document.body?.classList?.toggle('has-hero-detail', Boolean(activeHero));
    if (listView) listView.hidden = false;

    if (activeHero && detailView) {
      if (renderedEntryId !== activeHero.id) {
        if (closeTimer) {
          clearTimeout(closeTimer);
          closeTimer = null;
        }
        if (openRaf && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(openRaf);
          openRaf = null;
        }
        const wasOpen = Boolean(drawer && !drawer.hidden && drawer.classList?.contains('is-open'));
        stop(detailView);
        detailView.innerHTML = detail(activeHero, activeSkillIndex);
        renderedEntryId = activeHero.id;
        wireCustomPlayer(detailView.querySelector?.('#heroStageViewport'));

        if (drawer) {
          if (wasOpen) {
            detailView.classList?.remove('is-switching');
            void detailView.offsetWidth;
            detailView.classList?.add('is-switching');
          } else {
            detailView.classList?.remove('is-switching');
            drawer.hidden = false;
            drawer.classList?.remove('is-open');
            if (typeof requestAnimationFrame === 'function' && !prefersReducedMotion()) {
              openRaf = requestAnimationFrame(() => {
                openRaf = requestAnimationFrame(() => {
                  openRaf = null;
                  if (activeEntryId === activeHero.id) {
                    drawer.classList?.add('is-open');
                  }
                });
              });
            } else {
              drawer.classList?.add('is-open');
            }
          }
        }
      }
    } else if (renderedEntryId || (drawer && !drawer.hidden)) {
      collapseDetailDrawer(false);
    }

    const words = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    renderFilters(words);
    const filtered = entries.filter(e =>
      (gameFilter === 'all' || e.gameId === gameFilter) &&
      matchesRole(e) &&
      matchesQuery(e, words)
    );

    const host = $('#heroResults');
    if (!host) return;
    if (!filtered.length) {
      host.innerHTML = '<div class="heroes-empty"><h3>没有找到匹配的角色</h3><p>试试切换游戏、定位或更换关键词。</p></div>';
      return;
    }

    // When filtered to a single game, skip redundant game section title bar completely
    if (gameFilter !== 'all') {
      host.innerHTML = '<div class="hero-grid">' + filtered.map(renderCard).join('') + '</div>';
      return;
    }

    host.innerHTML = games.map(g => {
      const list = filtered.filter(e => e.gameId === g.id);
      if (!list.length) return '';
      return '<section class="hero-game-section" aria-labelledby="hero-game-' + escapeHtml(g.id) + '">' +
        '<div class="hero-game-header">' +
          '<h2 id="hero-game-' + escapeHtml(g.id) + '">' + escapeHtml(g.name) +
          ' <small>' + list.length + '</small></h2>' +
        '</div>' +
        '<div class="hero-grid">' + list.map(renderCard).join('') + '</div>' +
      '</section>';
    }).join('');
  }

  function stop(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('iframe, video').forEach(el => {
      if (el.tagName === 'VIDEO') {
        try { el.pause(); el.removeAttribute('src'); el.load(); } catch {}
      }
      el.remove();
    });
  }

  function closeViewer() {
    document.body?.classList?.remove('has-hero-detail');
    collapseDetailDrawer(true);
  }

  function openHeroEntry(id) {
    if (!entryMap.has(id)) return;
    if (activeEntryId === id) {
      scrollToDetailTop();
      return;
    }
    const prevId = activeEntryId;
    activeEntryId = id;
    activeSkillIndex = 0;
    const hero = entryMap.get(id);
    if (typeof setEntryTitle === 'function') setEntryTitle(hero.name + ' · ' + hero.game);
    if (prevId) history.replaceState(null, '', hash(id));
    else history.pushState(null, '', hash(id));
    render();
    scrollToDetailTop();
    $('#heroDetailHeading')?.focus?.({ preventScroll: true });
  }

  function closeHeroEntry() {
    if (!activeEntryId) return;
    const prev = activeEntryId;
    activeEntryId = '';
    activeSkillIndex = 0;
    if (typeof setEntryTitle === 'function') setEntryTitle('');
    history.pushState(null, '', hash(''));
    render();
    if (prev) {
      $('#heroesSection')?.querySelector?.('[data-hero-entry="' + CSS.escape(prev) + '"]')?.focus?.({ preventScroll: true });
    }
  }

  function bind() {
    const section = $('#heroesSection');
    if (!section) return;

    section.addEventListener('click', event => {
      const backLink = event.target.closest('[data-hero-back]');
      if (backLink) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        closeHeroEntry();
        return;
      }

      const cardLink = event.target.closest('[data-hero-entry]');
      if (cardLink) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openHeroEntry(cardLink.dataset.heroEntry);
        return;
      }

      const skillTab = event.target.closest('[data-hero-skill-tab]');
      if (skillTab) {
        const hero = entryMap.get(activeEntryId);
        if (hero) selectSkill(hero, Number(skillTab.dataset.heroSkillTab));
        return;
      }

      const playBtn = event.target.closest('[data-hero-video-play]');
      if (playBtn) {
        const hero = entryMap.get(playBtn.dataset.heroId);
        const idx = Number(playBtn.dataset.heroVideoPlay);
        const videoObj = hero?.videos?.[idx];
        const resolved = resolveVideoEmbed(videoObj);
        const stage = playBtn.closest('.hero-video-stage');
        if (!resolved || !stage) return;
        if (resolved.kind === 'iframe') {
          const frame = document.createElement('iframe');
          frame.src = resolved.autoplaySrc || resolved.src;
          frame.title = (videoObj.title || hero.name) + ' 参考视频';
          frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
          frame.allowFullscreen = true;
          frame.referrerPolicy = 'strict-origin-when-cross-origin';
          stage.replaceChildren(frame);
        } else if (resolved.kind === 'video') {
          const vid = document.createElement('video');
          vid.controls = true;
          vid.autoplay = true;
          vid.playsInline = true;
          vid.src = resolved.src;
          if (resolved.poster) vid.poster = resolved.poster;
          stage.replaceChildren(vid);
        }
        return;
      }

      const gameBtn = event.target.closest('[data-hero-game]');
      if (gameBtn) {
        gameFilter = gameBtn.dataset.heroGame;
        roleFilter = validRoleForState(roleFilter);
        syncFilterRoute();
        render();
        return;
      }

      const roleBtn = event.target.closest('[data-hero-role]');
      if (roleBtn) {
        roleFilter = roleBtn.dataset.heroRole;
        syncFilterRoute();
        render();
        return;
      }
    });

    document.addEventListener?.('keydown', event => {
      if (event.key !== 'Escape' || !activeEntryId || section.hidden) return;
      if (document.querySelector?.('dialog[open]')) return;
      event.preventDefault();
      closeHeroEntry();
    });

    section.addEventListener('keydown', event => {
      const tab = event.target.closest('[data-hero-skill-tab]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const hero = entryMap.get(activeEntryId);
      const { primary: abilities } = hero ? partitionAbilities(hero) : { primary: [] };
      if (!abilities.length) return;
      event.preventDefault();
      const len = abilities.length;
      const cur = Number(tab.dataset.heroSkillTab);
      const next = event.key === 'Home' ? 0
        : event.key === 'End' ? len - 1
        : (cur + (event.key === 'ArrowLeft' ? -1 : 1) + len) % len;
      selectSkill(hero, next);
      section.querySelector('[data-hero-skill-tab="' + next + '"]')?.focus();
    });

    section.addEventListener('error', event => {
      const img = event.target;
      if (img.tagName !== 'IMG') return;
      if (img.hasAttribute('data-hero-ability-img')) {
        const btn = img.closest('.hero-skill-tab');
        const hero = entryMap.get(activeEntryId);
        const ab = hero?.abilities?.[Number(btn?.dataset.heroSkillTab || 0)];
        img.remove();
        if (btn && !btn.querySelector('svg')) {
          btn.insertAdjacentHTML('beforeend', fallbackSkillSvg(ab, hero?.role));
        }
      } else if (img.hasAttribute('data-hero-poster-img')) {
        img.remove();
      } else if (img.hasAttribute('data-hero-img')) {
        const frame = img.closest('.hero-portrait-frame, .hero-dossier-portrait');
        const label = (img.alt || '?').slice(0, 2);
        img.remove();
        if (frame && !frame.querySelector('.hero-portrait-fallback')) {
          const span = document.createElement('span');
          span.className = 'hero-portrait-fallback';
          span.textContent = label;
          frame.prepend(span);
        }
      }
    }, true);
  }

  return {
    setData,
    readRoute,
    focusRoute,
    clearEntry,
    closeViewer,
    hash,
    reset,
    render,
    detail,
    bind,
    stop,
    formatSkillHeading,
    partitionAbilities,
    count: () => entries.length,
    gameCount: () => games.length,
    find: id => entryMap.get(id)
  };
})();
