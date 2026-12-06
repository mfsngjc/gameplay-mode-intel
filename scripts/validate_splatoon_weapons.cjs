const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const root = path.resolve(__dirname, '..');
const flag = process.argv.indexOf('--site-dir');
const site = flag < 0 ? root : path.resolve(root, process.argv[flag + 1]);
function json(file) {
  const target = path.join(site, file);
  return JSON.parse(fs.existsSync(target) ? fs.readFileSync(target) : zlib.gunzipSync(fs.readFileSync(target + '.gz')).toString());
}
const data = json('data/splatoon-weapons.json');
const base = json('data/tactical-items.json');
const rows = new Map(data.items.map(row => [row.id, row]));
assert.equal(rows.size, data.items.length, 'unique IDs');
const original = new Map(base.items.map(row => [row.id, row]));
const counts = [];
const media = new Set();
let clipBytes = 0;
for (const g of [1, 2, 3]) {
  const edition = data.items.filter(row => row.g === g);
  counts.push(['main', 'sub', 'special', 'gear', 'mode'].map(kind => edition.filter(row => row.kind === kind).length));
}
assert.deepEqual(counts.map(row => row.slice(0, 3)), [[91, 10, 10], [139, 13, 15], [174, 14, 19]]);
assert.ok(counts.every(row => row[3] >= 3 && row[4] >= 4));
assert.equal(data.items.filter(row => row.existing).length, 18);
for (const row of data.items) {
  assert.ok([1,2,3].includes(row.g) && row.name && row.en && row.id.startsWith('splatoon-' + row.g + '-'), row.id);
  if (row.existing) {
    assert.equal(original.get(row.id)?.name, row.name);
    assert.ok(original.get(row.id).clips.length);
    continue;
  }
  assert.ok(!original.has(row.id), row.id);
  if (row.kind === 'main' || row.sub) {
    for (const slot of ['sub','special']) {
      const member = rows.get(row[slot]);
      assert.equal(member?.g, row.g, row.id + ' cross-edition kit');
      assert.equal(member?.kind, slot, row.id + ' invalid ' + slot);
    }
  }
  if (row.kind === 'main') assert.ok(data.classes[row.type] && data.familyActions[row.familyKey], row.id);
  else assert.ok(row.mechanic && (row.kind === 'sub' || row.kind === 'special' || row.source?.startsWith('https://')), row.id);
  assert.ok(/^[a-z0-9-]+$/.test(row.image.file) && /^[0-9a-f]{64}$/.test(row.image.sha256), row.id);
  const image = fs.readFileSync(path.join(site,'assets/splatoon-weapons',row.image.file + '.' + (data.imageFormat || 'webp')));
  if (data.imageFormat === 'avif') assert.ok(image.subarray(4,28).includes('avif'), row.id);
  else assert.equal(image.subarray(8,12).toString(),'WEBP',row.id);
  const demo = row.demo;
  assert.match(demo.video, /^[a-zA-Z0-9_-]{11}$/);
  const video = data.videos[demo.video];
  assert.ok(video?.title && video.channel && demo.subject && ['exact','main','family','mode'].includes(demo.scope),row.id);
  assert.ok(Number.isInteger(demo.start) && demo.start >= 0 && (!video.duration || demo.start < video.duration),row.id);
  media.add(demo.video + '@' + demo.start);
}
assert.deepEqual(new Set(Object.keys(data.videos)), new Set(data.items.filter(row => row.demo).map(row => row.demo.video)));
for (const [key, file] of Object.entries(data.clipFiles || {})) {
  assert.ok(media.has(key),key);
  assert.equal(file, 'assets/splatoon-demos/' + key.replace('@','-') + '.mp4');
  const bytes = fs.statSync(path.join(site,file)).size;
  assert.ok(bytes > 2000,key);
  clipBytes += bytes;
}
if (data.clipFiles) assert.ok(clipBytes + (base.clipPolicy.videoBytes || 0) <= 5_000_000_000, 'HD item media budget');
if (process.argv.includes('--require-battle-clips')) {
  for (const row of data.items.filter(row => ['main','sub','special'].includes(row.kind))) {
    const file = row.existing ? original.get(row.id).clips[0]?.path : data.clipFiles?.[row.demo.video + '@' + row.demo.start];
    assert.ok(file && fs.existsSync(path.join(site,file)), row.id + ' requires a playable local excerpt');
  }
}
const code = file => fs.readFileSync(path.join(root,file),'utf8');
const context = vm.createContext({data, base, assert, URL, URLSearchParams, state: {query:'', view:'items', gameFilter:'all', coreUpdates:[], collected:new Set()},
  escapeHtml: s => String(s || ''), safeUrl: s => String(s || ''), icon: () => '', document: {baseURI:'http://localhost/'}});
vm.runInContext(['item-demos.js','core-updates.js','tactical-items.js','splatoon-weapons.js'].map(code).join('\n'), context);
vm.runInContext(`
  loadTacticalCatalogue(SplatoonWeapons.merge(base,data));
  assert.equal(itemArchive.entries.length, base.items.length + data.items.length - 18);
  assert.equal(new Set(itemArchive.entries.map(row=>row.catalogOrder)).size, itemArchive.entries.length);
  const find = resolveTacticalItem;
  assert.equal(find('splatoon-1-kit-dynamo-tesla').weaponKit[1].id, 'splatoon-1-inkstrike');
  assert.equal(find('splatoon-2-kit-h3reelgun-d').weaponKit[0].id,'splatoon-2-sub-kyubanbomb');
  assert.equal(find('splatoon-2-kit-clashblaster-neo').weaponKit[0].id,'splatoon-2-curling-bomb');
  assert.equal(find('splatoon-2-kit-sputtery-clear').weaponKit[1].id,'splatoon-2-special-chakuchi');
  assert.ok(find('splatoon-3-kit-petshooter-replica').weaponKit.length === 2);
  const first=find('splatoon-1-kit-wakaba');
  assert.ok(itemMatchesQuery(first,'Splattershot Jr') && itemMatchesQuery(first,'斯普拉炸弹'));
  assert.ok(SplatoonWeapons.facts(first).includes('data-id="splatoon-1-bubbler"'));
  assert.ok(tacticalItemMarkdown(first).includes('youtube.com/watch?v=') && tacticalItemMarkdown(first).includes('斯普拉炸弹'));
  for (const row of itemArchive.entries) assert.ok(itemCategory(row.category),row.id);
  state.gameFilter=splatoonSeries;
  readItemRoute(new URLSearchParams({game:splatoonSeries,edition:'3',object:'main_weapon'}));
  assert.equal(getFilteredTacticalItems().length,174);
  readItemRoute(new URLSearchParams({game:'喷射战士 2',object:'special_weapon'}));
  assert.equal(getFilteredTacticalItems().length,15);
  assert.ok(itemHash().includes('edition=2'));
  resetItemFilters();
`, context);
console.log('Splatoon verified: ' + counts.map(row => row.join('/')).join(', ') + ' kits/subs/specials/gear/mode. ' +
  media.size + ' cited video positions, ' + Object.keys(data.clipFiles || {}).length + ' packaged excerpts.');
