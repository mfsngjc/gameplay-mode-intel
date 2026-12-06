#!/usr/bin/env node
// Validate the 5-game hero/agent/operator catalogue, skill descriptions, portraits, and reference videos.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const payload = JSON.parse(fs.readFileSync(path.join(root, 'data/heroes.json'), 'utf8'));

assert.equal(payload.schemaVersion, 1, 'Expected schemaVersion 1');
assert.ok(Array.isArray(payload.games) && payload.games.length === 5, 'Expected 5 games in data/heroes.json');

const expectedGames = ['overwatch', 'apex', 'delta-force', 'deadlock', 'valorant'];
assert.deepEqual(
  payload.games.map(g => g.id).sort(),
  [...expectedGames].sort(),
  'All 5 requested games must be present'
);

const gameMap = new Map(payload.games.map(g => [g.id, g]));
for (const g of payload.games) {
  assert.ok(g.name && g.roles?.length, g.id + ': missing game name or roles');
}

assert.ok(Array.isArray(payload.heroes) && payload.heroes.length >= 120, 'Expected full multi-game hero roster');
const seenIds = new Set();

for (const hero of payload.heroes) {
  assert.ok(hero.id && /^[a-z0-9-]+$/.test(hero.id), 'Invalid hero id: ' + hero.id);
  assert.ok(!seenIds.has(hero.id), 'Duplicate hero id: ' + hero.id);
  seenIds.add(hero.id);

  const g = gameMap.get(hero.gameId);
  assert.ok(g, hero.id + ': unknown gameId ' + hero.gameId);
  assert.equal(hero.game, g.name, hero.id + ': game display name mismatch');
  assert.ok(g.roles.some(r => r.id === hero.role), hero.id + ': invalid role ' + hero.role);
  assert.ok(hero.roleLabel && /[\u4e00-\u9fff]/.test(hero.roleLabel), hero.id + ': missing Chinese roleLabel');
  assert.ok(typeof hero.name === 'string' && hero.name.trim(), hero.id + ': missing hero name');
  assert.ok(typeof hero.summary === 'string' && /[\u4e00-\u9fff]/.test(hero.summary), hero.id + ': missing Chinese summary');
  assert.ok(typeof hero.sourceUrl === 'string' && /^https:\/\//.test(hero.sourceUrl), hero.id + ': missing https sourceUrl');

  assert.ok(typeof hero.portrait === 'string' && hero.portrait.trim(), hero.id + ': missing portrait');
  if (!/^https?:\/\//.test(hero.portrait)) {
    const p = path.join(root, hero.portrait);
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 200, hero.id + ': missing local portrait ' + hero.portrait);
  }

  assert.ok(Array.isArray(hero.abilities) && hero.abilities.length >= 2, hero.id + ': expected >= 2 abilities');
  for (const [i, ab] of hero.abilities.entries()) {
    assert.ok(typeof ab.name === 'string' && ab.name.trim(), `${hero.id} ability[${i}]: missing name`);
    assert.ok(typeof ab.description === 'string' && /[\u4e00-\u9fff]/.test(ab.description), `${hero.id} ability[${i}]: missing Chinese description`);
    if (ab.videoUrl) {
      if (ab.videoUrl.startsWith('assets/hero-skill-clips/')) {
        const vp = path.join(root, ab.videoUrl);
        assert.ok(fs.existsSync(vp) && fs.statSync(vp).size > 20000, `${hero.id} ability[${i}]: missing local clip ${ab.videoUrl}`);
      } else {
        assert.match(ab.videoUrl, /^https:\/\//, `${hero.id} ability[${i}]: invalid videoUrl`);
      }
    }
  }

  assert.ok(Array.isArray(hero.videos) && hero.videos.length >= 1, hero.id + ': missing reference videos');
  for (const [i, v] of hero.videos.entries()) {
    assert.ok(typeof v.title === 'string' && v.title.trim(), `${hero.id} video[${i}]: missing title`);
    assert.ok(typeof v.url === 'string' && /^https:\/\//.test(v.url), `${hero.id} video[${i}]: invalid url`);
  }
}

for (const gid of expectedGames) {
  const count = payload.heroes.filter(h => h.gameId === gid).length;
  assert.ok(count >= 8, `Game ${gid} has too few heroes (${count})`);
}

// Run quick rendering smoke test in VM
const domElements = new Map();
function el(id) {
  if (!domElements.has(id)) {
    domElements.set(id, {
      id,
      innerHTML: '',
      textContent: '',
      hidden: false,
      addEventListener() {},
      querySelectorAll: () => []
    });
  }
  return domElements.get(id);
}

const context = vm.createContext({
  document: { body: { classList: { toggle() {}, remove() {} } } },
  window: { scrollTo() {}, scrollY: 0 },
  CSS: { escape: s => s },
  history: { replaceState() {}, pushState() {} },
  setEntryTitle() {},
  URL,
  URLSearchParams,
  state: { query: '' },
  $: sel => el(sel),
  escapeHtml: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  safeUrl: u => (u && /^https?:\/\//.test(u)) ? u : (u && /^[a-z0-9/_.-]+$/i.test(u) ? 'http://127.0.0.1:4173/' + u : ''),
  icon: name => `<svg data-icon="${name}"></svg>`,
  shareLinkButton: (title, hash) => `<button data-hash="${hash}">${title}</button>`,
  entryHash: (view, id) => `#${view}?entry=${id}`,
  openDetail() {},
  syncFilterRoute() {},
  showToast() {}
});

vm.runInContext(fs.readFileSync(path.join(root, 'heroes.js'), 'utf8') + '\nthis.HeroesCatalog = HeroesCatalog;', context);
context.HeroesCatalog.setData(payload);
assert.equal(context.HeroesCatalog.count(), payload.heroes.length);
context.HeroesCatalog.render();
assert.match(el('#heroResults').innerHTML, /hero-card/);

// Every primary skill tab must have its own dedicated, distinct demo video
const videoProblems = [];
for (const hero of payload.heroes) {
  const { primary } = context.HeroesCatalog.partitionAbilities(hero);
  const urls = primary.map(ab => String(ab.videoUrl || '').trim());
  const missing = primary.filter((ab, i) => !urls[i]).map(ab => ab.name);
  if (missing.length) videoProblems.push(`${hero.id}: missing skill video for ${missing.join(', ')}`);
  const filled = urls.filter(Boolean);
  if (new Set(filled).size !== filled.length) videoProblems.push(`${hero.id}: two skill tabs share the same video`);
  for (const [i, url] of urls.entries()) {
    if (!url) continue;
    const html = context.HeroesCatalog.detail(hero, i);
    const expectedSrc = context.escapeHtml(context.safeUrl(url));
    assert.ok(html.includes('<video src="' + expectedSrc + '"'), `${hero.id}: wrong player source for ${primary[i].name}`);
    if (primary[i].videoSourceUrl) {
      assert.match(primary[i].videoSourceUrl, /^https:\/\//);
      assert.ok(html.includes('href="' + context.escapeHtml(primary[i].videoSourceUrl) + '"'), hero.id + ': missing original clip link');
    }
  }
}
assert.equal(videoProblems.length, 0, 'Per-skill video problems:\n' + videoProblems.slice(0, 20).join('\n') +
  (videoProblems.length > 20 ? `\n... and ${videoProblems.length - 20} more` : ''));

const missingClip = structuredClone(payload.heroes.find(h => h.gameId === 'apex'));
delete missingClip.abilities[0].videoUrl;
const missingHtml = context.HeroesCatalog.detail(missingClip);
assert.match(missingHtml, /该技能的演示待补充/);
assert.doesNotMatch(missingHtml, /<video\b|data-stage-iframe-play/);

// Verify unified 专属技能 showcase across all 5 games
for (const gid of expectedGames) {
  const sample = payload.heroes.find(h => h.gameId === gid);
  const detailHtml = context.HeroesCatalog.detail(sample);
  assert.match(detailHtml, /专属技能/, gid + ': missing 专属技能 stage');
  assert.match(detailHtml, /hero-skill-tab/, gid + ': missing square skill selector tabs');
  assert.match(detailHtml, /hero-skill-video-frame/, gid + ': missing 16:9 video stage');
  assert.match(detailHtml, /hero-fiducial-box/, gid + ': missing blueprint fiducial mark');
  assert.match(detailHtml, /参考视频/, gid + ': missing reference videos section');
}
const breach = payload.heroes.find(h => h.id === 'val-breach');
if (breach) {
  assert.match(context.HeroesCatalog.detail(breach), /C-剧震余波/);
}

const summaryByGame = payload.games.map(g => `${g.name}: ${payload.heroes.filter(h => h.gameId === g.id).length}`).join(', ');
console.log(`Heroes validation passed: ${payload.heroes.length} heroes (${summaryByGame}); abilities, portraits, reference videos, and distinct per-skill clips verified.`);
