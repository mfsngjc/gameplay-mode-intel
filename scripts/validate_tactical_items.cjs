#!/usr/bin/env node
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const siteIndex = process.argv.indexOf('--site-dir');
const mediaRoot = siteIndex < 0 ? root : path.resolve(process.argv[siteIndex + 1]);
const pictureRoot = fs.existsSync(path.join(mediaRoot, 'index.html')) ? mediaRoot : root;
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const catalogue = JSON.parse(fs.readFileSync(path.join(mediaRoot, 'data/tactical-items.json'), 'utf8'));
const updates = JSON.parse(read('data/core-updates.json'));
const modes = JSON.parse(read('data/modes.json'));
const categories = new Set(catalogue.categories.map((entry) => entry.id));
assert.ok(catalogue.items.length >= 136);
if (mediaRoot === root) assert.ok(catalogue.items.filter(entry => entry.id.startsWith('splatoon-')).length >= 18);
assert.equal(catalogue.clipPolicy.coverage, catalogue.items.length);
assert.equal(categories.size, catalogue.categories.length, 'Unique functional categories');
assert.ok(categories.size >= 14);
const ids = new Set(modes.map((entry) => entry.id));
const linked = new Set();
const communityImageIds = new Set(['prop-o-matic', 'decoy', 'shadow-stone', 'nimbus-cloud-kintoun',
  'crash-pad-jr', 'shadow-tracker', 'chug-cannon', 'flowberry-fizz', 'hunters-cloak',
  'geyser', 'volcanic-vent', 'disguise-booth'].map((slug) => 'fortnite-item-' + slug));
const communityHosts = new Set(['www.everyeye.it', 'fortnite.gs', 'www.pcgamer.com', 'www.eurogamer.de',
  'www.sportskeeda.com', 'www.invenglobal.com', 'www.gamesradar.com', 'us.millenium.gg']);
const communityAssetHosts = new Set(['images.everyeye.it', 'cdn.source.gs', 'cdn.mos.cms.futurecdn.net',
  'assets.reedpopcdn.com', 'staticg.sportskeeda.com', 'static.invenglobal.com', 'static1-us.millenium.gg']);

const officialReferenceHosts = new Set(['www.fortnite.com', 'dev.epicgames.com', 'communities.epicgames.com',
  'www.nintendo.com', 'www.nintendo.co.jp']);
const nintendoImageFolders = new Map([
  ['https://www.nintendo.co.jp/wiiu/agmj/customize/index.html', 'https://www.nintendo.co.jp/wiiu/agmj/customize/images/'],
  ['https://www.nintendo.com/jp/switch/aab6a/customize/index.html', 'https://www.nintendo.com/jp/switch/aab6a/assets/images/'],
  ['https://www.nintendo.com/hk/switch/av5ja/customize/index.html', 'https://www.nintendo.com/hk/switch/av5ja/assets/images/customize/pc/buki/card/']
]);
const nintendoChannels = new Set(['UCTGrY8-f-oywn7QRTKyKllg', 'UCGIY_O-8vW4rfX98KlMkvRg', 'UCLl3d2fFXyh6V4A2hia25Kg']
  .map(id => 'https://www.youtube.com/channel/' + id));
const isEpicPressFile = url => url.hostname === 'epicgames.ent.box.com' &&
  /^\/s\/[a-z0-9]+\/file\/\d+$/.test(url.pathname);
const clipPaths = new Set();
function validateClip(entry) {
  assert.equal(entry.clips?.length, 1, entry.id + ': one reviewed excerpt');
  for (const clip of entry.clips) {
    for (const key of ['id', 'title', 'caption', 'sourceName', 'sourceTitle', 'versionLabel']) assert.ok(clip[key]?.trim(), entry.id + ': clip.' + key);
    assert.ok(['official', 'community'].includes(clip.sourceType));
    assert.ok(['gameplay', 'in_engine_demo'].includes(clip.footageKind));
    const source = new URL(clip.sourceUrl);
    assert.equal(source.protocol, 'https:');
    const pressFootage = isEpicPressFile(source);
    if (pressFootage) {
      assert.equal(clip.sourceType, 'official');
      assert.equal(clip.sourceName, 'Epic Games');
      assert.equal(clip.footageKind, 'in_engine_demo');
    } else if (source.hostname === 'x.com') {
      assert.match(source.pathname, /^\/SplatoonJP\/status\/\d+$/);
      assert.equal(clip.sourceChannelUrl, 'https://x.com/SplatoonJP');
      assert.equal(clip.sourceType, 'official');
    } else {
      assert.equal(source.hostname, 'www.youtube.com');
      assert.match(source.searchParams.get('v'), /^[a-zA-Z0-9_-]{11}$/);
      if (nintendoImageFolders.has(entry.image?.sourcePageUrl)) {
        assert.equal(clip.sourceType === 'official', nintendoChannels.has(clip.sourceChannelUrl),
          entry.id + ': distinguish Nintendo channels and community footage');
      }
    }
    if (updates.some(u => (u.videos || []).some(v => v.url === clip.sourceUrl && v.sourceType === 'official'))) assert.equal(clip.sourceType, 'official', entry.id + ': preserve verified official source');
    assert.match(clip.sourcePublishedAt, /^\d{4}-\d{2}-\d{2}$/);
    for (const key of ['capturedAt', 'reviewedAt']) {
      assert.ok(Number.isFinite(Date.parse(clip[key])) && Date.parse(clip[key]) <= Date.now() + 60000);
    }
    assert.equal(clip.reviewedBy, 'primary-agent');
    assert.ok(clip.sourceStartSeconds >= 0 && clip.sourceEndSeconds <= clip.sourceDurationSeconds + .5);
    assert.ok(clip.durationSeconds > 0 && clip.durationSeconds <= 20);
    if (!pressFootage) assert.ok(clip.durationSeconds >= 5);
    if (clip.baseSha256) {
      assert.match(clip.baseSha256, /^[a-f0-9]{64}$/);
      assert.ok(Number.isFinite(Date.parse(clip.encodedAt)));
      for (const size of [clip.width, clip.height]) assert.ok(Number.isInteger(size) && size > 0 && size % 2 === 0);
      assert.ok(clip.frameRate > 0 && clip.frameRate <= 60.01);
    } else {
      assert.equal(clip.width, 960); assert.equal(clip.height, 540); assert.equal(clip.frameRate, 24);
    }
    const tolerance = clip.baseSha256 ? 1 / clip.frameRate + .002 : .02;
    assert.ok(Math.abs(clip.sourceEndSeconds - clip.sourceStartSeconds - clip.durationSeconds) < tolerance);
    assert.equal(clip.codec, 'h264'); assert.equal(clip.hasAudio, false);
    assert.ok(clip.posterTimeSeconds >= 0 && clip.posterTimeSeconds < clip.durationSeconds);
    assert.match(clip.path, /^assets\/tactical-demos\/[a-z0-9-]+\.mp4$/);
    assert.match(clip.posterPath, /^assets\/tactical-demos\/[a-z0-9-]+-poster\.jpg$/);
    for (const [file, digest] of [[clip.path, clip.sha256], [clip.posterPath, clip.posterSha256]]) {
      assert.ok(!clipPaths.has(file), 'One asset path per item: ' + file); clipPaths.add(file);
      const bytes = fs.readFileSync(path.join(mediaRoot, file));
      assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), digest, file + ': integrity');
      if (file.endsWith('.mp4')) {
        assert.equal(bytes.length, clip.byteSize); assert.ok(bytes.includes(Buffer.from('avc1')));
        const atoms = []; let offset = 0;
        while (offset + 8 <= bytes.length) {
          const size = bytes.readUInt32BE(offset); const type = bytes.toString('ascii', offset + 4, offset + 8);
          assert.ok(size >= 8 && offset + size <= bytes.length, file + ': valid MP4 atom');
          atoms.push(type); offset += size;
        }
        assert.equal(offset, bytes.length); assert.equal(atoms[0], 'ftyp');
        assert.ok(atoms.includes('moov') && atoms.includes('mdat') && atoms.indexOf('moov') < atoms.indexOf('mdat'), file + ': streamable MP4');
      } else {
        assert.equal(bytes.readUInt16BE(0), 0xffd8); assert.equal(bytes.readUInt16BE(bytes.length - 2), 0xffd9);
      }
    }
  }
}

assert.equal(catalogue.imagePolicy.officialFirst, true);
assert.equal(catalogue.imagePolicy.communityFallback.authorizedAt, '2026-10-12');
for (const entry of catalogue.items) {
  assert.ok(!ids.has(entry.id), 'Unique object ID: ' + entry.id); ids.add(entry.id);
  for (const key of ['name', 'englishName', 'game', 'mechanic', 'objectType', 'sourceUrl']) assert.ok(entry[key]?.trim(), entry.id + ': ' + key);
  assert.ok(categories.has(entry.category));
  assert.ok(['equipment', 'vehicle', 'world', 'creative', 'sub_weapon', 'special_weapon'].includes(entry.objectGroup));
  assert.equal(entry.publicationStatus, 'ready', 'Ready means catalogue inclusion, not completed research');
  assert.ok(['documented', 'catalogued'].includes(entry.researchStatus));
  const source = new URL(entry.sourceUrl);
  assert.equal(source.protocol, 'https:');
  if (entry.sourceStatus === 'official_reference') assert.ok(officialReferenceHosts.has(source.hostname));
  else assert.equal(entry.sourceStatus, 'community_reference');
  validateClip(entry);
  const picture = entry.image;
  assert.ok(picture, entry.id + ': has a recognizable image');
  for (const key of ['caption', 'alt', 'sourceName', 'retrievedAt']) assert.ok(picture[key]?.trim(), entry.id + ': image.' + key);
  assert.match(picture.path, /^assets\/tactical-items\/[a-z0-9-]+\.(png|jpg|webp)$/);
  assert.match(picture.background, /^#[0-9a-f]{6}$/i);
  assert.ok(picture.width >= 200 && picture.height >= 200, entry.id + ': usable source resolution');
  assert.ok(['icon', 'art', 'scene', 'group'].includes(picture.kind));
  const imageSource = new URL(picture.sourcePageUrl), asset = new URL(picture.assetSourceUrl);
  assert.equal(imageSource.protocol, 'https:'); assert.equal(asset.protocol, 'https:');
  if (picture.sourceType === 'official') {
    if (isEpicPressFile(asset)) {
      assert.equal(imageSource.hostname, 'epic-games-france.prezly.com');
      assert.equal(picture.kind, 'scene');
      const clip = entry.clips.find(clip => clip.sourceUrl === picture.assetSourceUrl);
      assert.ok(clip, entry.id + ': source footage for the image');
      assert.ok(Number.isFinite(picture.sourceFrameSeconds) &&
        picture.sourceFrameSeconds >= clip.sourceStartSeconds &&
        picture.sourceFrameSeconds < clip.sourceEndSeconds);
    } else if (nintendoImageFolders.has(imageSource.href)) {
      assert.ok(asset.href.startsWith(nintendoImageFolders.get(imageSource.href)) && asset.pathname.endsWith('.png'));
      assert.match(picture.originalSha256, /^[0-9a-f]{64}$/);
    } else {
      assert.ok(['www.fortnite.com', 'dev.epicgames.com'].includes(imageSource.hostname));
      assert.ok(['cdn2.unrealengine.com', 'd1iv7db44yhgxn.cloudfront.net'].includes(asset.hostname));
    }
    assert.ok(!communityImageIds.has(entry.id));
  } else {
    assert.equal(picture.sourceType, 'community');
    assert.ok(communityImageIds.has(entry.id), 'Community image exception is limited to reviewed official gaps');
    assert.ok(communityHosts.has(imageSource.hostname)); assert.ok(communityAssetHosts.has(asset.hostname));
    assert.ok(picture.officialImageGap?.trim()); assert.ok(picture.officialSourcesChecked.length);
    for (const checked of picture.officialSourcesChecked) assert.ok(['www.fortnite.com', 'dev.epicgames.com'].includes(new URL(checked).hostname));
  }
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(pictureRoot, picture.path))).digest('hex'), picture.sha256,
    entry.id + ': image file integrity');
  assert.equal(entry.researchStatus === 'documented', Boolean(entry.tacticalProfile || entry.coreUpdateIds.length));
  if (entry.tacticalProfile) {
    const profile = entry.tacticalProfile;
    assert.equal(profile.englishName, entry.englishName);
    for (const key of ['role', 'operation', 'effect', 'acquisition', 'limits']) assert.ok(profile[key]?.trim(), entry.id + ': ' + key);
    assert.ok(Array.isArray(profile.parameters));
    assert.ok(entry.evidenceLinks.some(link => link.url === entry.sourceUrl));
    assert.ok(entry.scopeNote?.trim());
  }
  assert.deepEqual(entry.legacyIds, entry.coreUpdateIds);
  for (const id of entry.coreUpdateIds) {
    assert.ok(!linked.has(id), 'No duplicate objects for one dossier'); linked.add(id);
    const version = updates.find((version) => version.id === id);
    assert.ok(version?.tacticalProfile && version.publicationStatus === 'ready');
  }
}
assert.ok(linked.size >= 8);
assert.equal(linked.size, updates.filter(entry => entry.tacticalProfile).length);
assert.equal(catalogue.items.filter((entry) => entry.image.sourceType === 'community').length, communityImageIds.size);
assert.equal(catalogue.items.filter((entry) => entry.sourceStatus === 'community_reference').length, 3);
assert.equal(new Set(catalogue.items.map((entry) => entry.catalogOrder)).size, catalogue.items.length);
const dom = new Map();
function element(selector) {
  if (!dom.has(selector)) dom.set(selector, { innerHTML: '', value: '', hidden: false, textContent: '',
    classList: { toggle() {} }, setAttribute() {}, insertAdjacentHTML() {} });
  return dom.get(selector);
}
const context = vm.createContext({ assert, catalogue, updates, modes, URL, URLSearchParams,
  document: { querySelector: element, querySelectorAll: () => [], addEventListener() {}, baseURI: 'http://127.0.0.1:4173/index.html' },
  localStorage: { getItem: () => '[]', setItem() {} }, location: { search: '' } });
vm.runInContext(['item-demos.js', 'weapon-skins.js', 'core-updates.js', 'tactical-items.js', 'app.js', 'ff-patches.js'].map(read).join('\n') +
  '\n' + read('workspace.js').replace(/initWorkspace\(\);\s*$/, ''), context);
vm.runInContext(String.raw`
  const legacy = catalogue.items.find((entry) => entry.legacyIds.length);
  state.collected.add(legacy.legacyIds[0]);
  loadTacticalCatalogue(catalogue);
  state.coreUpdates = updates.map(normalizeCoreUpdate);
  const remaining = modeCoreUpdates();
  state.modes = [...modes.map((entry) => ({ ...entry, kind: 'modes' })), ...remaining];
  state.entries = [...state.modes, ...itemArchive.entries];
  const dossierIds = new Set(catalogue.items.flatMap(entry => entry.coreUpdateIds));
  assert.deepEqual(remaining.map(entry => entry.id),
    updates.filter(entry => !dossierIds.has(entry.id)).map(entry => entry.id));
  assert.equal(state.modes.filter((entry) => !isCoreUpdate(entry)).length, modes.length);
  assert.ok(state.collected.has(legacy.id));
  assert.ok(!state.collected.has(legacy.legacyIds[0]), 'Legacy favorites migrate to the object');
  assert.equal(resolveTacticalItem(legacy.legacyIds[0]).id, legacy.id);
  assert.equal(new Set(state.entries.map((entry) => entry.id)).size, state.entries.length);
  assert.ok(!state.modes.some(isTacticalItem));
  assert.ok(!state.modes.some((entry) => entry.tacticalProfile));
  state.view = 'modes'; state.query = '战术道具';
  assert.equal(getFilteredEntries().length, 0);
  state.view = 'items'; state.query = '';
  assert.equal(getFilteredEntries().length, catalogue.items.length);
  for (const category of itemArchive.categories) {
    itemArchive.category = category.id;
    assert.equal(getFilteredEntries().length, catalogue.items.filter((entry) => entry.category === category.id).length);
  }
  resetItemFilters();
  for (const group of Object.keys(itemGroupLabels)) {
    itemArchive.objectGroup = group;
    assert.equal(getFilteredEntries().length, catalogue.items.filter((entry) => entry.objectGroup === group).length);
  }
  resetItemFilters(); itemArchive.researchStatus = 'documented';
  assert.equal(getFilteredEntries().length, catalogue.items.filter(entry => entry.researchStatus === 'documented').length);
  itemArchive.researchStatus = 'catalogued';
  assert.equal(getFilteredEntries().length, catalogue.items.filter(entry => entry.researchStatus === 'catalogued').length);
  resetItemFilters();
  for (const query of ['Driftboard', 'dashboard', '漂移滑板']) {
    state.query = query; assert.equal(getFilteredEntries().length, 1); assert.equal(getFilteredEntries()[0].name, '漂移滑板');
  }
  state.query = '躲猫猫'; assert.equal(getFilteredEntries().length, 12);
  state.query = 'propomatic'; assert.equal(getFilteredEntries().length, 1);
  state.query = '位移'; assert.ok(getFilteredEntries().length > 30);
  state.query = '完全不存在的对象'; assert.equal(getFilteredEntries().length, 0);
  renderTacticalItems(); assert.match(document.querySelector('#itemGrid').innerHTML, /没有找到匹配的道具/);
  state.query = ''; renderTacticalItems();
  assert.equal((document.querySelector('#itemGrid').innerHTML.match(/<article /g) || []).length, 24);
  itemArchive.limit = catalogue.items.length; renderTacticalItems();
  assert.equal((document.querySelector('#itemGrid').innerHTML.match(/<article /g) || []).length, catalogue.items.length);
  assert.equal(document.querySelector('#loadMoreItems').hidden, true);
  state.gameFilter = 'Fortnite'; state.query = '冲击波';
  itemArchive.category = 'launch'; itemArchive.objectGroup = 'equipment'; itemArchive.researchStatus = 'documented';
  itemArchive.layout = 'list'; itemArchive.sort = 'name';
  const route = workspaceHash(legacy.id);
  const params = new URLSearchParams(route.split('?')[1]);
  assert.equal(params.get('entry'), legacy.id); assert.equal(params.get('q'), '冲击波');
  assert.ok(route.startsWith('#items?'));
  resetItemFilters(); readItemRoute(params);
  assert.equal(itemArchive.category, 'launch'); assert.equal(itemArchive.objectGroup, 'equipment');
  assert.equal(itemArchive.researchStatus, 'documented'); assert.equal(itemArchive.layout, 'list'); assert.equal(itemArchive.sort, 'name');
  readItemRoute(new URLSearchParams('category=bad&status=bad&object=bad&sort=bad'));
  assert.equal(itemArchive.category, 'all'); assert.equal(itemArchive.researchStatus, 'all'); assert.equal(itemArchive.objectGroup, 'all');
  resetItemFilters(); state.query = ''; state.gameFilter = 'all';
  const dialogListeners = {};
  let pauses = 0;
  let stoppedFrames = 0;
  const playButton = {hidden: true, matches: selector => selector === '[data-splatoon-play]'};
  const demoDialog = { open: true, addEventListener(type, handler) { dialogListeners[type] = handler; },
    querySelectorAll(selector) { return selector === '.splatoon-media iframe'
      ? [{ previousElementSibling: playButton, remove() { stoppedFrames++; } }]
      : [{ pause() { pauses++; } }]; } };
  ItemDemos.bind(demoDialog);
  dialogListeners.close();
  assert.equal(pauses, 0, 'A delayed close from the previous item leaves the newly opened video playing');
  assert.equal(stoppedFrames, 0);
  demoDialog.open = false; dialogListeners.close();
  assert.equal(pauses, 1, 'Closing the current detail pauses its video');
  assert.equal(stoppedFrames, 1);
  assert.equal(playButton.hidden, false, 'A stopped online video can be replayed');
  const splatoon = itemArchive.entries.filter(entry => entry.id.startsWith('splatoon-'));
  if (splatoon.length) {
    const editions = new Set(splatoon.map(entry => entry.game));
    assert.equal(editions.size, 3);
    state.gameFilter = splatoonSeries;
    assert.equal(getFilteredTacticalItems().length, splatoon.length);
    renderTacticalItems();
    const familyButtons = document.querySelector('#itemGameButtons').innerHTML;
    assert.ok(familyButtons.includes(splatoonSeries) && !familyButtons.includes('喷射战士 2'));
    assert.ok(document.querySelector('#itemEditionButtons').innerHTML.includes('全部代数'));
    assert.equal(document.querySelector('#itemEditionField').hidden, false);
    for (const game of editions) {
      for (const [group, query] of [['sub_weapon', '斯普拉遁 副武器'], ['special_weapon', '喷射战士 大招']]) {
        state.gameFilter = 'all'; readItemRoute(new URLSearchParams({game}));
        assert.equal(state.gameFilter, splatoonSeries);
        assert.equal(splatoonEditions[itemArchive.edition], game);
        state.query = query; itemArchive.objectGroup = group;
        const expected = splatoon.filter(entry => entry.game === game && entry.objectGroup === group);
        assert.ok(expected.length >= 3);
        assert.deepEqual(getFilteredTacticalItems().map(entry => entry.id), expected.map(entry => entry.id));
        renderTacticalItems();
        assert.ok(document.querySelector('#itemObjectSelect').innerHTML.includes(itemGroupLabels[group]));
        const params = new URLSearchParams(itemHash(expected[0].id).split('?')[1]);
        assert.equal(params.get('game'), splatoonSeries); assert.equal(splatoonEditions[params.get('edition')], game);
        assert.equal(params.get('object'), group);
        resetItemFilters(); readItemRoute(params); assert.equal(itemArchive.objectGroup, group);
      }
    }
    state.query = 'Splatoon 3'; state.gameFilter = 'all'; resetItemFilters();
    assert.ok(getFilteredTacticalItems().length >= 4);
    assert.ok(getFilteredTacticalItems().every(entry => entry.game === '喷射战士 3'));
    state.query = '';
  }
  for (const entry of itemArchive.entries) {
    const md = modeToMarkdown(entry), html = tacticalItemDetail(entry), card = tacticalCard(entry);
    assert.ok(md.includes(entry.sourceUrl) && md.includes(entry.englishName));
    assert.match(md, /资料类型：主题道具/);
    assert.doesNotMatch(html + card + md, /undefined|NaN/);
    assert.equal(buildCanvas([entry]).nodes[0].text, md);
    assert.ok(html.includes(entry.image.path) && card.includes(entry.image.path));
    assert.ok(html.includes(entry.image.sourcePageUrl.replace(/&/g, '&amp;')));
    const imageLink = Number.isFinite(entry.image.sourceFrameSeconds) ?
      new URL(entry.image.path, document.baseURI).href : entry.image.assetSourceUrl;
    assert.ok(md.includes(imageLink) && md.includes(entry.image.caption));
    assert.match(card, /loading="lazy"/);
    assert.match(html, /<video [^>]*controls playsinline muted preload="none"/);
    assert.ok(html.includes(entry.clips[0].width + ' × ' + entry.clips[0].height));
    assert.ok(html.includes('?v=' + entry.clips[0].sha256.slice(0, 16)));
    assert.doesNotMatch(html, /<video [^>]*autoplay/);
    assert.ok(html.includes(entry.clips[0].path) && html.includes(entry.clips[0].posterPath));
    assert.ok(md.includes(entry.clips[0].path) && md.includes(entry.clips[0].sourceUrl));
    assert.ok(md.includes(entry.clips[0].versionLabel));
    if (entry.image.sourceType === 'community') assert.match(html, /官方缺图补充 · 社区来源/);
    if (entry.researchStatus === 'catalogued') {
      assert.match(html, /详录待补/); assert.match(md, /待补资料/);
      assert.doesNotMatch(html + md, /官方图片与实机截图.*待/);
    } else if (entry.tacticalProfile && !entry.coreUpdateIds.length) {
      for (const text of [entry.tacticalProfile.operation, entry.tacticalProfile.effect, entry.tacticalProfile.limits, entry.scopeNote]) {
        assert.ok(html.includes(text) && md.includes(text), entry.id + ': standalone edition mechanics');
      }
      assert.doesNotMatch(html + md, /详录待补|待补资料/);
      assert.ok(html.includes(entry.image.assetSourceUrl));
    } else {
      const version = itemVersions(entry)[0];
      assert.ok(html.includes(version.videos[0].url.replace(/&/g, '&amp;')));
      assert.ok(md.includes(version.tacticalProfile.limits));
      for (const shot of version.screenshots || []) assert.ok(html.includes(shot.path));
    }
  }
  const unsafe = {...itemArchive.entries[0], name:'<img src=x onerror=alert(1)>'};
  assert.doesNotMatch(tacticalCard(unsafe), /<img src=x/);
  state.view = 'collection'; state.contentFilter = 'item';
  assert.deepEqual(getFilteredEntries().map((entry) => entry.id), [legacy.id]);
  state.contentFilter = 'mode'; assert.equal(getFilteredEntries().length, 0);
  state.contentFilter = 'core_update'; assert.equal(getFilteredEntries().length, 0);
  state.contentFilter = 'all'; assert.equal(getFilteredEntries().length, 1);
`, context);
assert.equal(clipPaths.size, catalogue.items.length * 2);
for (const file of ['item-demos.js', 'tactical-items.js', 'tactical-items.css', 'data/tactical-items.json']) assert.ok(read('scripts/build_public_site.py').includes("'" + file + "'"));
assert.ok(read('scripts/build_public_site.py').includes("'assets/tactical-items'"));
assert.ok(read('scripts/build_public_site.py').includes("'assets/tactical-demos'"));
assert.ok(read('index.html').includes('data-view="items"'));
assert.ok(!read('index.html').includes('tactical-shortcut'));
console.log('Tactical catalogue passed: ' + catalogue.items.length + ' illustrated objects with local video excerpts, ' +
  categories.size + ' categories and ' + linked.size + ' linked dossiers; image integrity, attribution, separation, search, filters, favorites, and exports.');
