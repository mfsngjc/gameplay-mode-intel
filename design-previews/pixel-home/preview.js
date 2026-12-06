const get = id => document.getElementById(id);
const previewLinks = [...get('homePreviewPicker').querySelectorAll('[data-preview-style]')];
const home = get('homeSection');
const siteInfo = home.querySelector('.home-site-info');
const readingOrder = {
  offset: ['previewLead', 'previewDirectory', 'homeFeatured', 'previewUpdates'],
  atlas: ['previewLead', 'previewDirectory', 'homeFeatured', 'previewUpdates'],
  ink: ['previewLead', 'previewUpdates', 'homeFeatured', 'previewDirectory'],
};

function placeFeatureContent() {
  const slide = get('homeFeaturedSlide');
  const lead = document.body.dataset.previewStyle === 'atlas' ? '.home-featured-copy' : '.home-featured-media';
  slide.prepend(slide.querySelector(lead));
}

function syncStyle() {
  const style = location.hash.slice(1);
  const active = previewLinks.find(link => link.dataset.previewStyle === style);
  if (!active) return;
  document.body.dataset.previewStyle = style;
  for (const id of readingOrder[style]) home.insertBefore(get(id), siteInfo);
  const controls = get('homeFeatured').querySelector('.home-featured-controls');
  const controlsSlot = style === 'ink' ? get('previewFeaturedFoot') : get('homeFeaturedTitle').parentElement;
  controlsSlot.append(controls);
  placeFeatureContent();
  for (const link of previewLinks) {
    if (link === active) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

window.addEventListener('hashchange', syncStyle);
syncStyle();

const themeButtons = [...get('modeThemeSwitch').querySelectorAll('button')];
const themeKey = 'pixel-home-preview-theme';

function applyTheme(theme) {
  document.body.dataset.modeTheme = theme;
  for (const button of themeButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.modeTheme === theme));
  }
}

try {
  applyTheme(localStorage.getItem(themeKey) === 'night' ? 'night' : 'day');
} catch {
  applyTheme('day');
}
for (const button of themeButtons) {
  button.addEventListener('click', () => {
    applyTheme(button.dataset.modeTheme);
    try { localStorage.setItem(themeKey, button.dataset.modeTheme); } catch { /* Session only. */ }
  });
}

const sidebar = get('sidebar');
const overlay = get('sidebarOverlay');
const menu = get('menuToggle');
const narrow = matchMedia('(max-width: 760px)');
const workspace = document.querySelector('.workspace-main');
const search = get('searchInput');

function setNavOpen(open) {
  const wasOpen = document.body.classList.contains('nav-open');
  document.body.classList.toggle('nav-open', open);
  sidebar.inert = narrow.matches && !open;
  workspace.inert = open;
  overlay.hidden = !open;
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  if (open) sidebar.querySelector('a').focus();
  else if (wasOpen && narrow.matches) menu.focus();
}

function placeNavigation() {
  const mobile = narrow.matches;
  for (const id of ['mastheadBrand', 'mastheadCollection']) {
    get(id).hidden = mobile;
  }
  get(mobile ? 'siteBrandHome' : 'mastheadBrand').append(get('siteBrand'));
  get(mobile ? 'siteCollectionHome' : 'mastheadCollection').append(get('siteCollection'));
  setNavOpen(false);
}

placeNavigation();
narrow.addEventListener('change', placeNavigation);
menu.addEventListener('click', () => setNavOpen(!document.body.classList.contains('nav-open')));
overlay.addEventListener('click', () => setNavOpen(false));
sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setNavOpen(false)));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') setNavOpen(false);
  if (event.key !== '/' || workspace.inert || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  search.focus();
});

search.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  const query = search.value.trim();
  if (!query) return;
  const modesUrl = new URL(get('siteNavigation').querySelector('[data-view="modes"]').href);
  modesUrl.hash = 'modes?view=library&' + new URLSearchParams({ q: query });
  location.assign(modesUrl.href);
});

const carousel = get('homeFeatured');
const slide = get('homeFeaturedSlide');
const position = get('homeFeaturedPosition');
const toggle = get('homeFeaturedToggle');
const progress = carousel.querySelector('.home-featured-progress span');
const dots = [...carousel.querySelectorAll('[data-carousel-dot]')];
const controls = carousel.querySelector('.home-featured-controls');
const templates = [...document.querySelectorAll('[data-featured-slide]')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let selected = 0;
let autoplay = !reducedMotion.matches;
let visible = false;
let hovering = false;
let reading = false;
let animation;

function syncPlayback() {
  if (templates.length < 2 || !autoplay || !visible || hovering || reading || document.hidden) {
    animation?.pause();
    return;
  }
  if (!animation) {
    animation = progress.animate(
      [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
      { duration: 8500, fill: 'forwards' }
    );
    animation.onfinish = () => showSlide(1);
  }
  animation.play();
}

function showSlide(step, announce = false) {
  animation?.cancel();
  animation = undefined;
  selected = (selected + step + templates.length) % templates.length;
  slide.dataset.direction = step < 0 ? 'previous' : 'next';
  slide.replaceChildren(templates[selected].content.cloneNode(true));
  placeFeatureContent();
  position.textContent = (selected + 1) + ' / ' + templates.length;
  dots.forEach((dot, index) => dot.classList.toggle('is-current', index === selected));
  if (announce) {
    const title = slide.querySelector('h3').textContent;
    get('homeFeaturedStatus').textContent = '第 ' + (selected + 1) + ' 条，共 ' + templates.length + ' 条。' + title;
  }
  syncPlayback();
}

function setAutoplay(play) {
  autoplay = play;
  toggle.dataset.playing = String(play);
  toggle.title = play ? '暂停自动轮播' : '开启自动轮播';
  toggle.setAttribute('aria-label', toggle.title);
  syncPlayback();
}

controls.hidden = templates.length < 2;
progress.closest('.feature-track').hidden = controls.hidden;
for (const button of controls.querySelectorAll('[data-feature-step]')) {
  button.addEventListener('click', () => showSlide(Number(button.dataset.featureStep), true));
}
toggle.addEventListener('click', () => setAutoplay(!autoplay));
reducedMotion.addEventListener('change', () => setAutoplay(!reducedMotion.matches));

carousel.addEventListener('pointerenter', event => {
  if (event.pointerType === 'touch') return;
  hovering = true;
  syncPlayback();
});
carousel.addEventListener('pointerleave', () => {
  hovering = false;
  syncPlayback();
});
carousel.addEventListener('focusin', event => {
  reading = event.target !== toggle;
  syncPlayback();
});
carousel.addEventListener('focusout', event => {
  if (carousel.contains(event.relatedTarget)) return;
  reading = false;
  syncPlayback();
});
document.addEventListener('visibilitychange', syncPlayback);
new IntersectionObserver(([entry]) => {
  visible = entry.intersectionRatio >= .25;
  if (!visible) hovering = false;
  syncPlayback();
}, { threshold: .25 }).observe(carousel);
setAutoplay(autoplay);
