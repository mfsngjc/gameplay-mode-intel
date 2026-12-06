(() => {
  const base = new URL('../../', location.href);
  const root = document.querySelector('#preview');
  const layout = document.body.dataset.layout;
  const isEditorial = layout === 'editorial';
  const layouts = [
    ['wiki', 'index.html', 'Wiki 目录'],
    ['editorial', 'editorial.html', '图文索引'],
    ['table', 'table.html', '筛选表格']
  ];
  const sections = [
    ['modes', '玩法模式'], ['games', '游戏图鉴'], ['maps', '地图'],
    ['items', '主题道具'], ['skins', '武器外观'], ['ugc', 'UGC 榜单']
  ];
  const gameplay = new Map([
    ['br', 'BR（大逃杀）'], ['warfare', '大战场'], ['bomb', '爆破模式'],
    ['extraction', '搜打撤'], ['pve', 'PVE'], ['casual', '其他（休闲）']
  ]);
  const contentKinds = new Map([['', '全部资料'], ['mode', '模式案例'], ['update', '基础更新'], ['ltm', '限时模式']]);
  const recordViews = new Map([['text', '图文'], ['large', '大图']]);
  const themes = new Map([['day', '白天'], ['night', '夜间']]);
  const themePreference = 'gameplay-archive-preview-theme';
  const updateTags = {
    map_poi: '地图与 POI', map_interactable: '地图交互物', equipment: '道具与装备',
    traversal: '移动与转点', economy_loot: '资源与经济', revive_teamplay: '救援与返场',
    combat_rules: '战斗规则', in_match_usability: '局内操作与信息'
  };
  const preferred = [
    'fortnite-override-2026', 'apex-control-2022', 'pubg-intense-br-2023',
    'fortnite-reload-2024', 'free-fire-zombie-hunt-2024', 'apex-ascended-hunt-2026',
    'delta-force-ace-hunt-2026', 'pubgm-mirror-world-2021'
  ];
  const perPage = 12;
  let page = 1;
  let records = [];
  let resultRows = [];
  let recentRows = [];
  let currentTrigger;
  let pressedOnBackdrop = false;
  const urlState = new URLSearchParams(location.search);
  let recordView = recordViews.has(urlState.get('view')) ? urlState.get('view') : 'text';
  let theme = isEditorial ? readTheme() : 'day';
  if (isEditorial) document.body.dataset.theme = theme;
  const text = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const fmt = value => value.toLocaleString('zh-CN');
  const options = (all, pairs) => '<option value="">' + text(all) + '</option>' +
    Array.from(pairs, ([value, label]) => '<option value="' + text(value) + '">' + text(label) + '</option>').join('');
  const mainUrl = (section = 'modes', search = '') => new URL('index.html#' + section + search, base).href;
  const categoryNames = record => record.categories.map(category => gameplay.get(category)).join(' / ');
  const kindName = record => record.isUpdate ? '基础更新' : record.isLtm ? '限时模式' : '模式案例';
  const matchesKind = (record, kind) => !kind || (kind === 'update' ? record.isUpdate :
    !record.isUpdate && (kind !== 'ltm' || record.isLtm));

  const sectionLinks = sections.map(([id, label]) => id === 'modes'
    ? '<a href="#main" aria-current="page">' + label + '</a>'
    : '<a href="' + mainUrl(id) + '">' + label + '</a>').join('');
  root.innerHTML = [
    '<a class="skip" href="#main">跳到资料内容</a>',
    '<header class="masthead"><div class="shell masthead-inner">',
    '<a class="brand" href="' + mainUrl() + '"><img src="../../assets/favicon.png" alt="" width="27" height="27"><span>射击游戏图鉴</span></a>',
    '<nav class="site-nav" aria-label="站点栏目">' + sectionLinks + '</nav>',
    '<label class="search"><span class="search-icon" aria-hidden="true"></span><span class="sr-only">搜索玩法资料</span>',
    '<input type="search" name="q" form="filters" placeholder="搜索玩法、游戏…" autocomplete="off"><kbd aria-hidden="true">/</kbd></label>',
    '</div></header>',
    '<div class="compare"><div class="shell compare-inner"><span>排版预览</span>',
    '<nav aria-label="切换预览方案">' + layouts.map(([id, path, label]) =>
      '<a data-preview-link="' + id + '" href="./' + path + '"' + (id === layout ? ' aria-current="page"' : '') + '>' + label + '</a>').join('') + '</nav>',
    isEditorial ? '<div class="theme-control" role="group" aria-label="配色">' + [...themes].map(([id, label]) =>
      '<button type="button" data-theme-choice="' + id + '" aria-pressed="' + (id === theme) + '">' + label + '</button>').join('') + '</div>' : '',
    '<a class="original" href="' + mainUrl() + '">原站 <span aria-hidden="true">↗</span></a></div></div>',
    '<main id="main" class="shell page" tabindex="-1">',
    '<aside class="wiki-nav" aria-label="资料目录和核心玩法">',
    '<section class="directory-group"><h2 class="wiki-nav-title" id="directory-title">资料目录</h2>',
    '<nav id="kind-nav" aria-labelledby="directory-title"></nav></section>',
    '<section class="directory-group"><h2 class="wiki-nav-title" id="category-title">核心玩法</h2>',
    '<nav id="category-nav" aria-labelledby="category-title"></nav></section>',
    '<section class="directory-group wiki-site-links"><h2 class="wiki-nav-title">站点栏目</h2>',
    '<nav aria-label="站点栏目">' + sectionLinks + '</nav></section></aside>',
    '<section class="intro" aria-labelledby="page-title"><div><h1 id="page-title">玩法模式</h1>',
    '<p>查阅射击游戏的模式规则与基础局内体验更新。</p></div><div class="intro-meta"><p class="metrics" id="metrics"></p>',
    isEditorial ? '<a class="compact-updates" href="#recent-title">近期基础更新 <span aria-hidden="true">↓</span></a>' : '',
    '</div></section>',
    '<form class="filters" id="filters" aria-label="筛选玩法资料">',
    '<label>游戏<select name="game" disabled><option>全部游戏</option></select></label>',
    '<label class="filter-category">核心玩法<select name="category" disabled>' + options('全部玩法', gameplay) + '</select></label>',
    '<label class="filter-kind">资料类型<select name="kind" disabled>' + options('全部资料', [...contentKinds].slice(1)) +
    '</select></label>',
    isEditorial ? '<label class="filter-search"><span>搜索</span><span class="search"><span class="search-icon" aria-hidden="true"></span>' +
      '<input id="filter-search" type="search" placeholder="搜索玩法、游戏、标签…" autocomplete="off" disabled></span></label>' : '',
    '<button type="reset" class="reset" disabled>清除筛选</button></form>',
    '<section class="results" aria-labelledby="results-title"><header class="results-heading"><div><h2 id="results-title" tabindex="-1">资料索引</h2>',
    '<span id="result-count" role="status" aria-live="polite">正在读取资料</span></div><div class="result-controls">',
    '<label class="order"><span>排序</span><select name="sort" form="filters" disabled><option value="">推荐浏览</option>',
    '<option value="recent">日期从新到旧</option><option value="old">日期从旧到新</option><option value="name">按名称</option>',
    '</select></label>',
    isEditorial ? '<div class="record-view" role="group" aria-label="资料显示方式">' + [...recordViews].map(([id, label]) =>
      '<button type="button" data-record-view="' + id + '" aria-pressed="' + (id === recordView) + '" disabled>' + label + '</button>').join('') + '</div>' : '',
    '</div></header><div id="results"></div>',
    '<nav class="pagination" aria-label="结果分页" hidden><button type="button" data-page="-1">上一页</button>',
    '<span id="page-status"></span><button type="button" data-page="1">下一页</button></nav></section>',
    '<aside class="wiki-recent" aria-labelledby="recent-title"><h2 id="recent-title">近期基础更新</h2><div id="recent"></div>',
    '<button type="button" class="view-updates" data-kind="update" data-recent="true">查看更新索引 <span aria-hidden="true">→</span></button></aside></main>',
    '<dialog id="detail" aria-labelledby="detail-title"><div class="dialog-inner">',
    '<form method="dialog" class="close-form"><button aria-label="关闭详情">关闭 <span aria-hidden="true">×</span></button></form>',
    '<div id="detail-body"></div></div></dialog>'
  ].join('');

  const form = document.querySelector('#filters');
  const field = name => form.elements.namedItem(name);
  const filterSearch = document.querySelector('#filter-search');
  const results = document.querySelector('#results');
  const viewButtons = [...root.querySelectorAll('[data-record-view]')];
  const themeButtons = [...root.querySelectorAll('[data-theme-choice]')];
  const pagination = document.querySelector('.pagination');
  const dialog = document.querySelector('#detail');
  const categoryKeys = [...gameplay.keys()];
  const hasDate = value => /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(value || '');
  const localCover = value => typeof value === 'string' && /^assets\/(?:modes|mode-official|core-updates)\/[\w.-]+$/i.test(value)
    ? new URL(value, base).href : '';
  const officialLink = value => /^https?:\/\//i.test(value || '') ? value : '';

  function readTheme() {
    const requested = urlState.get('theme');
    if (themes.has(requested)) return requested;
    try {
      const saved = localStorage.getItem(themePreference);
      if (themes.has(saved)) return saved;
    } catch {
      // File URLs can deny access to storage.
    }
    return 'day';
  }

  function selectTheme(nextTheme) {
    theme = nextTheme;
    document.body.dataset.theme = theme;
    for (const button of themeButtons) button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    try { localStorage.setItem(themePreference, theme); } catch { /* The open preview still switches. */ }
    if (records.length) syncNavigation(readFilters());
  }

  function normalize(entry, isUpdate, rank) {
    const hasEffectiveDate = ['scheduled', 'confirmed'].includes(entry.effectiveDateStatus) && entry.effectiveDate;
    const scheduled = entry.launchDateStatus === 'scheduled' && entry.scheduledLaunchDate;
    const rawDate = isUpdate
      ? (hasEffectiveDate ? entry.effectiveDate : entry.publishedDate)
      : scheduled || entry.launchDate || entry.date || entry.year;
    const date = hasDate(rawDate) ? rawDate : '';
    const dateLabel = isUpdate
      ? (hasEffectiveDate ? (entry.effectiveDateStatus === 'scheduled' ? '预定' : '生效') : '公告')
      : (scheduled ? '预定' : entry.launchDate ? '上线' : '');
    const title = isUpdate ? entry.title : entry.modeName;
    const summary = isUpdate ? entry.after : entry.oneLineRule;
    const categories = (entry.gameplayTypes || []).filter(id => gameplay.has(id));
    if (!categories.length) categories.push('casual');
    const tags = isUpdate ? (entry.categories || []).map(id => updateTags[id]).filter(Boolean) : (entry.type || []);
    const preferredRank = preferred.indexOf(entry.id);
    return {
      ...entry, isUpdate, title, summary, categories, tags, date, dateLabel, cover: localCover(entry.imageUrl),
      rank: preferredRank < 0 ? preferred.length + rank : preferredRank,
      search: [title, entry.game, summary, ...tags, ...categories.map(id => gameplay.get(id))]
        .join(' ').normalize('NFKC').toLocaleLowerCase('zh-CN')
    };
  }

  function dateMarkup(record, showLabel = true) {
    return record.date
      ? '<time datetime="' + text(record.date) + '">' + text(record.date.replaceAll('-', '.')) + '</time>' +
        (showLabel && record.dateLabel ? '<span class="date-context">' + text(record.dateLabel) + '</span>' : '')
      : '<span>日期待核实</span>';
  }

  // Group announcements by game and publication day. Effective dates belong to each change.
  function groupUpdates(entries) {
    if (!isEditorial) return entries;
    const groups = new Map();
    const rows = [];
    for (const entry of entries) {
      if (!entry.isUpdate || !hasDate(entry.publishedDate) || entry.publishedDate.length !== 10) {
        rows.push(entry);
        continue;
      }
      const groupKey = entry.publishedDate + ':' + entry.game;
      if (!groups.has(groupKey)) {
        const group = { groupKey, members: [] };
        groups.set(groupKey, group);
        rows.push(group);
      }
      groups.get(groupKey).members.push(entry);
    }
    return rows.map(row => {
      if (!row.members) return row;
      const [first] = row.members;
      if (row.members.length === 1) return first;
      return {
        ...row, isUpdate: true, game: first.game, publishedDate: first.publishedDate,
        date: first.publishedDate, dateLabel: '公告', rank: first.rank,
        title: first.game + ' · ' + row.members.length + ' 项基础更新',
        summary: row.members.map(entry => entry.title).join('；'),
        categories: [...new Set(row.members.flatMap(entry => entry.categories))],
        tags: [...new Set(row.members.flatMap(entry => entry.tags))],
        cover: row.members.every(entry => entry.cover === first.cover) ? first.cover : ''
      };
    });
  }

  function coverMarkup(record, priority = false, card = false) {
    const fallback = record.members ? '同日公告' : '暂无本地封面';
    return '<span class="cover' + (record.cover ? ' with-image' : '') + '"><span aria-hidden="true">' +
      text(record.game) + (card ? '<small>' + fallback + '</small>' : '') + '</span>' + (record.cover
        ? '<img src="' + text(record.cover) + '" alt=""' + (priority ? '' : ' loading="lazy"') + '>' : '') + '</span>';
  }

  function detailTarget(record, area = 'results') {
    return record.members
      ? ' data-update-group="' + text(record.groupKey) + '" data-group-area="' + area + '"'
      : ' data-entry="' + text(record.id) + '"';
  }

  function detailButton(record, area) {
    return '<button type="button" class="record-link"' + detailTarget(record, area) + '>' + text(record.title) + '</button>';
  }

  function rowMarkup(record) {
    return '<article class="record"' + (isEditorial ? ' data-detail-surface' : '') + '>' +
      '<div class="record-body"><div class="record-meta">' + (record.members ? '' : '<span>' + text(record.game) + '</span>') +
      '<span>' + text(categoryNames(record)) + '</span>' +
      (record.members ? '' : '<span class="record-kind">' + kindName(record) + '</span>') + '</div>' +
      '<h3>' + detailButton(record) + '</h3><p>' + text(record.summary) + '</p></div>' +
      '<div class="record-image">' + coverMarkup(record) + '</div>' +
      '<div class="record-date">' + dateMarkup(record) + '</div></article>';
  }

  function cardMarkup(record) {
    const tags = [...new Set(record.tags)].slice(0, 3);
    const imageScope = record.cover && record.imageScopeLabel;
    return '<article class="preview-card" data-detail-surface><div class="preview-card-media">' + coverMarkup(record, false, true) +
      (record.isLtm ? '<span class="preview-card-ltm" aria-label="限时模式">LTM</span>' : '') +
      '</div><div class="preview-card-content"><div class="record-meta"><span>' + text(categoryNames(record)) +
      '</span>' + (record.members ? '' : '<span>' + text(record.game) + '</span>') +
      (record.isUpdate && !record.members ? '<span class="record-kind">基础更新</span>' : '') + '</div>' +
      '<h3>' + text(record.title) + '</h3>' +
      (imageScope ? '<p class="preview-card-caption">' + text(imageScope) + '</p>' : '') +
      '<p class="preview-card-summary">' + text(record.summary) + '</p>' +
      (tags.length ? '<ul class="preview-card-tags" aria-label="条目标签">' + tags.map(tag => '<li>' + text(tag) + '</li>').join('') + '</ul>' : '') +
      '<footer><div class="record-date">' + dateMarkup(record) + '</div>' +
      '<button type="button" class="record-link"' + detailTarget(record) +
      ' aria-label="查看详情：' + text(record.title) + '">查看详情 <span aria-hidden="true">↗</span></button></footer></div></article>';
  }

  function tableMarkup(visible) {
    const sort = field('sort').value;
    const dateOrder = sort === 'recent' ? 'descending' : sort === 'old' ? 'ascending' : 'none';
    return '<table class="record-table"><thead><tr><th scope="col"' + (sort === 'name' ? ' aria-sort="ascending"' : '') + '>' +
      '<button type="button" data-sort="name">资料' + (sort === 'name' ? ' <span aria-hidden="true">↑</span>' : '') + '</button></th>' +
      '<th scope="col">游戏</th><th scope="col">核心玩法</th><th scope="col">资料类型</th>' +
      '<th scope="col" aria-sort="' + dateOrder + '"><button type="button" data-sort="' + (sort === 'recent' ? 'old' : 'recent') +
      '">记录日期 <span aria-hidden="true">' + (sort === 'old' ? '↑' : '↓') + '</span></button></th></tr></thead><tbody>' +
      visible.map(record => '<tr><th scope="row"><div class="table-entry">' + coverMarkup(record) +
        '<div><h3>' + detailButton(record) + '</h3><p>' + text(record.summary) + '</p>' +
        '<span class="table-mobile-meta">' + text(record.game) + ' · ' + text(categoryNames(record)) + ' · ' + kindName(record) +
        '</span></div></div></th><td>' + text(record.game) + '</td><td>' + text(categoryNames(record)) +
        '</td><td>' + kindName(record) + '</td><td><div class="record-date">' + dateMarkup(record) +
        '</div></td></tr>').join('') + '</tbody></table>';
  }

  function syncNavigation(active) {
    for (const button of document.querySelectorAll('.wiki-nav button')) {
      const selected = 'kind' in button.dataset ? active.kind === button.dataset.kind : active.category === button.dataset.category;
      button.setAttribute('aria-pressed', String(selected));
    }
    const params = new URLSearchParams(Object.entries(active).filter(([, value]) => value));
    const suffix = params.size ? '?' + params.toString() : '';
    if (isEditorial) {
      if (recordView !== 'text') params.set('view', recordView);
      params.set('theme', theme);
    }
    const editorialSuffix = params.size ? '?' + params.toString() : '';
    for (const link of document.querySelectorAll('[data-preview-link]')) {
      const path = link.getAttribute('href').split('?')[0];
      link.href = path + (link.dataset.previewLink === 'editorial' ? editorialSuffix : suffix);
    }
    if (location.protocol !== 'file:') history.replaceState(null, '', location.pathname + editorialSuffix + location.hash);
  }

  function readFilters() {
    return Object.fromEntries(['q', 'game', 'category', 'kind', 'sort'].map(name => [name, field(name).value.trim()]));
  }

  function syncSearchInputs(value) {
    const topSearch = field('q');
    if (topSearch.value !== value) topSearch.value = value;
    if (filterSearch && filterSearch.value !== value) filterSearch.value = value;
  }

  function render() {
    const active = readFilters();
    const tokens = active.q.normalize('NFKC').toLocaleLowerCase('zh-CN').split(/\s+/).filter(Boolean);
    const matches = records.filter(record =>
      (!active.game || record.game === active.game) &&
      (!active.category || record.categories.includes(active.category)) &&
      matchesKind(record, active.kind) &&
      tokens.every(token => record.search.includes(token))
    );
    const rows = groupUpdates(matches);
    if (active.sort === 'recent' || active.sort === 'old') {
      rows.sort((a, b) => Number(!a.date) - Number(!b.date) ||
        (active.sort === 'recent' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || a.rank - b.rank);
    } else if (active.sort === 'name') {
      rows.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
    }
    const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
    page = Math.min(Math.max(1, page), pageCount);
    const offset = (page - 1) * perPage;
    const visible = rows.slice(offset, offset + perPage);
    resultRows = visible;
    document.querySelector('#result-count').textContent = fmt(rows.length) + ' 条' +
      (rows.length === matches.length ? '' : ' · 含 ' + fmt(matches.length) + ' 项资料');
    if (layout === 'table' && visible.length) {
      results.innerHTML = tableMarkup(visible);
    } else if (isEditorial && recordView === 'large' && visible.length) {
      results.innerHTML = '<div class="preview-card-grid">' + visible.map(cardMarkup).join('') + '</div>';
    } else if (visible.length) {
      results.innerHTML = '<div class="record-list">' + visible.map(rowMarkup).join('') + '</div>';
    } else {
      results.innerHTML = '<p class="empty">没有符合当前筛选条件的资料。<button type="button" data-clear>清除筛选</button></p>';
    }
    pagination.hidden = pageCount <= 1;
    pagination.querySelector('[data-page="-1"]').disabled = page === 1;
    pagination.querySelector('[data-page="1"]').disabled = page === pageCount;
    document.querySelector('#page-status').textContent = '第 ' + page + ' / ' + pageCount + ' 页';
    for (const button of viewButtons) button.setAttribute('aria-pressed', String(button.dataset.recordView === recordView));
    syncNavigation(active);
  }

  function detailLinks(record) {
    const source = officialLink(record.sourceUrl);
    const originalEntry = mainUrl('modes', '?' + new URLSearchParams({ entry: record.id }));
    return '<footer><a href="' + text(originalEntry) + '">查看原站条目 <span aria-hidden="true">↗</span></a>' +
      (source ? '<a href="' + text(source) + '" target="_blank" rel="noopener noreferrer">官方来源 <span aria-hidden="true">↗</span></a>' : '') + '</footer>';
  }

  function openDetail(markup, trigger) {
    document.querySelector('#detail-body').innerHTML = markup;
    currentTrigger = trigger;
    dialog.showModal();
    dialog.scrollTop = 0;
  }

  function showUpdateGroup(group, trigger) {
    const changes = group.members.map(entry => '<section class="group-change"><h3>' + text(entry.title) +
      '</h3><div class="record-date">' + dateMarkup(entry) + '</div><p>' + text(entry.summary) + '</p>' +
      detailLinks(entry) + '</section>').join('');
    openDetail('<h2 id="detail-title">' + text(group.title) + '</h2><div class="record-date">' +
      dateMarkup(group) + '</div>' + changes, trigger);
  }

  function showDetail(record, trigger) {
    const fields = [
      [record.isUpdate ? '更新内容' : '玩法规则', record.summary],
      ...(record.isUpdate
        ? [['更新前', record.before], ['影响范围', [record.versionLabel, ...(record.affectedModes || []), ...(record.mapNames || [])].filter(Boolean).join(' · ')]]
        : [['机制变化', record.mechanicChange], ['节奏影响', record.tempoImpact]]),
      ['设计观察', record.designObservation],
      ['日期依据', record.isUpdate ? record.timingNote : record.launchNote],
      ['配图来源', record.cover ? record.imageSource : '']
    ].filter(([, value]) => value);
    openDetail('<p class="detail-meta">' + text(record.game) + ' · ' +
      text(categoryNames(record)) + ' · ' + kindName(record) + '</p><h2 id="detail-title">' + text(record.title) +
      '</h2><div class="record-date">' + dateMarkup(record) + '</div>' +
      (record.cover ? coverMarkup(record, true) : '') +
      fields.map(([label, value]) => '<section><h3>' + label + '</h3><p>' + text(value) + '</p></section>').join('') +
      detailLinks(record), trigger);
  }

  async function readJSON(path) {
    const response = await fetch(new URL('data/' + path, base));
    if (!response.ok) throw new Error(path + ': ' + response.status);
    return response.json();
  }

  async function readRecords() {
    if (location.protocol === 'file:') {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = './offline-data.js';
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
      const bytes = Uint8Array.from(atob(window.previewOfflineData), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).json();
    }
    const [modes, updates, itemArchive] = await Promise.all([
      readJSON('modes.json'), readJSON('core-updates.json'), readJSON('tactical-items.json')
    ]);
    const itemVersions = new Set(itemArchive.items.filter(entry => entry.publicationStatus === 'ready')
      .flatMap(entry => entry.coreUpdateIds || []));
    const visibleModes = modes.filter(entry => !entry.publicationStatus || entry.publicationStatus === 'ready');
    const visibleUpdates = updates.filter(entry => entry.publicationStatus === 'ready' && !itemVersions.has(entry.id));
    return [visibleModes, visibleUpdates];
  }

  async function init() {
    try {
      const [visibleModes, visibleUpdates] = await readRecords();
      records = [
        ...visibleModes.map((entry, i) => normalize(entry, false, i)),
        ...visibleUpdates.map((entry, i) => normalize(entry, true, visibleModes.length + i))
      ].sort((a, b) => a.rank - b.rank);
      const games = [...new Set(records.map(record => record.game))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
      field('game').innerHTML = options('全部游戏', games.map(game => [game, game]));
      const metrics = [[games.length, '款游戏'], [visibleModes.length, '个模式案例'], [visibleUpdates.length, '条基础更新']];
      document.querySelector('#metrics').innerHTML = metrics.map(([count, label]) =>
        '<span><strong>' + fmt(count) + '</strong> ' + label + '</span>').join('');
      document.querySelector('#kind-nav').innerHTML = [...contentKinds].map(([id, label]) =>
        '<button type="button" data-kind="' + id + '"><span>' + label + '</span><span class="count">' +
        fmt(records.filter(record => matchesKind(record, id)).length) + '</span></button>').join('');
      document.querySelector('#category-nav').innerHTML = [['', '全部玩法'], ...gameplay].map(([id, label]) =>
        '<button type="button" data-category="' + id + '"><span>' + label + '</span><span class="count">' +
        fmt(id ? records.filter(record => record.categories.includes(id)).length : records.length) + '</span></button>').join('');
      const recent = records.filter(record => record.isUpdate && record.publishedDate)
        .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
      recentRows = groupUpdates(recent).slice(0, 4);
      document.querySelector('#recent').innerHTML = recentRows.map(record => '<article' +
        (isEditorial ? ' data-detail-surface' : '') + '><div><time datetime="' +
        text(record.publishedDate) + '">' + text(record.publishedDate.replaceAll('-', '.')) + '</time><span>公告</span></div>' +
        detailButton(record, 'recent') + '<small class="recent-summary">' +
        text(record.members ? record.members[0].title : record.game) + '</small></article>').join('');
      for (const control of form.elements) {
        control.disabled = false;
        const value = urlState.get(control.name);
        if (value && (control.type === 'search' || [...(control.options || [])].some(option => option.value === value))) control.value = value;
      }
      syncSearchInputs(field('q').value);
      for (const button of viewButtons) button.disabled = false;
      render();
    } catch (error) {
      document.querySelector('#result-count').textContent = '资料读取失败';
      results.innerHTML = '<p class="empty">' + (location.protocol === 'file:'
        ? '离线资料无法读取。请在同一目录保留 offline-data.js，并使用新版浏览器打开。'
        : '请刷新页面重试。') + '</p>';
      console.error(error);
    }
  }

  form.addEventListener('submit', event => event.preventDefault());
  function applyFilterInput(event) {
    if (event.target.form !== form || !records.length || event.isComposing) return;
    if (event.target.type === 'search') syncSearchInputs(event.target.value);
    page = 1;
    render();
  }
  root.addEventListener('input', applyFilterInput);
  root.addEventListener('compositionend', applyFilterInput);
  form.addEventListener('reset', () => {
    page = 1;
    requestAnimationFrame(() => {
      syncSearchInputs(field('q').value);
      render();
    });
  });
  function actionFromClick(event) {
    const button = event.target.closest('button');
    if (button) return button;
    const surface = event.target.closest('[data-detail-surface]');
    if (!surface || event.target.closest('a, input, select, textarea, [contenteditable]')) return null;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(surface, true)) return null;
    return surface.querySelector('.record-link');
  }

  root.addEventListener('click', event => {
    if (event.defaultPrevented) return;
    const button = actionFromClick(event);
    if (!button) return;
    const { entry, updateGroup, groupArea, category, kind, page: delta, sort, clear, recent, recordView: nextView, themeChoice } = button.dataset;
    if (isEditorial && themes.has(themeChoice)) {
      if (theme !== themeChoice) selectTheme(themeChoice);
      return;
    }
    if (!records.length) return;
    if (entry) {
      showDetail(records.find(record => record.id === entry), button);
    } else if (updateGroup) {
      const group = (groupArea === 'recent' ? recentRows : resultRows).find(record => record.groupKey === updateGroup);
      if (group) showUpdateGroup(group, button);
    } else if (isEditorial && recordViews.has(nextView)) {
      if (recordView === nextView) return;
      recordView = nextView;
      render();
    } else if (delta) {
      page += Number(delta);
      render();
      document.querySelector('#results-title').scrollIntoView({ block: 'start' });
    } else if (clear !== undefined) {
      form.reset();
    } else if (category !== undefined || kind !== undefined || sort) {
      if (category !== undefined) field('category').value = categoryKeys.includes(category) ? category : '';
      if (kind !== undefined) field('kind').value = kind;
      if (sort) field('sort').value = sort;
      if (recent) field('sort').value = 'recent';
      page = 1;
      render();
      if (recent) document.querySelector('#results-title').focus();
      if (sort) results.querySelector('[aria-sort="ascending"] button, [aria-sort="descending"] button')?.focus();
    }
  });
  root.addEventListener('error', event => {
    if (!event.target.matches('.cover img')) return;
    event.target.hidden = true;
    event.target.closest('.cover').classList.remove('with-image');
  }, true);
  function hitsBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  dialog.addEventListener('pointerdown', event => {
    pressedOnBackdrop = event.isPrimary && event.button === 0 && hitsBackdrop(event);
  });
  dialog.addEventListener('pointercancel', () => { pressedOnBackdrop = false; });
  dialog.addEventListener('click', event => {
    const dismiss = pressedOnBackdrop && hitsBackdrop(event);
    pressedOnBackdrop = false;
    if (dismiss) dialog.close();
  });
  dialog.addEventListener('close', () => {
    pressedOnBackdrop = false;
    currentTrigger?.focus({ preventScroll: true });
    currentTrigger = null;
  });
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !dialog.open && !event.target.closest('input, select, textarea, [contenteditable]')) {
      event.preventDefault();
      field('q').focus();
    }
  });
  init();
})();
