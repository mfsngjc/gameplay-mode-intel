/* Interactive enhancement layer for Option A (Editorial Paper v2):
   - Quiet editorial left side rail (6 consolidated sections + collection)
   - Grouped sub-tabs under 玩法模式 (主题玩法 / BR 局内任务 / UGC 榜单 / MC 经典玩法)
   - Grouped sub-tabs under 武器与外观 (武器外观 / 枪械图鉴)
   - Whisper-quiet A/B preview dock to compare with original at any time. */
(() => {
  const GROUPS = {
    modesGroup: {
      id: 'modesGroup',
      label: '玩法模式',
      eyeline: '01 / GAME MODES',
      icon: 'ui-layers',
      defaultRoute: 'modes',
      tabs: [
        { route: 'modes', label: '主题玩法', countId: 'navModeCount' },
        { route: 'heroes', label: '角色', countId: 'navHeroCount' },
        { route: 'missions', label: 'BR 局内任务', countId: '' },
        { route: 'ugc', label: 'UGC 榜单', countId: 'navUgcCount' },
        { route: 'minecraft', label: 'MC 经典玩法', countId: '' }
      ]
    },
    weaponsGroup: {
      id: 'weaponsGroup',
      label: '武器与外观',
      eyeline: '05 / WEAPONS & COSMETICS',
      icon: 'ui-crosshair',
      defaultRoute: 'skins',
      tabs: [
        { route: 'skins', label: '武器外观', countId: 'navSkinCount' },
        { route: 'guns', label: '枪械图鉴', countId: 'navGunCount' }
      ]
    }
  };

  const RAIL_ITEMS = [
    { key: 'home', label: '首页', route: 'home', icon: 'ui-book-open', countId: '' },
    { key: 'modesGroup', label: '玩法模式', route: 'modes', icon: 'ui-layers', group: GROUPS.modesGroup },
    { key: 'games', label: '游戏图鉴', route: 'games', icon: 'ui-compass', countId: 'navGameCatalogCount' },
    { key: 'maps', label: '地图', route: 'maps', icon: 'ui-map', countId: 'navMapCount' },
    { key: 'items', label: '主题道具', route: 'items', icon: 'ui-scan-line', countId: 'navItemCount' },
    { key: 'weaponsGroup', label: '武器与外观', route: 'skins', icon: 'ui-crosshair', group: GROUPS.weaponsGroup }
  ];

  let sideRailEl = null;
  let groupTabsEl = null;
  let rightClusterEl = null;
  let dockEl = null;
  let editorialEnabled = true;
  let railInitialized = false;

  function setRailSubOpen(sub, itemWrap, open, immediate) {
    const prev = sub.dataset.openState === 'true';
    if (sub.dataset.openState !== undefined && prev === open) return;
    sub.dataset.openState = String(open);

    if (sub._animRaf1) cancelAnimationFrame(sub._animRaf1);
    if (sub._animRaf2) cancelAnimationFrame(sub._animRaf2);
    if (sub._animEnd) {
      sub.removeEventListener('transitionend', sub._animEnd);
      sub._animEnd = null;
    }

    sub.setAttribute('aria-hidden', String(!open));
    sub.inert = !open;
    if (itemWrap) itemWrap.classList.toggle('is-open', open);

    if (immediate) {
      sub.classList.remove('is-closing');
      sub.classList.toggle('is-open', open);
      sub.style.height = open ? 'auto' : '0px';
      return;
    }

    if (open) {
      sub.classList.remove('is-closing');
      const startH = sub.getBoundingClientRect().height;
      sub.style.height = startH + 'px';
      // Wait for main-thread route render to finish so every animation frame runs smoothly at 60/120fps
      sub._animRaf1 = requestAnimationFrame(() => {
        sub._animRaf2 = requestAnimationFrame(() => {
          const targetH = sub.scrollHeight;
          sub.classList.add('is-open');
          sub.style.height = targetH + 'px';
          sub._animEnd = (e) => {
            if (e.target !== sub || e.propertyName !== 'height') return;
            if (sub.dataset.openState === 'true') sub.style.height = 'auto';
            sub.removeEventListener('transitionend', sub._animEnd);
            sub._animEnd = null;
          };
          sub.addEventListener('transitionend', sub._animEnd);
        });
      });
    } else {
      const currentH = sub.getBoundingClientRect().height;
      sub.style.height = currentH + 'px';
      sub.classList.add('is-closing');
      sub.classList.remove('is-open');
      sub._animRaf1 = requestAnimationFrame(() => {
        sub._animRaf2 = requestAnimationFrame(() => {
          sub.style.height = '0px';
          sub._animEnd = (e) => {
            if (e.target !== sub || e.propertyName !== 'height') return;
            sub.classList.remove('is-closing');
            sub.removeEventListener('transitionend', sub._animEnd);
            sub._animEnd = null;
          };
          sub.addEventListener('transitionend', sub._animEnd);
        });
      });
    }
  }

  function currentRoute() {
    return (location.hash || '#home').slice(1).split('?')[0] || 'home';
  }

  function groupForRoute(route) {
    for (const g of Object.values(GROUPS)) {
      if (g.tabs.some((t) => t.route === route)) return g;
    }
    return null;
  }

  function svgIcon(id) {
    return '<svg aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }

  function buildSideRail() {
    const host = document.getElementById('catalogueDirectory');
    if (!host) return;

    sideRailEl = document.createElement('nav');
    sideRailEl.className = 'editorial-siderail';
    sideRailEl.setAttribute('aria-label', '研究资料库导航');

    const primaryGroup = document.createElement('div');
    primaryGroup.className = 'editorial-siderail-group';
    primaryGroup.innerHTML = '<div class="editorial-siderail-label">Library</div>';

    for (const item of RAIL_ITEMS) {
      const wrap = document.createElement('div');
      wrap.className = 'editorial-rail-item';
      wrap.dataset.railItem = item.key;

      const link = document.createElement('a');
      link.className = 'editorial-rail-link';
      link.href = '#' + item.route;
      link.dataset.railKey = item.key;
      link.innerHTML =
        '<span class="editorial-rail-main">' + svgIcon(item.icon) +
        '<span class="editorial-rail-label">' + item.label + '</span></span>' +
        (item.group
          ? '<span class="editorial-rail-chevron" aria-hidden="true">›</span>'
          : '<span class="editorial-rail-count" data-rail-count-for="' + item.key + '"></span>');
      wrap.appendChild(link);

      if (item.group) {
        const sub = document.createElement('div');
        sub.className = 'editorial-rail-sublist';
        sub.dataset.railSubFor = item.key;
        sub.setAttribute('aria-hidden', 'true');
        sub.inert = true;

        const inner = document.createElement('div');
        inner.className = 'editorial-rail-sublist-inner';
        for (const tab of item.group.tabs) {
          const subLink = document.createElement('a');
          subLink.className = 'editorial-rail-sublink';
          subLink.href = '#' + tab.route;
          subLink.dataset.railSubRoute = tab.route;
          subLink.innerHTML =
            '<span>' + tab.label + '</span>' +
            '<span class="editorial-rail-count" data-rail-sub-count="' + tab.route + '"></span>';
          inner.appendChild(subLink);
        }
        sub.appendChild(inner);
        wrap.appendChild(sub);
      }
      primaryGroup.appendChild(wrap);
    }

    const divider = document.createElement('div');
    divider.className = 'editorial-siderail-divider';

    const personalGroup = document.createElement('div');
    personalGroup.className = 'editorial-siderail-group';
    personalGroup.innerHTML = '<div class="editorial-siderail-label">Workspace</div>';

    const colLink = document.createElement('a');
    colLink.className = 'editorial-rail-link';
    colLink.href = '#collection';
    colLink.dataset.railKey = 'collection';
    colLink.innerHTML =
      '<span class="editorial-rail-main">' + svgIcon('ui-bookmark') +
      '<span class="editorial-rail-label">我的收藏</span></span>' +
      '<span class="editorial-rail-count" data-rail-count-for="collection"></span>';
    personalGroup.appendChild(colLink);

    sideRailEl.append(primaryGroup, divider, personalGroup);
    host.appendChild(sideRailEl);
  }

  function buildGroupTabs() {
    const pageIntro = document.querySelector('.catalogue-content .page-intro');
    if (!pageIntro) return;
    groupTabsEl = document.createElement('nav');
    groupTabsEl.className = 'editorial-group-tabs';
    groupTabsEl.setAttribute('aria-label', '栏目子页签');
    groupTabsEl.hidden = true;
    pageIntro.insertAdjacentElement('afterend', groupTabsEl);
  }

  function buildTopbarCluster() {
    rightClusterEl = document.createElement('div');
    rightClusterEl.className = 'topbar-right-cluster';
    applyTopbarDom();
  }

  function applyTopbarDom() {
    const topbarContent = document.querySelector('.topbar-content');
    const breadcrumb = document.querySelector('.topbar .breadcrumb');
    const searchEl = document.querySelector('.topbar .global-search');
    const actionsEl = document.querySelector('.topbar .topbar-actions');
    if (!topbarContent || !searchEl || !actionsEl) return;

    if (editorialEnabled) {
      if (rightClusterEl) {
        if (!rightClusterEl.isConnected) topbarContent.appendChild(rightClusterEl);
        rightClusterEl.append(searchEl, actionsEl);
      }
      if (sideRailEl) sideRailEl.hidden = false;
    } else {
      if (breadcrumb) {
        breadcrumb.insertAdjacentElement('afterend', searchEl);
        searchEl.insertAdjacentElement('afterend', actionsEl);
      }
      if (rightClusterEl && rightClusterEl.isConnected) rightClusterEl.remove();
      if (sideRailEl) sideRailEl.hidden = true;
      if (groupTabsEl) groupTabsEl.hidden = true;
      document.body.classList.remove('has-group-tabs');
    }
  }

  function readCount(id) {
    if (!id) return '';
    const el = document.getElementById(id);
    const val = el ? el.textContent.trim() : '';
    return val && val !== '—' ? val : '';
  }

  function syncCounts() {
    if (!sideRailEl) return;
    for (const item of RAIL_ITEMS) {
      if (item.group) {
        for (const tab of item.group.tabs) {
          const subCount = sideRailEl.querySelector('[data-rail-sub-count="' + tab.route + '"]');
          if (subCount) subCount.textContent = readCount(tab.countId);
        }
        continue;
      }
      const target = sideRailEl.querySelector('[data-rail-count-for="' + item.key + '"]');
      if (target && item.countId) {
        target.textContent = readCount(item.countId);
      }
    }
    const colCount = sideRailEl.querySelector('[data-rail-count-for="collection"]');
    if (colCount) {
      const c = readCount('navCollectedCount');
      colCount.textContent = c && c !== '0' ? c : '';
    }
  }

  function syncGroupTabsAndLabels() {
    const route = currentRoute();
    const activeGroup = groupForRoute(route);

    // Sync left side rail active state & expanded sub-items
    if (sideRailEl) {
      sideRailEl.querySelectorAll('[data-rail-key]').forEach((link) => {
        const key = link.dataset.railKey;
        const active = (activeGroup && activeGroup.id === key) || (!activeGroup && key === route);
        if (active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      sideRailEl.querySelectorAll('[data-rail-sub-for]').forEach((sub) => {
        const key = sub.dataset.railSubFor;
        const open = Boolean(activeGroup && activeGroup.id === key);
        const itemWrap = sideRailEl.querySelector('[data-rail-item="' + key + '"]');
        setRailSubOpen(sub, itemWrap, open, !railInitialized);
        if (open) {
          sub.querySelectorAll('[data-rail-sub-route]').forEach((sl) => {
            if (sl.dataset.railSubRoute === route) sl.setAttribute('aria-current', 'page');
            else sl.removeAttribute('aria-current');
          });
        }
      });
      railInitialized = true;
    }

    // Sync editorial grouped sub-tabs bar
    if (groupTabsEl) {
      if (!editorialEnabled || !activeGroup) {
        groupTabsEl.hidden = true;
        document.body.classList.remove('has-group-tabs');
      } else {
        document.body.classList.add('has-group-tabs');
        groupTabsEl.hidden = false;
        const markup = activeGroup.tabs.map((tab) => {
          const active = tab.route === route;
          const cnt = readCount(tab.countId);
          return '<a class="editorial-group-tab" href="#' + tab.route + '"' +
            (active ? ' aria-current="page"' : '') + '>' +
            '<span>' + tab.label + '</span>' +
            (cnt ? '<span class="editorial-group-tab-count">' + cnt + '</span>' : '') +
            '</a>';
        }).join('');
        if (groupTabsEl._lastMarkup !== markup) {
          groupTabsEl.innerHTML = markup;
          groupTabsEl._lastMarkup = markup;
        }
      }
    }

    // Rename headings gently in editorial mode (without breaking workspace.js)
    const pageTitle = document.getElementById('pageTitle');
    const pageEyeline = document.getElementById('pageEyeline');
    const resultsTitle = document.getElementById('resultsTitle');
    const introTitle = document.getElementById('homeIntroTitle');

    if (editorialEnabled) {
      if (activeGroup && pageEyeline) {
        pageEyeline.textContent = activeGroup.eyeline;
      }
      if (route === 'modes' && pageTitle && pageTitle.textContent.trim() === '玩法模式') {
        pageTitle.textContent = '主题玩法';
      }
      if (route === 'modes' && resultsTitle && resultsTitle.textContent.trim() === '玩法模式资料') {
        resultsTitle.textContent = '主题玩法资料';
      }
    }
  }

  function buildPreviewDock() {
    dockEl = document.createElement('aside');
    dockEl.className = 'editorial-preview-dock';
    dockEl.setAttribute('aria-label', '设计预览切换');
    dockEl.innerHTML =
      '<span class="dock-dot" aria-hidden="true"></span>' +
      '<button type="button" data-preview-mode="editorial" aria-pressed="true">方案 A · 素纸刊物</button>' +
      '<button type="button" data-preview-mode="original" aria-pressed="false">原版对照</button>';

    dockEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-preview-mode]');
      if (!btn) return;
      setEditorialMode(btn.dataset.previewMode === 'editorial');
    });

    document.body.appendChild(dockEl);
  }

  function setEditorialMode(enabled) {
    editorialEnabled = enabled;
    document.body.classList.toggle('editorial-paper', enabled);
    if (dockEl) {
      dockEl.querySelectorAll('[data-preview-mode]').forEach((b) => {
        b.setAttribute('aria-pressed', String((b.dataset.previewMode === 'editorial') === enabled));
      });
    }
    applyTopbarDom();
    syncGroupTabsAndLabels();
    syncCounts();
  }

  // Bespoke 1.6px stroke editorial contract icons for BR missions
  const MISSION_ICONS = {
    bounty: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2.5v3.5m0 12v3.5M2.5 12h3.5m12 0h3.5"/><circle cx="12" cy="12" r="1.5"/>',
    crown: '<path d="M3 17.5h18l-1.5-9.5-4.2 3.8L12 6l-3.3 5.8L4.5 8 3 17.5Z"/><path d="M4.5 20.5h15"/>',
    flag: '<path d="M5 21V4"/><path d="M5 5h11.5l-2.2 4 2.2 4H5"/>',
    search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.4-4.4"/><path d="M8.5 10.5h4M10.5 8.5v4"/>',
    deliver: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.8"/><path d="M9.5 3h5M12 3v2.5"/>',
    bomb: '<circle cx="11" cy="14" r="6.5"/><path d="M14.5 8.5 17 6"/><path d="M16 4l2.5 1.5M19 7l1.5 2.5"/><path d="M8.8 14h4.4M11 11.8v4.4"/>',
    safe: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8V7.2M12 16.8v-1.6M8.8 12H7.2M16.8 12h-1.6"/>',
    signal: '<circle cx="12" cy="12" r="2"/><path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6"/>',
    tank: '<path d="M4 15.5h16l-1.2 3.5H5.2L4 15.5Z"/><path d="M7.5 15.5 9 11h6l1.5 4.5"/><path d="M14.5 12h6.5"/><circle cx="8" cy="17.2" r=".7"/><circle cx="12" cy="17.2" r=".7"/><circle cx="16" cy="17.2" r=".7"/>',
    drop: '<path d="M4 10a8 8 0 0 1 16 0"/><path d="M4 10l5.5 5.5M20 10l-5.5 5.5M12 2v13.5"/><rect x="8.5" y="15.5" width="7" height="5" rx="1"/>',
    drone: '<rect x="9" y="9" width="6" height="6" rx="1.2"/><path d="M9 9 5.5 5.5M15 9l3.5-3.5M9 15l-3.5 3.5M15 15l3.5 3.5"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>',
    secret: '<path d="M12 3 4.5 6.2v5.4c0 4.6 3.2 7.8 7.5 9.4 4.3-1.6 7.5-4.8 7.5-9.4V6.2L12 3Z"/><path d="M10.2 9.5a2 2 0 0 1 3.7 1c0 1.4-1.9 1.8-1.9 3"/><circle cx="12" cy="16.2" r=".6"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0V4Z"/><path d="M8 6H5a2 2 0 0 0 2 3.8M16 6h3a2 2 0 0 1-2 3.8"/><path d="M12 13v5M8.5 20h7"/>',
    radio: '<circle cx="12" cy="12" r="2.2"/><path d="M12 3.5a8.5 8.5 0 0 1 7.4 4.3l-3.6 2.1a4.3 4.3 0 0 0-3.8-2.2V3.5Z"/><path d="M4.6 7.8A8.5 8.5 0 0 1 12 3.5v4.2a4.3 4.3 0 0 0-3.8 2.2L4.6 7.8Z"/><path d="M12 20.5a8.5 8.5 0 0 1-7.4-4.3l3.6-2.1a4.3 4.3 0 0 0 7.6 0l3.6 2.1a8.5 8.5 0 0 1-7.4 4.3Z"/>'
  };

  function pickMissionIconKey(id, title, metaText) {
    const s = (id + ' ' + title + ' ' + metaText).toLowerCase();
    if (/most-wanted|marked|头号通缉|被标记/.test(s)) return 'crown';
    if (/champion|冠军/.test(s)) return 'trophy';
    if (/radio|辐射/.test(s)) return 'radio';
    if (/drone|无人机/.test(s)) return 'drone';
    if (/tank|sabotage|armored|train|反装甲|载具|列车/.test(s)) return 'tank';
    if (/demolition|search-destroy|defuse|爆破|解除装置/.test(s)) return 'bomb';
    if (/safe|stash|保险箱|储藏箱|金库/.test(s)) return 'safe';
    if (/drop|ordnance|空投/.test(s)) return 'drop';
    if (/signal|survey|numbers|satlink|interception|解密|监视塔|广播|信号|信标/.test(s)) return 'signal';
    if (/secret|phantom|wet|绝密|幻影|多阶段|随机/.test(s)) return 'secret';
    if (/supply|deliver|extract|contraband|intel|奔袭|转运|提取|上传|运送|跑点/.test(s)) return 'deliver';
    if (/bounty|headhunter|hit|krampus|titan|悬赏|猎头|追猎/.test(s)) return 'bounty';
    if (/recon|capture|assets|fir|hold|侦察|占领|防守|高价值/.test(s)) return 'flag';
    if (/scavenger|search|treasure|weapons|cache|crates|gnomes|labs|拾荒|寻宝|搜寻|储藏/.test(s)) return 'search';
    if (metaText.includes('追猎')) return 'bounty';
    if (metaText.includes('占领')) return 'flag';
    if (metaText.includes('搜寻')) return 'search';
    if (metaText.includes('运送')) return 'deliver';
    if (metaText.includes('交互')) return 'signal';
    return 'secret';
  }

  // Verified YouTube gameplay reference videos mapped per game and per specific contract
  const GAME_MISSION_VIDEOS = {
    '战地风云 6 · 禁区冲突': [
      { yt: 'ujTNVZczJTQ', title: '禁区冲突：局内合约与任务全解析', author: 'Seawulf' },
      { yt: '6vaeFtaLMtA', title: '数据提取合约实机：下载与无人机撤离', author: 'GTA 6 How to' },
      { yt: 'UNXA1NQT4lI', title: 'REDSEC 各类局内任务机制速览', author: 'BearPig' }
    ],
    '使命召唤 · 战区': [
      { yt: 'wqf7HjcRFCU', title: '战区历代合约演进史与机制盘点', author: 'OrrneryPlays' },
      { yt: 'TarFADJWHMw', title: '经典三合约详解：拾荒者 / 悬赏 / 侦察', author: 'Scalespeeder Gaming' },
      { yt: 'IDOMuD8Kz6g', title: '战区 2 合约实机：悬赏 / 情报上传 / 保险箱大盗', author: 'Schrawgs' }
    ],
    '堡垒之夜': [
      { yt: 'wNa7YVSWrso', title: '岛民悬赏系统完整玩法演示', author: 'Get Hyped Gaming' },
      { yt: '4kCBXLCwCIc', title: '装甲列车与金库铝热剂破门实机', author: 'AdrianFN' },
      { yt: 'NNTDAmiKzc8', title: '装甲列车突袭与动线短片', author: 'SPOTLIGHT FORTNITE' }
    ],
    'Free Fire': [
      { yt: 'GJCQHnr_VVY', title: '悬赏目标（Hit List）任务实机演示', author: 'AMAN FF' }
    ]
  };

  const ENTRY_MISSION_VIDEOS = {
    'mission-bf-signal': { yt: 'ujTNVZczJTQ', title: '战地风云 REDSEC 局内任务实战指引（含信号解密与合约）', author: 'Seawulf' },
    'mission-bf-demolition': { yt: 'ujTNVZczJTQ', title: '战地风云 REDSEC 爆破与合约任务实战指引', author: 'Seawulf' },
    'mission-bf-extract': { yt: '6vaeFtaLMtA', title: '数据提取合约实机演示：终端下载与无人机撤离', author: 'GTA 6 How to' },
    'mission-wz-bounty': { yt: 'TarFADJWHMw', title: '悬赏 / 拾荒者 / 侦察合约实机机制详解', author: 'Scalespeeder Gaming' },
    'mission-wz-recon': { yt: 'TarFADJWHMw', title: '侦察合约占点与毒圈预判实机详解', author: 'Scalespeeder Gaming' },
    'mission-wz-scavenger': { yt: 'TarFADJWHMw', title: '拾荒者连续开箱合约实机演示', author: 'Scalespeeder Gaming' },
    'mission-wz-most-wanted': { yt: 'wqf7HjcRFCU', title: '战区历代合约机制全史（含头号通缉 / 补给奔袭）', author: 'OrrneryPlays' },
    'mission-wz-supply-run': { yt: 'wqf7HjcRFCU', title: '战区历代合约机制全史（含补给奔袭与买活折扣）', author: 'OrrneryPlays' },
    'mission-wz-safecracker': { yt: 'IDOMuD8Kz6g', title: '保险箱大盗 / 情报上传合约实机讲解', author: 'Schrawgs' },
    'mission-wz-intel': { yt: 'IDOMuD8Kz6g', title: '情报上传与战区 2 合约机制实机讲解', author: 'Schrawgs' },
    'mission-wz-champion': { yt: 'cx9E_VOoFdE', title: '冠军任务（核弹合约）完整流程实机攻略', author: 'Ryda' },
    'mission-wz-stadium-enigma': { yt: 'AKTLpCwKRKY', title: '维尔丹斯克初版体育场钥匙卡与密码房完整实录', author: 'Geeky Pastimes' },
    'mission-wz-bunker-11-phones': { yt: 'NBgJLm_Utbk', title: '11 号地堡俄语电话解谜与开门完整录像', author: 'Geeky Pastimes' },
    'mission-wz-metro-maintenance': { yt: '3vGv1eK8Z_8', title: '地铁隐藏维修站画作解谜完整录像', author: 'Geeky Pastimes' },
    'mission-fn-bounty': { yt: 'wNa7YVSWrso', title: '堡垒之夜悬赏系统完整机制演示', author: 'Get Hyped Gaming' },
    'mission-fn-train': { yt: '4kCBXLCwCIc', title: '装甲列车铝热剂破门与劫掠实机', author: 'AdrianFN' },
    'mission-ff-hit': { yt: 'GJCQHnr_VVY', title: 'Free Fire 悬赏目标（Hit List）实机演示', author: 'AMAN FF' }
  };

  function buildVideoCard(video) {
    const watchUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(video.yt);
    const thumbUrl = 'https://i.ytimg.com/vi/' + encodeURIComponent(video.yt) + '/hqdefault.jpg';
    const card = document.createElement('article');
    card.className = 'mission-video-card';
    card.innerHTML =
      '<div class="mission-video-stage">' +
        '<button type="button" class="mission-video-poster" data-yt-id="' + video.yt + '" aria-label="播放参考视频：' + video.title + '">' +
          '<img src="' + thumbUrl + '" alt="' + video.title + '" loading="lazy" decoding="async" onerror="this.remove()">' +
          '<span class="mission-video-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></span>' +
        '</button>' +
      '</div>' +
      '<div class="mission-video-meta">' +
        '<div class="mission-video-title">' + video.title + '</div>' +
        '<div class="mission-video-foot">' +
          '<span>' + video.author + ' · YouTube</span>' +
          '<a href="' + watchUrl + '" target="_blank" rel="noopener noreferrer">原片 ↗</a>' +
        '</div>' +
      '</div>';

    const posterBtn = card.querySelector('.mission-video-poster');
    posterBtn.addEventListener('click', () => {
      const stage = card.querySelector('.mission-video-stage');
      if (!stage) return;
      stage.innerHTML =
        '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(video.yt) +
        '?autoplay=1&mute=1&playsinline=1&rel=0" title="' + video.title +
        '" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    });
    return card;
  }

  function enhanceMissions() {
    const root = document.getElementById('missionResults');
    if (!root) return;

    // 1. Add per-game Reference Video Shelf cleanly below each game header
    root.querySelectorAll('section.mission-group').forEach((group) => {
      if (group.dataset.videoShelfAdded === '1') return;
      group.dataset.videoShelfAdded = '1';
      const header = group.querySelector(':scope > header');
      const h2 = header ? header.querySelector('h2') : null;
      if (!header || !h2) return;
      const gameName = h2.childNodes[0] ? h2.childNodes[0].textContent.trim() : '';
      const videos = GAME_MISSION_VIDEOS[gameName];
      if (!videos || !videos.length) return;

      const shelf = document.createElement('div');
      shelf.className = 'mission-video-shelf';
      shelf.innerHTML = '<div class="mission-video-kicker"><span>Reference Videos · 实机参考视频</span><span>' + videos.length + ' 条</span></div>';
      const grid = document.createElement('div');
      grid.className = 'mission-video-grid' + (videos.length === 1 ? ' is-single' : '');
      for (const v of videos) grid.appendChild(buildVideoCard(v));
      shelf.appendChild(grid);
      header.insertAdjacentElement('afterend', shelf);
    });

    root.querySelectorAll('details.mission-entry').forEach((details) => {
      if (details.dataset.editorialEnhanced === '1') return;
      details.dataset.editorialEnhanced = '1';

      const summary = details.querySelector(':scope > summary');
      const detail = details.querySelector(':scope > .mission-detail');
      if (!summary || !detail) return;

      const metaEl = summary.querySelector('.mission-meta');
      const metaText = metaEl ? metaEl.textContent.trim() : '';
      const titleEl = summary.querySelector('.mission-entry-heading strong');
      const titleText = titleEl ? titleEl.textContent.trim() : '';
      const id = details.id || '';

      // Extract clean category label (e.g. "追猎与求生") & meaningful status (skip noisy "历史版本有记录")
      let catLabel = '';
      const catMatch = metaText.match(/(追猎与求生|占领与防守|搜寻与收集|运送与跑点|装置交互|多阶段与随机任务)/);
      if (catMatch) catLabel = catMatch[1];

      const statusEl = metaEl ? metaEl.querySelector('.mission-status') : null;
      const statusText = statusEl ? statusEl.textContent.trim() : '';
      const keepStatus = statusText && !/历史版本有记录/.test(statusText);
      if (keepStatus && titleEl) {
        const pill = document.createElement('span');
        pill.className = 'mission-status-pill';
        pill.textContent = statusText.replace('，结束日待核', '');
        const origEl = summary.querySelector('.mission-original');
        (origEl || titleEl).insertAdjacentElement('afterend', pill);
      }

      // Inject bespoke contract icon at left of summary
      const iconKey = pickMissionIconKey(id, titleText, metaText);
      const iconBadge = document.createElement('span');
      iconBadge.className = 'mission-contract-icon';
      iconBadge.setAttribute('aria-hidden', 'true');
      iconBadge.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
        (MISSION_ICONS[iconKey] || MISSION_ICONS.secret) + '</svg>';
      summary.prepend(iconBadge);

      // Wrap right-side video pill + category tag + chevron
      const matchedVideo = ENTRY_MISSION_VIDEOS[id];
      const chevron = summary.querySelector('.mission-chevron');
      if (chevron) {
        const rightWrap = document.createElement('span');
        rightWrap.className = 'mission-row-right';
        if (matchedVideo) {
          const vTag = document.createElement('span');
          vTag.className = 'mission-has-video-tag';
          vTag.textContent = '▶ 视频';
          rightWrap.appendChild(vTag);
        }
        if (catLabel) {
          const catSpan = document.createElement('span');
          catSpan.className = 'mission-cat-tag';
          catSpan.textContent = catLabel;
          rightWrap.appendChild(catSpan);
        }
        rightWrap.appendChild(chevron);
        summary.appendChild(rightWrap);
      }

      // Attach inline playable reference video inside expanded detail when available
      if (matchedVideo) {
        const inlineWrap = document.createElement('div');
        inlineWrap.className = 'mission-inline-video';
        inlineWrap.innerHTML = '<h4>参考视频</h4>';
        inlineWrap.appendChild(buildVideoCard(matchedVideo));
        detail.appendChild(inlineWrap);
      }

      // Replace archival date-proof boilerplate in .mission-goal with the real gameplay objective from <dt>任务目标</dt>
      let realObjective = '';
      detail.querySelectorAll('dl > dt').forEach((dt) => {
        const label = dt.textContent.trim();
        const dd = dt.nextElementSibling;
        if (label === '任务目标' && dd && dd.tagName === 'DD') {
          realObjective = dd.textContent.trim();
        }
        if (['适用范围', '版本与日期', '历史状态'].includes(label)) {
          dt.classList.add('mission-hidden-clutter');
          if (dd && dd.tagName === 'DD') dd.classList.add('mission-hidden-clutter');
        }
      });
      const goalEl = summary.querySelector('.mission-goal');
      if (goalEl && realObjective && /首发指南|本页将|日期依据|另据|官方专题|归档/.test(goalEl.textContent)) {
        goalEl.textContent = realObjective;
      }

      // Declutter verbose/redundant items inside .mission-detail (non-destructive via class so 原版对照 stays intact)
      const firstH4 = detail.querySelector(':scope > h4:first-child');
      if (firstH4 && firstH4.textContent.includes('规则详录')) {
        firstH4.classList.add('mission-hidden-clutter');
      }
      detail.querySelectorAll(':scope > h4').forEach((h4) => {
        const text = h4.textContent.trim();
        if (text === '官方资料' || text === '同期实录与补丁存档' || text === '赛季记录') {
          h4.classList.add('mission-hidden-clutter');
          const ul = h4.nextElementSibling;
          if (ul && ul.tagName === 'UL') ul.classList.add('mission-hidden-clutter');
        }
      });

      // Wrap .mission-detail for smooth CSS Grid height animation
      const animWrap = document.createElement('div');
      animWrap.className = 'mission-anim-wrap';
      const animInner = document.createElement('div');
      animInner.className = 'mission-anim-inner';
      detail.parentNode.insertBefore(animWrap, detail);
      animInner.appendChild(detail);
      animWrap.appendChild(animInner);

      if (details.open) details.classList.add('is-expanded');

      let closeTimer = null;
      summary.addEventListener('click', (e) => {
        if (!editorialEnabled) return;
        e.preventDefault();
        clearTimeout(closeTimer);
        if (details.open && details.classList.contains('is-expanded')) {
          details.classList.remove('is-expanded');
          closeTimer = setTimeout(() => {
            if (!details.classList.contains('is-expanded')) details.open = false;
          }, 290);
        } else {
          details.open = true;
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              details.classList.add('is-expanded');
            });
          });
        }
      });
    });
  }

  function syncAll() {
    if (editorialEnabled) document.body.classList.add('archive-view');
    syncCounts();
    syncGroupTabsAndLabels();
    enhanceMissions();
  }

  function init() {
    document.body.classList.add('editorial-paper');
    buildTopbarCluster();
    buildSideRail();
    buildGroupTabs();
    syncAll();

    window.addEventListener('hashchange', () => setTimeout(syncAll, 30));

    let scheduled = false;
    const scheduleSync = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        syncAll();
      });
    };

    const observer = new MutationObserver(scheduleSync);
    const navEl = document.getElementById('siteNavigation');
    if (navEl) observer.observe(navEl, { subtree: true, childList: true, characterData: true, attributes: true });
    const titleEl = document.getElementById('pageTitle');
    if (titleEl) observer.observe(titleEl, { childList: true, characterData: true, subtree: true });
    const colEl = document.getElementById('navCollectedCount');
    if (colEl) observer.observe(colEl, { childList: true, characterData: true, subtree: true });
    const missionEl = document.getElementById('missionResults');
    if (missionEl) observer.observe(missionEl, { childList: true });

    setTimeout(syncAll, 450);
    setTimeout(syncAll, 1600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
