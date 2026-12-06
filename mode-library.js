/* The mode library presents the workspace's real records and filters. */
const ModeLibrary = (() => {
  const themeKey = 'gameplay-mode-library-theme';
  const layoutKey = 'gameplay-mode-library-layout';
  const recentCollapsedKey = 'gameplay-mode-recent-collapsed';
  const validLayouts = ['text', 'large', 'small', 'activity', 'timeline'];
  const themeScopes = [['all', '全部主题玩法'], ['ltm', '限时模式 (LTM)']];
  const themedViews = ['home', 'modes', 'heroes', 'missions', 'games', 'guns', 'maps', 'items', 'skins', 'ugc', 'minecraft', 'collection'];
  const groupsByButton = new Map();
  let activeGroup = null;
  let theme = readPreference(themeKey, ['day', 'night']);
  let layout = readPreference(layoutKey, validLayouts);
  let recentCollapsed = readPreference(recentCollapsedKey, ['0', '1']) === '1';
  let pendingViewTransition = false;

  function readPreference(key, values) {
    try {
      const preference = localStorage.getItem(key);
      if (values.includes(preference)) return preference;
    } catch { /* Use the default when storage is unavailable. */ }
    return values[0];
  }

  function savePreference(key, value) {
    try { localStorage.setItem(key, value); } catch { /* Keep the session preference. */ }
  }

  function isLibrary() {
    return state.view === 'modes' && ['theme', 'updates'].includes(state.modeView);
  }

  function isWideLayout() {
    return isLibrary() && ['activity', 'timeline'].includes(layout);
  }

  function getLayout() {
    return layout;
  }

  function setLayout(next) {
    if (!validLayouts.includes(next)) return;
    layout = next;
    savePreference(layoutKey, layout);
  }

  function syncTheme() {
    document.body.dataset.modeTheme = theme;
    $('#modeThemeSwitch').querySelectorAll('[data-mode-theme]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.modeTheme === theme));
    });
  }

  function syncRecentToggle() {
    const aside = document.getElementById('modeRecent');
    const toggle = document.getElementById('modeRecentToggle');
    document.body.classList.toggle('mode-recent-collapsed', isLibrary() && recentCollapsed);
    if (aside) aside.classList.toggle('is-collapsed', recentCollapsed);
    if (toggle) {
      toggle.setAttribute('aria-expanded', String(!recentCollapsed));
      toggle.title = recentCollapsed ? '展开近期基础更新' : '收起近期基础更新';
      const label = toggle.querySelector('.mode-recent-toggle-label');
      if (label) label.textContent = recentCollapsed ? '近期更新' : '收起';
    }
  }

  function animateViewSurface(el) {
    if (!el) return;
    el.classList.remove('mode-view-entering');
    void el.offsetWidth;
    el.classList.add('mode-view-entering');
  }

  function syncChrome(pending) {
    const themed = themedViews.includes(state.view);
    const library = isLibrary();
    const wide = isWideLayout();
    document.body.classList.toggle('archive-view', themed);
    document.body.classList.toggle('modes-view', state.view === 'modes');
    document.body.classList.toggle('mode-library-view', library);
    document.body.classList.toggle('mode-wide-view', wide);
    $('#modeThemeSwitch').hidden = !themed;
    CatalogueNavigation.sync();
    $('#modeDirectory').hidden = pending || state.view !== 'modes';
    $('#modeCaseDirectory').hidden = true;
    syncTheme();
    syncRecentToggle();
    for (const id of ['modeGameField', 'modeGameplayField', 'modeSearchField', 'modeResetFilters', 'modeLayoutSwitch', 'modeResultControls']) {
      const node = document.getElementById(id);
      if (node) node.hidden = !library || pending;
    }
    const kindField = document.getElementById('modeKindField');
    if (kindField) kindField.hidden = !library || pending || state.modeView !== 'theme';
    const recentAside = document.getElementById('modeRecent');
    if (recentAside) recentAside.hidden = !library || pending;
    const sortEl = document.getElementById('sortSelect');
    if (sortEl) sortEl.hidden = library && wide;
    const slot = library ? $('#modeResultControls') : $('#libraryControlsSlot');
    const controls = $('#libraryViewControls');
    if (controls.parentElement !== slot) slot.append(controls);
  }

  function renderOptions(select, pairs, value) {
    const markup = pairs.map(([id, label]) => '<option value="' + escapeHtml(id) + '">' + escapeHtml(label) + '</option>').join('');
    if (select._modeOptions !== markup) {
      select.innerHTML = markup;
      select._modeOptions = markup;
    }
    select.value = value;
  }

  function choiceButton(attribute, id, label, count, active) {
    return '<button type="button" ' + attribute + '="' + escapeHtml(id) + '" aria-pressed="' + active +
      '"><span>' + escapeHtml(label) + '</span><small>' + count + '</small></button>';
  }

  function renderDirectory() {
    const tabEntries = state.modes.filter(entry => state.modeView === 'updates' ? isCoreUpdate(entry) : !isCoreUpdate(entry));
    const tabGames = [...new Set(tabEntries.map(entry => entry.game))];
    const games = [['all', '全部游戏'], ...tabGames.map(game => [game, game])];
    const definitions = [{ id: 'all', label: '全部玩法' }, ...currentGameplayDefinitions()];
    renderOptions($('#modeGameSelect'), games, tabGames.includes(state.gameFilter) ? state.gameFilter : 'all');
    if ($('#modeSearchInput').value !== state.query) $('#modeSearchInput').value = state.query;
    const scoped = tabEntries.filter(entry => state.gameFilter === 'all' || entry.game === state.gameFilter);
    const kindSelect = $('#modeKindSelect');
    if (kindSelect && state.modeView === 'theme') {
      renderOptions(kindSelect, themeScopes, state.filter === 'ltm' ? 'ltm' : 'all');
    }
    const scopedByFilters = scoped.filter(entry => matchesLibraryEntry(entry, { ignoreGameplay: true }));
    const choices = definitions.map(({ id, label }) => {
      const count = id === 'all' ? scopedByFilters.length : scopedByFilters.filter(entry =>
        (state.gameFilter === 'Free Fire' ? getFFPlaylists(entry) : getGameplayTypes(entry)).includes(id)).length;
      return [id, label + '（' + count + '）'];
    });
    renderOptions($('#modeGameplaySelect'), choices, state.gameplayFilter);
  }

  // Use the announcement day for grouping, and keep the individual effective dates on the records.
  function groupByAnnouncement(entries) {
    const groups = [], lookup = new Map();
    for (const entry of entries) {
      const date = entry.publishedDate;
      if (!isCoreUpdate(entry) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) {
        groups.push({ entries: [entry] });
        continue;
      }
      const key = date + '|' + entry.game;
      if (!lookup.has(key)) {
        const group = { key, date, entries: [] };
        lookup.set(key, group);
        groups.push(group);
      }
      lookup.get(key).entries.push(entry);
    }
    return groups;
  }

  function groupTitle(group) {
    const first = group.entries[0];
    return group.entries.length > 1 ? first.game + ' · ' + group.entries.length + ' 项基础更新' : first.modeName;
  }

  function detailAttributes(group, area) {
    if (group.entries.length === 1) {
      return ' data-action="open-mode" data-id="' + escapeHtml(group.entries[0].id) + '"';
    }
    const id = area + '|' + group.key;
    groupsByButton.set(id, group);
    return ' data-mode-update-group="' + escapeHtml(id) + '"';
  }

  function dateLabel(group, announcement = false) {
    const entry = group.entries[0];
    if ((announcement || group.entries.length > 1) && group.date) return group.date.replaceAll('-', '.') + ' · 公告';
    if (isCoreUpdate(entry)) return coreUpdateDateLabel(entry).replace(/^(\d{4})-(\d{2})-(\d{2})/, '$1.$2.$3');
    const label = /^\d{4}-\d{2}-\d{2}$/.test(entry.launchDate || '') ? formatActivityDate(entry) : (entry.launchLabel || entry.year);
    return label || '时间待确认';
  }

  function splitCardTitle(raw) {
    const text = String(raw || '').trim();
    const match = text.match(/^(.*?)\s*[（(]([A-Za-z0-9][^（）()]*)[）)]\s*$/);
    if (match && match[1].trim() && /[A-Za-z]{2,}/.test(match[2])) {
      return { main: match[1].trim(), en: match[2].trim() };
    }
    return { main: text, en: '' };
  }

  function card(group) {
    const entry = group.entries[0];
    const multiple = group.entries.length > 1;
    const rawTitle = groupTitle(group);
    const { main: mainTitle, en: enTitle } = multiple ? { main: rawTitle, en: '' } : splitCardTitle(rawTitle);
    const title = escapeHtml(rawTitle);
    const action = detailAttributes(group, 'list');
    const cover = group.entries.every(item => item.imageUrl === entry.imageUrl) ? safeUrl(entry.imageUrl) : '';
    const summary = multiple ? group.entries.slice(0, 2).map(item => item.modeName).join('；') : entry.oneLineRule;
    const gameplay = [...new Set(group.entries.flatMap(entryGameplayDefinitions).map(def => def.shortLabel || def.label))].join(' / ');
    const collected = state.collected.has(entry.id);
    const bookmark = multiple ? '' : '<button class="icon-button mode-card-bookmark' + (collected ? ' is-collected' : '') +
      '" type="button" data-action="collect" data-id="' + escapeHtml(entry.id) + '" aria-pressed="' + collected +
      '" aria-label="' + (collected ? '取消收藏 ' : '收藏 ') + title + '">' + icon('bookmark') + '</button>';
    const metaParts = [];
    if (!multiple && entry.game) metaParts.push('<span class="mode-card-game">' + escapeHtml(entry.game) + '</span>');
    if (gameplay) {
      if (metaParts.length) metaParts.push('<span class="mode-card-dot" aria-hidden="true">·</span>');
      metaParts.push('<span class="mode-card-gameplay">' + escapeHtml(gameplay) + '</span>');
    }
    if (layout !== 'large' && isLtmMode(entry)) {
      metaParts.push('<span class="mode-card-pill">限时</span>');
    }
    const open = '<h3><button class="mode-card-detail" type="button"' + action + '>' + escapeHtml(mainTitle) + '</button></h3>' +
      (enTitle ? '<span class="mode-card-en" lang="en" title="' + escapeHtml(enTitle) + '">' + escapeHtml(enTitle) + '</span>' : '');
    const footer = layout === 'text' ? '' : '<div class="mode-card-footer"><time class="mode-card-date">' + escapeHtml(dateLabel(group)) +
      '</time><div class="mode-card-actions">' + bookmark + '<span class="mode-card-arrow" aria-hidden="true">↗</span></div></div>';
    return '<article class="mode-library-card" data-mode-detail-surface>' +
      '<div class="mode-library-cover' + (cover ? ' has-image' : '') + '"><span>' + escapeHtml(entry.game) +
      '<small>' + (multiple ? '同日公告' : '暂无案例封面') + '</small></span>' +
      (cover ? '<img src="' + escapeHtml(cover) + '" loading="lazy" width="640" height="360" alt="">' : '') +
      (isLtmMode(entry) ? '<small class="mode-card-ltm" aria-label="限时模式">LTM</small>' : '') + '</div>' +
      '<div class="mode-card-copy"><div class="mode-card-meta">' + metaParts.join('') + '</div>' +
      '<div class="mode-card-title-group">' + open + '</div>' +
      '<p>' + escapeHtml(summary) + '</p>' + footer + '</div>' +
      (layout === 'text' ? '<div class="mode-card-timing"><span>' + escapeHtml(dateLabel(group)) + '</span>' + bookmark + '</div>' : '') +
      '</article>';
  }

  function conciseRecentTitle(raw, game) {
    let text = String(raw || '').replace(/\s+/g, ' ').trim();
    if (game && text.startsWith(game + ' · ')) text = text.slice(game.length + 3).trim();
    text = text.replace(/^(?:\d+\s*月(?:上旬|中旬|下旬|底|初|收官补丁|收官|补丁)?\s*)/, '').trim();
    if (text.length > 20) {
      const clause = text.split(/[、，；]|并将|并且|并(?=[^\d])|以及/)[0].trim();
      if (clause.length >= 8) text = clause;
    }
    if (text.length > 22) {
      const cut = text.slice(0, 22).replace(/[，、；：与和及并将「『（(]+$/, '');
      text = cut + '…';
    }
    return text;
  }

  function renderRecent() {
    const latest = state.modes.filter(entry => isCoreUpdate(entry) && entry.publishedDate)
      .sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
    const groups = groupByAnnouncement(latest);
    // Prefer distinct thumbnails across the 4 sidebar cards
    const picked = [];
    const seenImgs = new Set();
    for (const group of groups) {
      const img = safeUrl(group.entries.find(e => e.imageUrl)?.imageUrl || '');
      if (img && seenImgs.has(img) && groups.length > 4) continue;
      if (img) seenImgs.add(img);
      picked.push(group);
      if (picked.length >= 4) break;
    }
    $('#modeRecentEntries').innerHTML = picked.map(group => {
      const first = group.entries[0];
      const cover = safeUrl(group.entries.find(e => e.imageUrl)?.imageUrl || '');
      const shortDate = (group.date || first.publishedDate || '').replaceAll('-', '.');
      const fullTitle = group.entries.length > 1
        ? group.entries.length + ' 项基础更新'
        : String(first.modeName || '').trim();
      const title = group.entries.length > 1
        ? fullTitle
        : conciseRecentTitle(first.modeName, first.game);
      return '<article class="mode-recent-card" data-mode-detail-surface>' +
        (cover ? '<div class="mode-recent-thumb"><img src="' + escapeHtml(cover) + '" alt="" loading="lazy" decoding="async"></div>' : '') +
        '<div class="mode-recent-meta"><span class="mode-recent-game">' + escapeHtml(first.game) + '</span>' +
        '<time datetime="' + escapeHtml(first.publishedDate) + '">' + escapeHtml(shortDate) + '</time></div>' +
        '<button type="button" class="mode-card-detail" title="' + escapeHtml(fullTitle) + '"' + detailAttributes(group, 'recent') + '>' +
        escapeHtml(title) + '</button></article>';
    }).join('');
  }

  function render(entries) {
    renderDirectory();
    $('#modeResetFilters').disabled = !(state.query || state.gameFilter !== 'all' || state.gameplayFilter !== 'all' ||
      state.updateCategory !== 'all' || state.topic !== 'all' || state.filter !== 'all');
    groupsByButton.clear();
    const groups = groupByAnnouncement(entries);
    if (['newest', 'oldest'].includes(state.sort)) {
      const date = group => group.entries.length > 1 ? Date.parse(group.date + 'T00:00:00') : getDateSortValue(group.entries[0]);
      groups.sort((a, b) => state.sort === 'newest' ? date(b) - date(a) : date(a) - date(b));
    }
    const tabTitle = state.modeView === 'updates' ? '版本更新' : '主题玩法';
    $('#resultsTitle').textContent = layout === 'activity' ? tabTitle + ' · 动态视图'
      : layout === 'timeline' ? tabTitle + ' · 时间视图' : tabTitle;
    $('#resultCount').textContent = groups.length + ' 条' + (groups.length === entries.length ? '' : ' · 含 ' + entries.length + ' 项资料');
    $('#contextNote').hidden = true;
    $('#modeLayoutSwitch').querySelectorAll('[data-mode-layout]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.modeLayout === layout));
    });
    const footer = $('#librarySection .results-footer');
    const shouldAnimate = pendingViewTransition;
    pendingViewTransition = false;
    if (layout === 'activity' || layout === 'timeline') {
      modeGrid.hidden = true;
      if (footer) footer.hidden = true;
      $('#loadMore').hidden = true;
      if (shouldAnimate) {
        animateViewSurface(document.getElementById(layout === 'activity' ? 'activitySection' : 'timelineSection'));
      }
      return;
    }
    renderRecent();
    modeGrid.hidden = false;
    if (footer) footer.hidden = false;
    if (shouldAnimate) animateViewSurface(modeGrid);
    const shown = groups.slice(0, state.limit);
    modeGrid.classList.remove('small-view', 'list-view');
    modeGrid.dataset.modeLayout = layout;
    modeGrid.setAttribute('aria-busy', 'false');
    modeGrid.innerHTML = shown.length ? shown.map(card).join('') :
      '<div class="empty-state"><h3>没有找到匹配的资料</h3><p>试试更短的关键词，或清除筛选。</p><button type="button" class="button" data-reset-filters>清除筛选</button></div>';
    statusLine.textContent = '已展示 ' + shown.length + ' / ' + groups.length + ' 条';
    $('#loadMore').hidden = shown.length === groups.length;
  }

  function showGroup(group, trigger) {
    if (!group) return;
    const fromDetail = detailDialog.contains(trigger);
    activeGroup = group;
    detailId = null;
    const title = groupTitle(group);
    setEntryTitle(title);
    $('#detailClose').setAttribute('aria-label', '关闭详情');
    $('#detailClose').title = '关闭详情';
    $('#detailContent').innerHTML = '<div class="detail-inner mode-group-detail"><h2 id="detailTitle">' + escapeHtml(title) +
      '</h2><p class="detail-meta">' + escapeHtml(dateLabel(group)) + '</p>' + group.entries.map(entry => {
        const source = safeUrl(entry.sourceUrl);
        return '<section class="mode-group-change"><h3>' + escapeHtml(entry.modeName) + '</h3><div class="detail-meta">' +
          escapeHtml(coreUpdateDateLabel(entry)) + '</div><p>' + escapeHtml(entry.oneLineRule) +
          '</p><div class="mode-group-actions"><button type="button" class="mode-card-detail" data-action="open-mode" data-id="' +
          escapeHtml(entry.id) + '">查看完整详情 ↗</button>' +
          (source ? '<a href="' + escapeHtml(source) + '" target="_blank" rel="noopener noreferrer">官方来源 ↗</a>' : '') + '</div></section>';
      }).join('') + '</div>';
    showWorkspaceDetailDialog(trigger);
    if (fromDetail) $('#detailClose').focus({ preventScroll: true });
  }

  function refreshFilters() {
    state.limit = 12;
    syncFilterRoute();
    renderWorkspace();
  }

  function changeKind(value) {
    state.filter = value === 'ltm' ? 'ltm' : 'all';
    $('#typeSelect').value = state.filter;
    refreshFilters();
  }

  function changeGame(game) {
    state.gameFilter = game;
    if (!currentGameplayDefinitions().some(def => def.id === state.gameplayFilter)) state.gameplayFilter = 'all';
    refreshFilters();
  }

  function changeGameplay(value) {
    state.gameplayFilter = value;
    refreshFilters();
  }

  function handleClick(target) {
    if (!target) return false;
    if (target.dataset.modeTheme && themedViews.includes(state.view)) {
      theme = target.dataset.modeTheme;
      savePreference(themeKey, theme);
      syncTheme();
      return true;
    }
    if (!isLibrary()) return false;
    if (target.dataset.modeLayout) {
      if (target.dataset.modeLayout === layout) return true;
      setLayout(target.dataset.modeLayout);
      pendingViewTransition = true;
      if (layout === 'timeline' && state.gameFilter === 'all') {
        const tabEntries = state.modes.filter(entry => state.modeView === 'updates' ? isCoreUpdate(entry) : !isCoreUpdate(entry));
        state.gameFilter = tabEntries[0]?.game || getGames()[0] || 'all';
      }
      syncFilterRoute();
      renderWorkspace();
    } else if (target.hasAttribute('data-mode-recent-toggle')) {
      recentCollapsed = !recentCollapsed;
      savePreference(recentCollapsedKey, recentCollapsed ? '1' : '0');
      syncRecentToggle();
    } else if (target.dataset.modeKind) {
      state.filter = target.dataset.modeKind === 'ltm' ? 'ltm' : 'all';
      $('#typeSelect').value = state.filter;
      refreshFilters();
      $('#modeLibraryKinds [aria-pressed="true"]')?.focus({ preventScroll: true });
    } else if (target.dataset.modeUpdateGroup) {
      showGroup(groupsByButton.get(target.dataset.modeUpdateGroup), target);
    } else if (target.hasAttribute('data-mode-group-back')) {
      history.replaceState(null, '', workspaceHash());
      showGroup(activeGroup, target);
    } else if (target.hasAttribute('data-mode-recent-index')) {
      resetFilters();
      state.modeView = 'updates';
      state.sort = 'newest';
      $('#sortSelect').value = state.sort;
      refreshFilters();
      $('#resultsTitle').focus();
    } else return false;
    return true;
  }

  function clickTarget(event) {
    if (!isLibrary() || event.target.closest('a, button, input, select, textarea, [contenteditable]')) return null;
    const surface = event.target.closest('[data-mode-detail-surface]');
    if (!surface) return null;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(surface, true)) return null;
    return surface.querySelector('.mode-card-detail');
  }

  function addGroupBack() {
    if (!activeGroup || !isLibrary()) return;
    $('#detailContent .detail-inner')?.insertAdjacentHTML('afterbegin',
      '<button type="button" class="mode-group-back mode-card-detail" data-mode-group-back>← 返回同日更新</button>');
  }

  return {
    isLibrary, isWideLayout, getLayout, setLayout, syncChrome, render, handleClick, clickTarget, addGroupBack,
    clearGroup: () => { activeGroup = null; },
    bind() {
      $('#modeKindSelect')?.addEventListener('change', event => changeKind(event.target.value));
      $('#modeGameSelect').addEventListener('change', event => changeGame(event.target.value));
      $('#modeGameplaySelect').addEventListener('change', event => changeGameplay(event.target.value));
      $('#modeViewSwitcher').addEventListener('keydown', event => {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const tabs = [...event.currentTarget.querySelectorAll('[role="tab"]')];
        const current = tabs.indexOf(event.target);
        if (current < 0) return;
        event.preventDefault();
        const offset = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
          : (current + offset + tabs.length) % tabs.length;
        tabs[index].click();
        tabs[index].focus();
      });
    }
  };
})();
