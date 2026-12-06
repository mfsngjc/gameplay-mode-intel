/* A task is counted once. Later rules and dated sources belong to the same entry. */
const BRMissions = (() => {
  let catalogue;
  let entries = [];
  let gameFilter = '';
  let categoryFilter = '';
  let seasonFilter = '';
  let statusFilter = '';

  function option(id, label) {
    return '<option value="' + escapeHtml(id) + '">' + escapeHtml(label) + '</option>';
  }

  function entrySeasons(entry) {
    return [...new Set([entry.season, catalogue.versions[entry.version].season,
      ...(entry.history || []).map(change => change.season)].filter(Boolean))];
  }

  function setData(data) {
    catalogue = data;
    entries = data.entries.filter(entry => entry.publicationStatus === 'ready');
    $('#missionGames').innerHTML = [{ id: '', name: '全部游戏' }, ...data.games].map(game =>
      '<button type="button" data-mission-game="' + escapeHtml(game.id) + '">' + escapeHtml(game.name) + '</button>'
    ).join('');
    $('#missionCategory').innerHTML = '<option value="">全部目标</option>' + Object.entries(data.categories).map(([id, name]) =>
      '<option value="' + escapeHtml(id) + '">' + escapeHtml(name) + '</option>'
    ).join('');
    $('#missionStatus').innerHTML = option('', '全部（含已下线）') + option('archived', '有下线或停用记录') +
      Object.entries(data.statuses).map(([id, label]) => option(id, label)).join('');
  }

  function readRoute(params) {
    const game = params.get('game');
    const category = params.get('category');
    gameFilter = catalogue.games.some(item => item.id === game) ? game : '';
    categoryFilter = Object.hasOwn(catalogue.categories, category) ? category : '';
    const season = params.get('season');
    seasonFilter = Object.hasOwn(catalogue.seasons, season) &&
      (!gameFilter || catalogue.seasons[season].game === gameFilter) ? season : '';
    const status = params.get('status');
    statusFilter = status === 'archived' || Object.hasOwn(catalogue.statuses, status) ? status : '';
  }

  function hash() {
    const params = new URLSearchParams();
    if (gameFilter) params.set('game', gameFilter);
    if (categoryFilter) params.set('category', categoryFilter);
    if (seasonFilter) params.set('season', seasonFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (state.query) params.set('q', state.query);
    return '#missions' + (params.size ? '?' + params : '');
  }

  function link(url, text) {
    return '<a href="' + escapeHtml(safeUrl(url)) + '" target="_blank" rel="noopener">' + escapeHtml(text) + '</a>';
  }

  function art(key, compact) {
    const image = catalogue.images[key];
    const page = catalogue.sources[image.source];
    return '<figure class="mission-art' + (compact ? ' compact' : '') + '">' +
      '<img src="' + escapeHtml(image.path) + '" alt="' + escapeHtml(image.caption) + '" loading="lazy" decoding="async">' +
      '<figcaption>' + link(page.url, image.caption) + ' · ' + link(image.original, '原图') + '</figcaption></figure>';
  }

  function citations(ids) {
    return [...new Set(ids)].map(id => {
      const source = catalogue.sources[id];
      return '<li>' + link(source.url, source.title) + (source.date ? ' <time>' + escapeHtml(source.date) + '</time>' : '') + '</li>';
    }).join('');
  }

  function field(label, value) {
    return value ? '<dt>' + label + '</dt><dd>' + escapeHtml(value) + '</dd>' : '';
  }

  function stepTable(table) {
    if (!table) return '';
    const headings = table.columns.map(label => '<th scope="col">' + escapeHtml(label) + '</th>');
    const rows = table.rows.map(([label, ...cells]) => '<tr><th scope="row">' + escapeHtml(label) + '</th>' +
      cells.map(cell => '<td>' + escapeHtml(cell) + '</td>').join('') + '</tr>');
    return '<table class="mission-lookup"><caption>' + escapeHtml(table.caption) + '</caption><thead><tr>' +
      headings.join('') + '</tr></thead><tbody>' + rows.join('') + '</tbody></table>';
  }

  function walkthrough(entry) {
    if (!entry.steps?.length) return '';
    const steps = entry.steps.map(step => {
      const xp = Number.isInteger(step.xp) ? ' <span class="mission-xp">' + step.xp.toLocaleString('en-US') + ' XP</span>' : '';
      return '<li><strong>' + escapeHtml(step.title) + '</strong>' + xp + '<p>' + escapeHtml(step.action) + '</p>' + stepTable(step.table) + '</li>';
    });
    return '<h4>完成步骤</h4><ol class="mission-steps">' + steps.join('') + '</ol>';
  }

  function task(entry, game, season) {
    const version = catalogue.versions[entry.version];
    const history = entry.history || [];
    const id = escapeHtml(entry.id);
    const sourceIds = [...version.sources, ...(entry.sources || []), ...history.map(change => change.source)];
    const official = sourceIds.filter(key => !catalogue.sources[key].kind);
    const records = sourceIds.filter(key => catalogue.sources[key].kind);
    const related = (entry.related || []).map(key => entries.find(other => other.id === key)).filter(Boolean)
      .map(other => '<li><a href="#missions?mission=' + encodeURIComponent(other.id) + '">' + escapeHtml(other.name) + '</a></li>');
    const changes = history.map(change => '<li><strong>' + escapeHtml(change.version) + '</strong> ' +
      escapeHtml(change.text) + ' ' + link(catalogue.sources[change.source].url, '原文') + '</li>').join('');
    const notes = history.filter(change => change.season === season);
    const seasonRules = season && season !== version.season && notes.length;
    const summary = seasonRules ? notes.map(change => change.text).join(' ') : entry.objective;
    const status = entry.status ? '<span class="mission-status">' + escapeHtml(catalogue.statuses[entry.status]) + '</span>' : '';
    const context = seasonRules ? catalogue.seasons[season].label : version.label;
    return '<details class="mission-entry" id="mission-' + id + '"><summary><span class="mission-entry-heading">' +
      '<span class="mission-meta">' + escapeHtml(context) + ' · ' + escapeHtml(catalogue.categories[entry.category]) + ' ' + status + '</span>' +
      '<strong>' + escapeHtml(entry.name) + '</strong> <span class="mission-original" lang="en">' +
      escapeHtml(entry.original) + '</span><span class="mission-goal">' + escapeHtml(summary) +
      '</span></span><span class="mission-chevron" aria-hidden="true">⌄</span></summary>' +
      '<div class="mission-detail"><h4>规则详录 · ' + escapeHtml(version.label) + '</h4><dl>' +
      field('适用范围', version.scope) + field('如何触发', entry.trigger || version.trigger) + field('任务目标', entry.objective) +
      field('对手与队友', entry.interaction) +
      field('版本与日期', [version.timing, entry.timing].filter(Boolean).join(' ')) + field('历史状态', entry.statusNote || (entry.status && catalogue.statuses[entry.status])) + '</dl>' +
      walkthrough(entry) + '<dl class="mission-reward">' + field('完成奖励', entry.reward || version.reward) + '</dl>' +
      (related.length ? '<h4>关联任务</h4><ul>' + related.join('') + '</ul>' : '') +
      (changes ? '<h4>赛季记录</h4><ul class="mission-changes">' + changes + '</ul>' : '') +
      (entry.image && entry.image !== game.image ? art(entry.image, false) : '') +
      (official.length ? '<h4>官方资料</h4><ul class="mission-sources">' + citations(official) + '</ul>' : '') +
      (records.length ? '<h4>同期实录与补丁存档</h4><ul class="mission-sources">' + citations(records) + '</ul>' : '') +
      '<a class="mission-permalink" href="#missions?mission=' + id + '">此任务的独立链接</a></div></details>';
  }

  function matches(entry, game, words) {
    if (categoryFilter && entry.category !== categoryFilter) return false;
    if (statusFilter === 'archived') {
      if (!['ended', 'disabled', 'legacy', 'removed'].includes(entry.status)) return false;
    } else if (statusFilter && (entry.status || 'documented') !== statusFilter) return false;
    const recorded = entrySeasons(entry);
    if (seasonFilter && !recorded.includes(seasonFilter)) return false;
    const version = catalogue.versions[entry.version];
    const text = [game.name, game.aliases, catalogue.categories[entry.category], entry.name, entry.original,
      entry.objective, entry.trigger || version.trigger, entry.reward || version.reward, entry.interaction,
      version.label, version.scope, version.timing, entry.timing, entry.aliases, entry.statusNote, catalogue.statuses[entry.status || 'documented'],
      ...(entry.steps || []).map(step => [step.title, step.action, step.table?.caption, ...(step.table?.rows.flat() || [])].join(' ')),
      ...recorded.map(id => catalogue.seasons[id].label), ...version.sources.map(id => catalogue.sources[id].date),
      ...(entry.history || []).map(change => change.version + ' ' + change.text)].join(' ').toLowerCase();
    return words.every(word => text.includes(word));
  }

  function seasonControls() {
    const seasons = Object.entries(catalogue.seasons).filter(([, season]) => !gameFilter || season.game === gameFilter);
    const select = $('#missionSeason');
    select.innerHTML = option('', '全部赛季') + seasons.map(([id, season]) => option(id, season.label)).join('');
    select.value = seasonFilter;
    select.disabled = !seasons.length;
    $('#missionArchive').hidden = !seasons.length;
    const visible = seasonFilter ? seasons.filter(([id]) => id === seasonFilter) : seasons;
    const lines = visible.map(([id, season]) => {
      const number = entries.filter(entry => entrySeasons(entry).includes(id)).length;
      const dest = '#missions?game=' + encodeURIComponent(season.game) + '&amp;season=' + encodeURIComponent(id);
      return '<li><a href="' + dest + '">' + escapeHtml(season.label) + '</a> · ' +
        (number ? number + ' 项有当季记录' : '待补可核实任务') + (season.note ? '<p>' + escapeHtml(season.note) + '</p>' : '') +
        '<ul class="mission-sources">' + citations(season.sources) + '</ul></li>';
    }).join('');
    $('#missionCoverage').innerHTML = '<p>依据官方赛季指南、补丁、活动说明以及注明出处的同期实机记录，整理至 ' + escapeHtml(catalogue.reviewedAt) +
      '。默认按各任务在本页可核实的最早赛季归档。选择赛季也会列出回归、规则变更和停用记录。同一任务只计一次。未注明终止日的任务，当前可玩状态待核。</p><ul class="mission-season-index">' + lines + '</ul>';
  }

  function render() {
    const words = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    const sections = [];
    seasonControls();
    for (const game of catalogue.games) {
      if (gameFilter && gameFilter !== game.id) continue;
      const found = entries.filter(entry => catalogue.versions[entry.version].game === game.id && matches(entry, game, words));
      if (!found.length) continue;
      count += found.length;
      const groups = new Map();
      for (const entry of found) {
        const season = seasonFilter || entry.season || catalogue.versions[entry.version].season || '';
        if (!groups.has(season)) groups.set(season, []);
        groups.get(season).push(entry);
      }
      const seasonSections = [...Object.keys(catalogue.seasons), ''].filter(id => groups.has(id)).map(id => {
        const list = groups.get(id);
        const heading = id ? '<h3 class="mission-season-heading">' + escapeHtml(catalogue.seasons[id].label) +
          ' <small>' + list.length + ' 项</small></h3>' : '';
        return heading + list.map(entry => task(entry, game, id)).join('');
      }).join('');
      sections.push('<section class="mission-group"><header>' + art(game.image, true) +
        '<div><h2>' + escapeHtml(game.name) + ' <small>' + found.length + ' 项</small></h2><p>' +
        escapeHtml(game.intro) + '</p></div></header>' + seasonSections + '</section>');
    }
    $('#missionResults').innerHTML = sections.join('') || '<p class="mission-empty">' +
      '没有符合条件的任务。可清除筛选或更换关键词。</p>';
    $('#missionCount').textContent = '找到 ' + count + ' 项任务';
    $('#missionReset').hidden = !(gameFilter || categoryFilter || seasonFilter || statusFilter || state.query);
    $('#missionCategory').value = categoryFilter;
    $('#missionStatus').value = statusFilter;
    for (const button of $('#missionGames').children) {
      button.setAttribute('aria-pressed', String(button.dataset.missionGame === gameFilter));
    }
  }

  function focusRoute(id) {
    if (!id) return;
    const entry = document.getElementById('mission-' + id);
    if (!entry) { showToast('未找到符合当前条件的任务'); return; }
    entry.open = true;
    entry.querySelector('summary').focus({ preventScroll: true });
    entry.scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function bind() {
    $('#missionGames').addEventListener('click', event => {
      const button = event.target.closest('[data-mission-game]');
      if (!button) return;
      gameFilter = button.dataset.missionGame;
      if (seasonFilter && gameFilter && catalogue.seasons[seasonFilter].game !== gameFilter) seasonFilter = '';
      location.hash = hash();
    });
    $('#missionCategory').addEventListener('change', event => {
      categoryFilter = event.target.value;
      location.hash = hash();
    });
    $('#missionSeason').addEventListener('change', event => {
      seasonFilter = event.target.value;
      location.hash = hash();
    });
    $('#missionStatus').addEventListener('change', event => {
      statusFilter = event.target.value;
      location.hash = hash();
    });
  }

  function countLabel() {
    const games = new Set(entries.map(entry => catalogue.versions[entry.version].game));
    return games.size + ' 款游戏 · ' + entries.length + ' 项任务';
  }
  return { setData, readRoute, hash, render, focusRoute, countLabel, bind };
})();
