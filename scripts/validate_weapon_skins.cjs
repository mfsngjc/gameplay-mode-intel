/* Validate catalogue identity, media claims, attribution, dates and public references. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const gameIds = ['valorant', 'delta-force', 'call-of-duty', 'cod-mobile', 'cf-mobile', 'cfhd', 'cs2', 'apex'];
const prefixes = { valorant: /^val-/, 'delta-force': /^delta-/, 'call-of-duty': /^cod-/, 'cod-mobile': /^codm-/, 'cf-mobile': /^cfm-/, cfhd: /^cfhd-/, cs2: /^cs2-/, apex: /^apex-/ };
const read = file => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
function http(value, message) {
  assert.equal(typeof value, 'string', message);
  const url = new URL(value);
  assert.ok(['https:', 'http:'].includes(url.protocol) && !url.username && !url.password, message);
  return url;
}
function checkedImage(image, id) {
  const picture = image?.url || image?.path;
  if (picture?.startsWith('assets/weapon-skins/')) {
    assert.ok(!picture.includes('..') && !picture.includes('\\'), id + ' image path');
    const file = path.resolve(root, picture);
    assert.ok(file.startsWith(path.join(root, 'assets', 'weapon-skins') + path.sep) && fs.statSync(file).isFile());
    assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'), image.sha256, id + ' archived image hash');
  } else http(picture, id + ' image');
  http(image?.sourcePageUrl, id + ' picture attribution');
  const source = http(image?.assetSourceUrl, id + ' original image');
  assert.ok(['official', 'game_asset', 'community'].includes(image.sourceType), id + ' image source type');
  if (image.identificationSources) {
    assert.ok(Array.isArray(image.identificationSources) && image.identificationSources.length > 0, id + ' evidence list');
    for (const reference of image.identificationSources) {
      assert.ok(reference.title?.trim(), id + ' picture evidence title');
      http(reference.url, id + ' picture evidence URL');
    }
  }
  return source;
}
const manifest = read('data/weapon-skins/manifest.json');
assert.equal(manifest.schemaVersion, 1);
assert.deepEqual(manifest.games.map(game => game.id), gameIds);
const ids = new Set(), all = [];
for (const game of manifest.games) {
  assert.equal(game.url, 'data/weapon-skins/' + game.id + '.json');
  const data = read(game.url);
  assert.equal(data.schemaVersion, 1);
  assert.equal(data.game, game.id);
  assert.ok(!Number.isNaN(Date.parse(data.updatedAt)), game.id + ' source timestamp');
  const ready = data.skins.filter(skin => skin.publicationStatus === 'ready');
  assert.equal(ready.length, game.count, game.id + ' manifest count');
  if (game.id === 'cfhd' && data.coverage.communityImageReview) {
    const review = data.coverage.communityImageReview;
    const published = ready.flatMap(skin => skin.chromas);
    const verified = data.skins.flatMap(skin => skin.chromas);
    const pending = data.skins.flatMap(skin => skin.pendingChromas || []);
    assert.equal(ready.filter(skin => skin.image.sourceType === 'game_asset').length, review.verifiedSkinImages);
    assert.equal(verified.filter(chroma => chroma.image.sourceType === 'game_asset').length, review.verifiedChromaImages);
    assert.equal(published.length, review.publishedChromaImages);
    assert.equal(pending.length, data.coverage.pendingChromaImageCount);
    assert.equal(pending.length + verified.length, data.coverage.chromaCount);
    assert.equal(data.skins.length - ready.length + pending.length, review.unavailableCount);
    assert.equal(new Set([...verified, ...pending].map(chroma => chroma.id)).size, data.coverage.chromaCount);
    for (const chroma of verified) {
      const source = checkedImage(chroma.image, chroma.id);
      const picture = chroma.image.url;
      assert.ok(['official', 'game_asset'].includes(chroma.image.sourceType));
      if (chroma.image.sourceType === 'game_asset') {
        assert.equal(source.hostname, 'www.crossfirehd.com', chroma.id + ' CFHD resource host');
      }
      assert.equal(chroma.displayIcon, picture);
      assert.equal(chroma.fullRender, picture);
      assert.equal(chroma.imageUrl, picture);
    }
  }
  for (const skin of ready) {
    assert.match(skin.id, prefixes[game.id], skin.id + ' prefix');
    assert.ok(!ids.has(skin.id), skin.id + ' duplicate identity'); ids.add(skin.id);
    assert.equal(skin.game, game.id);
    for (const field of ['name', 'weaponId', 'weaponName', 'sourceName', 'sourceId', 'region', 'firstSeenAt']) {
      assert.ok(typeof skin[field] === 'string' && skin[field].trim(), skin.id + ' missing ' + field);
    }
    assert.ok(['gun', 'melee'].includes(skin.weaponType), skin.id + ' type');
    assert.ok(['unverified', 'confirmed', 'scheduled'].includes(skin.releaseDateStatus), skin.id + ' release status');
    if (skin.releaseDateStatus === 'unverified') assert.equal(skin.releaseDate, null, skin.id + ' unknown release must stay null');
    else {
      assert.match(skin.releaseDate, /^\d{4}-\d{2}-\d{2}$/, skin.id + ' release date');
      assert.ok(skin.timingNote || skin.dateEvidence || skin.releaseDateEvidence, skin.id + ' date evidence');
    }
    http(skin.sourceUrl, skin.id + ' source');
    checkedImage(skin.image, skin.id);
    for (const field of ['chromas', 'levels', 'media']) assert.ok(Array.isArray(skin[field]), skin.id + ' ' + field);
    const levelIds = new Set(skin.levels.map(level => level.id)), chromaIds = new Set(skin.chromas.map(chroma => chroma.id));
    assert.equal(levelIds.size, skin.levels.length, skin.id + ' duplicate levels');
    assert.equal(chromaIds.size, skin.chromas.length, skin.id + ' duplicate chromas');
    const mediaIds = new Set();
    for (const media of skin.media) {
      assert.ok(media.id && !mediaIds.has(media.id), skin.id + ' duplicate media'); mediaIds.add(media.id);
      const mediaUrl = http(media.url, skin.id + ' media');
      http(media.sourcePageUrl, skin.id + ' video attribution');
      assert.ok(media.sourceName && ['official', 'community'].includes(media.sourceType), skin.id + ' video origin');
      assert.ok(['mp4', 'youtube', 'bilibili', 'gif'].includes(media.provider), skin.id + ' provider');
      assert.ok(['preview', 'showcase', 'inspect', 'equip', 'reload', 'fire', 'ads', 'finisher'].includes(media.kind), skin.id + ' action');
      if (media.levelId) assert.ok(levelIds.has(media.levelId), skin.id + ' dangling level');
      if (media.chromaId) assert.ok(chromaIds.has(media.chromaId), skin.id + ' dangling chroma');
      if (media.provider === 'mp4') assert.match(mediaUrl.pathname, /\.mp4$/i, skin.id + ' playable MP4 reference');
      if (media.provider === 'gif') assert.match(mediaUrl.pathname, /\.gif$/i, skin.id + ' animation reference');
      if (media.kind === 'inspect' || (media.contains || media.containsActions || []).includes('inspect')) {
        assert.ok(media.reviewStatus !== 'metadata_only', skin.id + ' unreviewed inspect claim');
      }
    }
    all.push(skin);
  }
  assert.equal(ready.filter(skin => skin.weaponType === 'melee').length, game.meleeCount);
  assert.equal(ready.filter(skin => skin.media.some(media => ['mp4', 'youtube', 'bilibili'].includes(media.provider))).length, game.withVideoCount);
  assert.equal(ready.filter(skin => skin.media.some(media => media.provider === 'gif')).length, game.withAnimationCount);
}
assert.equal(all.length, manifest.total);
const modes = read('data/modes.json'), updates = read('data/core-updates.json');
assert.ok(!modes.some(entry => ids.has(entry.id) || entry.contentKind === 'weapon_skin'));
assert.ok(!updates.some(entry => ids.has(entry.id) || entry.contentKind === 'weapon_skin'));

// Exercise real filters, escaping, provider validation and conservative inspection classification.
const context = vm.createContext({
  URL, URLSearchParams, document: { baseURI: 'http://127.0.0.1:4173/index.html' },
  state: { query: '', collected: new Set() },
  escapeHtml: value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])),
  icon: () => '', detailButton: () => '',
});
vm.runInContext(fs.readFileSync(path.join(root, 'weapon-skins.js'), 'utf8') + '\nglobalThis.testSkins = WeaponSkins;', context);
const api = context.testSkins;
const normal = all.map(skin => api.normalise(skin, skin.game));
const filters = { game: 'valorant', type: 'melee', weapon: 'all', rarity: 'all' };
assert.equal(api.filterEntries(normal, filters, '').length, manifest.games[0].meleeCount);
assert.ok(api.filterEntries(normal, { ...filters, type: 'all' }, 'RGX 狂徒').length > 0, 'Chinese/English cross-field search');
for (const alias of ['希尔', '恶灵', '动力小子']) assert.ok(api.filterEntries(normal,
  { ...filters, game: 'apex' }, alias).length > 0, 'Apex heirloom Chinese search: ' + alias);
assert.ok(api.filterEntries(normal, filters, '').some(skin => api.mediaList(skin).some(api.containsInspect)), 'reviewed inspect sample available');
assert.equal(api.containsInspect({ kind: 'preview', reviewStatus: 'metadata_only' }), false);
assert.equal(api.isVideo({ provider: 'gif' }), false, 'GIF animations must not inflate video coverage');
assert.equal(api.isVideo({ provider: 'mp4' }), true);
const gifSample = api.normalise({ ...all[0], id: 'gif-sample', media: [{ id: 'gif', provider: 'gif', kind: 'inspect',
  url: 'https://example.com/inspect.gif', sourcePageUrl: 'https://example.com/article', reviewStatus: 'source_confirmed' }] }, 'cf-mobile');
assert.equal(api.mediaList(gifSample).some(api.isVideo), false);
assert.equal(api.mediaList(gifSample).some(api.containsInspect), true);
assert.ok(api.detail(gifSample).includes('id="skinAnimation"'), 'Inspection GIF is displayed without a video iframe');
assert.equal(api.mediaList({ media: [{ provider: 'gif', url: 'https://example.com/inspect.gif.js' }] }).length, 0);
assert.equal(api.link('javascript:alert(1)'), '');
assert.equal(api.link('https://user:password@example.com/x'), '');
assert.equal(api.providerId({ provider: 'youtube', url: 'https://youtube.com.evil.example/watch?v=abcdefghijk' }), '');
assert.equal(api.providerId({ provider: 'bilibili', url: 'https://bilibili.com.evil.example/video/BV11jdbB8EsB/' }), '');
assert.ok(!api.card(api.normalise({ ...all[0], name: '<img src=x onerror=alert(1)>' }, 'valorant')).includes('<img src=x'));
for (const file of ['weapon-skins.js', 'workspace.js', 'app.js', 'core-updates.js']) new vm.Script(fs.readFileSync(path.join(root, file), 'utf8'), { filename: file });
const integration = vm.createContext({
  assert, rawModes: modes, rawUpdates: updates, catalogue: read('data/tactical-items.json'), allSkins: all,
  URL, URLSearchParams, document: { querySelector: () => ({}), baseURI: 'http://127.0.0.1:4173/index.html' },
  localStorage: { getItem: () => '[]' }, location: { search: '' },
});
vm.runInContext(['weapon-skins.js', 'core-updates.js', 'tactical-items.js', 'app.js', 'ff-patches.js'].map(file =>
  fs.readFileSync(path.join(root, file), 'utf8')).join('\n') + '\n' +
  fs.readFileSync(path.join(root, 'workspace.js'), 'utf8').replace(/initWorkspace\(\);\s*$/, ''), integration);
vm.runInContext([
  "loadTacticalCatalogue(catalogue); state.coreUpdates = rawUpdates.map(normalizeCoreUpdate);",
  "state.modes = [...rawModes.map(mode => ({...mode, kind:'modes'})), ...modeCoreUpdates()];",
  "const baseline = state.modes.length;",
  "WeaponSkins.archive.entries = allSkins.map(skin => WeaponSkins.normalise(skin, skin.game));",
  "state.entries = [...state.modes, ...itemArchive.entries, ...WeaponSkins.archive.entries];",
  "state.modeView = 'theme';",
  "assert.deepEqual(new Set(getFilteredEntries().map(entry => entry.id)), new Set(rawModes.map(entry => entry.id)), 'Theme library contains only modes');",
  "state.modeView = 'updates';",
  "assert.deepEqual(new Set(getFilteredEntries().map(entry => entry.id)), new Set(modeCoreUpdates().map(entry => entry.id)), 'Update library contains only core updates');",
  "assert.equal(state.modes.length, baseline, 'Mode statistics remain independent');",
  "const chosen = WeaponSkins.archive.entries.find(skin => skin.skinGame === 'valorant');",
  "state.collected.add(chosen.id); state.view = 'collection'; state.contentFilter = 'skin';",
  "assert.equal(getFilteredEntries().length, 1, 'Skin-only collection filter');",
  "state.gameFilter = chosen.game;",
  "assert.equal(getFilteredEntries()[0].id, chosen.id, 'Collected skin game filter');",
  "const markdown = modeToMarkdown(chosen);",
  "assert.ok(markdown.includes('资料类型：武器外观') && markdown.includes(chosen.sourceUrl));",
  "assert.ok(!markdown.includes('核心玩法：'), 'Cosmetics export must not invent gameplay categories');",
  "const canvas = buildCanvas([chosen]);",
  "assert.equal(canvas.nodes[0].id, chosen.id);",
  "assert.equal(canvas.nodes[0].text, markdown, 'Canvas keeps cosmetic attribution and media');"
].join('\n'), integration);
console.log('Weapon cosmetics validated: ' + all.length + ' records across ' + gameIds.length + ' games; identity, dates, provenance, media, filters, URL safety, independent mode counts, favorites and exports passed.');
