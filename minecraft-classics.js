/* Historical Minecraft minigames have their own catalogue, independent of the mod charts. */
const MinecraftClassics = (() => {
  const categories = {
    survival: '生存淘汰', team: '团队攻防', building: '生存与建造', party: '派对与技巧'
  };
  let entries = [];
  let category = 'all';

  function setData(records) {
    entries = records.filter(entry => entry.publicationStatus === 'ready');
    const options = [['all', '全部玩法'], ...Object.entries(categories)];
    $('#mcCategories').innerHTML = options.map(([id, label]) =>
      '<button type="button" data-mc-category="' + id + '" aria-pressed="false">' + label + '</button>'
    ).join('');
  }

  function readRoute(params) {
    const group = params.get('group');
    category = Object.hasOwn(categories, group) ? group : 'all';
  }

  function hash(entryId) {
    const params = new URLSearchParams();
    if (category !== 'all') params.set('group', category);
    if (state.query) params.set('q', state.query);
    if (entryId) params.set('entry', entryId);
    return '#minecraft' + (params.size ? '?' + params : '');
  }

  function matches(entry, words) {
    if (category !== 'all' && entry.category !== category) return false;
    const fields = [entry.name, entry.originalName, categories[entry.category], entry.scope, entry.opening,
      entry.summary, ...entry.rules, ...entry.keywords, ...entry.history.map(event => event.date + ' ' + event.text)];
    const text = fields.join('|').toLowerCase().replace(/[\s_-]+/g, '');
    return words.every(word => text.includes(word));
  }

  function card(entry, featured) {
    const name = escapeHtml(entry.name);
    return '<article class="mc-card"><a class="mc-card-link" data-mc-entry="' + escapeHtml(entry.id) +
      '" href="' + escapeHtml(hash(entry.id)) + '" aria-label="查看' + name + '的玩法与历史">' +
      '<img class="mc-card-image" src="' + escapeHtml(entry.image.path) + '" alt="" decoding="async"' +
      (featured ? '' : ' loading="lazy"') + '><div class="mc-card-copy">' +
      (featured ? '<span class="mc-opening">' + escapeHtml(entry.opening) + '</span>' : '') +
      '<h3>' + name + '</h3><span class="mc-original" lang="en">' + escapeHtml(entry.originalName) + '</span>' +
      '<p>' + escapeHtml(entry.summary) + '</p></div></a></article>';
  }

  function group(title, records, featured = false) {
    if (!records.length) return '';
    return '<section class="mc-group' + (featured ? ' mc-featured' : '') + '"><h2>' + escapeHtml(title) +
      '</h2><div class="mc-grid">' + records.map(entry => card(entry, featured)).join('') + '</div></section>';
  }

  function render() {
    const words = state.query.toLowerCase().trim().split(/\s+/).map(word => word.replace(/[_-]/g, '')).filter(Boolean);
    const filtered = entries.filter(entry => matches(entry, words));
    const all = category === 'all' && !words.length;
    for (const button of $('#mcCategories').children) {
      button.setAttribute('aria-pressed', String(button.dataset.mcCategory === category));
    }
    $('#mcResultStatus').textContent = '找到 ' + filtered.length + ' 种玩法';
    if (!filtered.length) {
      $('#mcResults').innerHTML = '<div class="mc-empty"><h2>没有找到符合条件的玩法</h2>' +
        '<button type="button" class="button" data-mc-reset>清除筛选</button></div>';
      return;
    }
    if (!all) {
      $('#mcResults').innerHTML = group((categories[category] || '搜索结果') + '（' + filtered.length + '）', filtered);
      return;
    }
    $('#mcResults').innerHTML = group('从开局认玩法', entries.filter(entry => entry.opening), true) +
      Object.entries(categories).map(([id, label]) => group(label, entries.filter(entry => entry.category === id && !entry.opening))).join('');
  }

  function sourceLink(url, label) {
    return '<a href="' + escapeHtml(safeUrl(url)) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(label) + '</a>';
  }

  function recordingPlayer(url) {
    const bili = /^https:\/\/www\.bilibili\.com\/video\/(BV[A-Za-z0-9]{10})\/$/.exec(url);
    if (bili) return { platform: '哔哩哔哩', src: 'https://player.bilibili.com/player.html?bvid=' + bili[1] + '&page=1&autoplay=0&danmaku=0&muted=1' };
    const yt = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url);
    if (yt) return { platform: 'YouTube', src: 'https://www.youtube.com/embed/' + yt[1] + '?mute=1&playsinline=1&rel=0' };
  }

  function recordingSection(entry) {
    const clip = entry.recording;
    const player = clip && recordingPlayer(clip.url);
    if (!player) return '';
    return '<section class="detail-section mc-recording"><h3>实机录屏</h3><p>' + escapeHtml(clip.caption) +
      '</p><button type="button" class="button" data-mc-play="' + escapeHtml(entry.id) + '">加载站内播放器</button>' +
      '<p class="mc-credit">' + escapeHtml(clip.author) + ' · ' + sourceLink(clip.url, '在' + player.platform + '观看原片') +
      '</p></section>';
  }

  function detail(entry) {
    const photo = entry.image;
    const events = entry.history.map(event =>
      '<li><time datetime="' + escapeHtml(event.date) + '">' + escapeHtml(event.date) + '</time><div>' +
      escapeHtml(event.text) + ' ' + sourceLink(event.url, '查阅原文') + '</div></li>').join('');
    return '<div class="detail-inner mc-detail"><div class="detail-kicker">' + escapeHtml(categories[entry.category]) + ' · ' +
      escapeHtml(entry.scope) + '</div><h2 id="detailTitle">' + escapeHtml(entry.name) + '</h2><p class="mc-original" lang="en">' +
      escapeHtml(entry.originalName) + '</p><p class="detail-summary">' + escapeHtml(entry.summary) + '</p>' +
      '<div class="detail-section"><h3>怎么玩</h3><ul>' + entry.rules.map(rule => '<li>' + escapeHtml(rule) + '</li>').join('') + '</ul></div>' +
      recordingSection(entry) +
      '<div class="detail-section"><h3>历史记录</h3><ol class="mc-history">' + events + '</ol></div>' +
      '<figure class="mc-figure"><img src="' + escapeHtml(photo.path) + '" alt="' + escapeHtml(photo.label) + '">' +
      '<figcaption>' + escapeHtml(photo.label) + ' · ' + sourceLink(photo.sourceUrl, '出处') + ' · ' + sourceLink(photo.originalUrl, '原图') + '</figcaption></figure>' +
      '<div class="detail-section"><h3>玩法来源</h3><div class="mc-sources">' +
      entry.sources.map(source => sourceLink(source.url, source.label)).join('') + '</div></div>' +
      '<div class="detail-actions">' + shareLinkButton(entry.name, entryHash('minecraft', entry.id)) + '</div></div>';
  }

  function bind() {
    $('#detailDialog').addEventListener('click', event => {
      const button = event.target.closest('[data-mc-play]');
      if (!button) return;
      const entry = entries.find(item => item.id === button.dataset.mcPlay);
      const player = entry?.recording && recordingPlayer(entry.recording.url);
      if (!player) return;
      const frame = document.createElement('iframe');
      frame.title = entry.name + '实机录屏 · ' + entry.recording.author;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.allow = 'fullscreen; encrypted-media; picture-in-picture';
      frame.allowFullscreen = true;
      frame.src = player.src;
      button.replaceWith(frame);
      frame.focus();
    });
    $('#detailDialog').addEventListener('close', () => {
      if (!$('#detailDialog').open) $('#detailContent .mc-recording iframe')?.remove();
    });
    $('#minecraftSection').addEventListener('click', event => {
      const link = event.target.closest('[data-mc-entry]');
      if (link) {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        openDetail(link.dataset.mcEntry, link);
        return;
      }
      const button = event.target.closest('[data-mc-category], [data-mc-reset]');
      if (!button) return;
      const reset = button.hasAttribute('data-mc-reset');
      category = reset ? 'all' : button.dataset.mcCategory;
      if (reset) { state.query = ''; $('#searchInput').value = ''; }
      syncFilterRoute();
      render();
      if (reset) $('#searchInput').focus();
    });
  }

  return { setData, readRoute, hash, render, detail, bind, count: () => entries.length, find: id => entries.find(entry => entry.id === id) };
})();
