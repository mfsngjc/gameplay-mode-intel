/* Expand edition-specific equipment into the existing item catalogue. */
const SplatoonWeapons = (() => {
  const official = {
    1: 'https://www.nintendo.co.jp/wiiu/agmj/customize/index.html',
    2: 'https://www.nintendo.com/jp/switch/aab6a/customize/index.html',
    3: 'https://www.nintendo.com/hk/switch/av5ja/customize/index.html'
  };
  const kits = {
    1: 'https://mntone.github.io/splatoon-data/weapon_list.html',
    2: 'https://leanny.github.io/data/Mush/latest/WeaponInfo_Main.json',
    3: 'https://leanny.github.io/splat3/data/mush/1200/WeaponInfoMain.json'
  };
  const archives = {1: 'Woomy', 2: 'Leanny', 3: 'Leanny'};
  const archivePages = {1: 'https://github.com/Woomy/Splatoon-Kit-Randomiser', 2: 'https://leanny.github.io/splat2/', 3: 'https://leanny.github.io/splat3/'};
  const labels = {main: '主武器', sub: '副武器', special: '大招', mode: '模式专用武器', gear: '装备能力'};
  const groups = {main: 'main_weapon', sub: 'sub_weapon', special: 'special_weapon', mode: 'mode_weapon', gear: 'gear_ability'};
  const scopes = {exact: '本件演示', main: '同主武器演示', family: '同系列型号合讲', mode: '模式实机'};
  const classes = {reelgun: 'shooter', nozzlenose: 'shooter', splatling: 'spinner'};
  const modeCategory = {id: 'splatoon-mode', label: '模式专用武器', description: '英雄模式、打工、秩序篇与规则专用武器', icon: 'compass'};
  const gearCategory = {id: 'splatoon-gear', label: '装备能力', description: '服装、头饰和鞋子提供的能力', icon: 'layers'};
  const boost = ['wakaba', 'sshooter', 'splatroller', 'splatcharger'];

  function merge(base, data) {
    const byId = new Map(data.items.map(row => [row.id, row]));
    const oldItems = new Map(base.items.map(row => [row.id, row]));
    const counters = new Map();
    const categories = new Map(base.categories.map(category => [category.id, category]));
    const added = [];
    for (const row of data.items) {
      const {g, kind} = row;
      const game = splatoonEditions[g];
      const classInfo = data.classes[row.type];
      const category = kind === 'main' ? 'splatoon-' + (classes[row.type] || row.type) :
        kind === 'mode' ? modeCategory.id : row.category;
      if (kind === 'main' && !categories.has(category)) categories.set(category, {
        id: category, label: classInfo[0], description: classInfo[1], icon: 'layers'
      });
      if (kind === 'mode') categories.set(modeCategory.id, modeCategory);
      if (kind === 'gear') categories.set(gearCategory.id, gearCategory);
      const refs = row.sub ? [byId.get(row.sub), byId.get(row.special)] : [];
      const categoryOrder = {main: 0, sub: 300, special: 330, gear: 355, mode: 370}[kind];
      const counterKey = g + '-' + kind;
      const index = counters.get(counterKey) || 0;
      counters.set(counterKey, index + 1);
      const priority = kind === 'main' ? boost.indexOf(row.id.replace('splatoon-' + g + '-kit-', '')) : -1;
      const catalogOrder = 200 + (g - 1) * 420 + categoryOrder + (priority < 0 ? index + 5 : priority);
      if (row.existing) {
        const original = oldItems.get(row.id);
        if (!original) throw new Error('缺少已收录的道具 ' + row.id);
        original.catalogOrder = catalogOrder;
        continue;
      }
      const dictionary = 'https://stat.ink/api-info/weapon' + (g === 1 ? '' : g) + '?_lang_=zh-CN';
      const sourceUrl = row.source || official[g];
      const abilityLine = refs.length ? '副武器为' + refs[0].name + '，大招为' + refs[1].name + '。' : '';
      const action = row.mechanic || data.familyActions?.[row.familyKey] || classInfo?.[1];
      const role = kind === 'main' ? classInfo[0] : (row.mode || labels[kind]);
      const objectType = kind === 'main' ? labels.main + ' · ' + classInfo[0] : (row.mode || labels[kind]);
      const profile = {englishName: row.en, role, operation: action, effect: abilityLine || row.effect || action,
        acquisition: row.obtain || (kind === 'main' ? '在对战装备栏选择这套配装。' :
          '随主武器配装携带。' + (kind === 'sub' ? '使用会消耗墨水槽中的墨汁。' : '对战中涂地积攒特殊武器槽，充满后可以发动。')),
        limits: row.limit || (kind === 'main' ? '对战配装固定。不同版本或联名型号的搭配见各自的条目。' :
          '本条对应' + game + '的对战版本。'), parameters: []};
      const source = data.videos[row.demo.video];
      const weaponDemo = {...row.demo, ...source, local: data.clipFiles?.[row.demo.video + '@' + row.demo.start]};
      const image = row.image;
      const originalUrl = image && (image.url || data.artRoots[g] + image.original.split('/').map(encodeURIComponent).join('/'));
      const imageSource = image?.credit || ('任天堂游戏图标 · ' + archives[g] + ' 归档');
      const imageAlt = image?.frame ? '的实机画面' : image?.preview ? '的演示原片封面' :
        image?.reference ? '对应的对战复制品外观' : image?.rule ? '所在对战的规则图标' : '的游戏图标';
      const picture = image ? {kind: image.frame || image.preview ? 'scene' : 'icon', sourceType: image.frame ? 'gameplay_frame' :
        image.preview ? 'video_cover' : image.rule ? 'rule_icon' : image.reference ? 'replica_asset' : 'game_asset',
        path: 'assets/splatoon-weapons/' + image.file + '.' + (data.imageFormat || 'webp'), alt: row.name + imageAlt,
        width: image.frame || image.preview ? 320 : 144, height: image.frame || image.preview ? 180 : 144, background: '#edf1e8', caption: imageSource,
        sourceName: image.frame || image.preview ? image.credit : archives[g], sourcePageUrl: image.page || archivePages[g], assetSourceUrl: originalUrl,
        originalSha256: image.frame ? undefined : image.sha256, sourceFrameSeconds: image.frame ? image.seconds : undefined,
        retrievedAt: data.checked} : null;
      const evidenceLinks = [{label: row.sourceLabel || '任天堂 · 本作武器与操作', url: sourceUrl}];
      if (['main','sub','special'].includes(kind)) evidenceLinks.push({label: 'stat.ink · 本作配装与名称对照', url: dictionary},
        {label: g === 1 ? 'mntone · 初代配装档案' : 'Leanny · 游戏武器数据', url: kits[g]});
      if (g === 3 && kind === 'main') evidenceLinks.push({label: '任天堂 · 三代武器更新记录',
        url: 'https://www.nintendo.com/en-gb/Support/Nintendo-Switch/Game-Updates/How-to-Update-Splatoon-3-2266003.html'});
      if (row.extraSource) evidenceLinks.push(row.extraSource);
      added.push({id: row.id, name: row.name, englishName: row.en, game, category, objectGroup: groups[kind], objectType,
        publicationStatus: 'ready', researchStatus: 'documented', sourceStatus: 'official_reference', cataloguedAt: data.checked,
        catalogOrder, coreUpdateIds: [], legacyIds: [], clips: [], image: picture, tacticalProfile: profile,
        searchAliases: ['喷射战士系列', '斯普拉遁', 'Splatoon', 'Splatoon ' + g, row.ja, row.alias, row.family, row.mode,
          ...refs.flatMap(ref => [ref.name, ref.en, ref.ja, ref.alias])].filter(Boolean),
        sourceUrl, evidenceLinks, mechanic: abilityLine || action, weaponOperation: action, weaponDemo,
        weaponKit: refs.map(ref => ({id: ref.id, name: ref.name})), startingKit: kind === 'mode' && refs.length > 0, japaneseName: row.ja,
        scopeNote: row.scopeNote || (kind === 'mode' ? '适用于' + row.mode + '。' : '本作的对战装备。中文名称沿用官方译名与社区通称。')});
    }
    return {categories: Array.from(categories.values()), items: [...base.items, ...added]};
  }

  function timestamp(seconds) {
    const whole = Math.floor(seconds);
    const minutes = Math.floor(whole / 60);
    return (minutes >= 60 ? Math.floor(minutes / 60) + ':' + String(minutes % 60).padStart(2, '0') : minutes) +
      ':' + String(whole % 60).padStart(2, '0');
  }
  function watch(d) { return 'https://www.youtube.com/watch?v=' + d.video + '&t=' + d.start + 's'; }
  function player(entry) {
    const d = entry.weaponDemo;
    const label = scopes[d.scope] + ' · ' + d.subject;
    const time = timestamp(d.start);
    const original = '<a class="item-source-link" href="' + escapeHtml(watch(d)) + '" title="' + escapeHtml(d.title) + '" target="_blank" rel="noopener noreferrer">从 ' + time + ' 打开原片 ↗</a>';
    let media;
    if (d.local) {
      media = '<video controls playsinline preload="metadata" class="splatoon-clip" src="' + escapeHtml(safeUrl(d.local)) +
        '" aria-label="' + escapeHtml(label) + '"></video>';
    } else {
      media = '<button class="splatoon-play" type="button" data-splatoon-play="' + escapeHtml(entry.id) + '">' + icon('play') +
        '<span>播放演示 <small>从 ' + time + ' 开始</small></span></button>';
    }
    return '<section class="detail-section splatoon-demo"><h3>实机演示</h3><strong>' + escapeHtml(label) + '</strong>' +
      '<div class="splatoon-media">' + media + '</div><p>' + (d.local ? '无声节选 · ' : '') + escapeHtml(d.channel) + (d.date ? ' · ' + escapeHtml(d.date) : '') + '　' + original + '</p></section>';
  }
  function facts(entry) {
    const kit = entry.weaponKit;
    if (!kit) return '';
    if (!kit.length && !entry.japaneseName) return '';
    const links = kit.map((ref, i) => '<div><dt>' + (entry.startingKit ? '起始' : '') + (i === 0 ? '副武器' : '大招') + '</dt><dd><button type="button" data-action="open-item" data-id="' +
      escapeHtml(ref.id) + '">' + escapeHtml(ref.name) + ' ↗</button></dd></div>').join('');
    return '<dl class="splatoon-kit">' + links + (entry.japaneseName ? '<div><dt>日文名</dt><dd lang="ja">' +
      escapeHtml(entry.japaneseName) + '</dd></div>' : '') + '</dl>';
  }
  function activate(event) {
    const button = event.target.closest('button[data-splatoon-play]');
    if (!button) return;
    const entry = resolveTacticalItem(button.dataset.splatoonPlay);
    const d = entry?.weaponDemo;
    if (!d) return;
    const frame = document.createElement('iframe');
    frame.title = entry.name + ' · ' + d.channel + ' 实机演示';
    frame.src = 'https://www.youtube-nocookie.com/embed/' + d.video + '?start=' + d.start + '&autoplay=1&playsinline=1&rel=0';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    button.hidden = true;
    button.after(frame);
    frame.focus();
  }
  function markdown(entry) {
    if (!entry.weaponDemo) return [];
    const d = entry.weaponDemo;
    return ['## 实机演示', '', '[' + scopes[d.scope] + ' · ' + d.subject + '（' + timestamp(d.start) + '）](' + watch(d) + ')',
      [d.channel, d.date].filter(Boolean).join(' · '), '', ...(entry.weaponKit?.length ?
        entry.weaponKit.map((ref, i) => (entry.startingKit ? '起始' : '') + (i === 0 ? '副武器　' : '大招　') + ref.name).concat('') : [])];
  }
  return {merge, player, facts, activate, markdown};
})();
