# 集成大射击

面向射击游戏设计的静态研究资料库，提供「玩法模式」「地图」「主题道具」与「武器外观」独立栏目。采用固定导航、统一搜索、可筛选的卡片/列表与来源详情。玩法机制、关卡机制暂存为本地草稿，等待整理后再开放。

「游戏图鉴」截至 2026-12-07 收录 517 款作品，其中 506 款列有 Steam 平台。本轮新增 256 款。Steam、Xbox、Nintendo 和 PlayStation 为平台大类，主机可继续按具体机型筛选。玩法选项始终可见，平台和玩法可以组合筛选。游戏卡展示评分、同时在线、发行日期和最近一次可核实的更新。在线人数和 Steam 好评率可升序或降序排列，缺少相应数据的卡片排在末尾，系列按卡片代表作的指标排序。点击系列卡后，在原卡片所在行下方展示可横向滚动的作品区，同一时间展开一个系列。本轮新增 539 篇中文公告，累计 1,398 篇。图鉴与逐日在线历史当前引用的 1,311 个公告链接均有中文标题、摘要和详情。[12 月 7 日更新记录](docs/daily-update-2026-12-07.md) · [游戏与系列](data/shooter-games.json) · [官方宣传图](data/shooter-game-media.json) · [评测及玩家数据](data/shooter-game-metrics.json) · [首批 100 款入选依据](docs/shooter-game-catalog-2026-11-15.md)

## 当前内容

2026-12-07 本地更新。玩法库收录 579 个模式案例、324 条基础体验更新，另有 70 张地图、174 名角色、127 项 BR 局内任务和 70 篇 Free Fire 详录。UGC 八份主榜共 1,200 个榜位，目录累计 136,855 条。可浏览武器外观共 12,002 款，主题道具 159 项，喷射战士三代目录 543 项，枪械图鉴 125 件。[本轮增量、来源与校验结果](docs/daily-update-2026-12-07.md)

「BR 局内任务」（`#missions`）涵盖《战地风云 6》禁区冲突、《使命召唤：战区》、堡垒之夜、Free Fire 和 PUBG。战地与战区支持按赛季、任务目标和历史状态筛选。默认保留已结束、旧版关闭及曾停用的任务；赛季筛选同时检索回归与规则变更，同一任务只计一次。展开条目可查接取条件、完成奖励和出处。初代维尔丹斯克的十二章 Ghost 情报及体育场密码房另列逐步操作、经验值和当年实机记录。[BR 局内任务目录](data/br-missions.json)

「主题道具」的「喷射战士系列」合并展示三代正作，可直接点选代数和装备类型。三代共收录 404 套对战配装（初代 91、二代 139、三代 174），另有按作品计数的 37 项副武器、44 项大招、9 项装备能力和 49 项模式专用装备。配装详情可直达同代副武器、大招和实机演示。共用演示的型号标明画面中的武器。普通预览提供带时间点的原片，高清自托管预览为全部对战配装提供本地片段。可运行 `node scripts/validate_splatoon_weapons.cjs` 核对配装关系、配图和演示。[武器与能力目录](data/splatoon-weapons.json) · [首批 18 项能力详录及演示出处](data/tactical-items.json)

「枪械图鉴」（`#guns`）收录《战地风云 6》68 把基础枪械、19 条配件记录和 13 款外观套装，以及《瓦洛兰特》20 把和《使命召唤：现代战争 4》37 件武器。页面支持切换游戏、搜索、分类筛选和独立详情链接。有可用模型的战地 6 和瓦洛兰特武器可在详情中打开 3D 预览。来源和各游戏的预览能力见[枪械图鉴说明](docs/gun-catalog.md)。

2026-11-16 本地更新，现有 559 个玩法案例、256 条基础体验、69 张地图和 11,859 款可浏览武器外观。UGC 快照包含八份榜单共 1,200 个名次，四个社区来源榜的 3,042 件作品均已核对中文介绍或标记原文不足。Free Fire 现有 70 篇版本及活动详录，新详录待恢复指定参考文件。[本轮更新记录](docs/daily-update-2026-11-15.md)

2026-11-03 新增「武器外观」栏目（`#skins`），八款游戏共 10,305 款可浏览记录：瓦洛兰特 1,391、CS2 2,025、APEX 2,722、CODM 3,885、CFM 252、CFHD 21、三角洲 8、使命召唤端游 1。APEX 已对账 3,069 款，347 款缺图；CFHD 已采元数据 1,570 款，1,549 款因图源故障待补，仅核实官方图的条目展示。视频、GIF、普通预览和检视分别标注，支持筛选、炫彩、播放、收藏和导出。资料独立存放，不计入模式和基础更新；完整范围、来源、维护与校验见 [武器外观说明](docs/weapon-skins.md)。

2026-11-01 本轮本地更新：新增1个模式、34条基础体验记录与2张地图；当前合计550个模式、61条基础更新（8条在道具栏目关联）、67张地图。八份UGC榜单1200条已更新，363个新增或原文变化的键完成中文处理。目录保留真实遍历断点，FF新增采集因指定SOP文件缺失未完成；详细来源、剩余候选与验证见[本轮更新记录](docs/daily-update-2026-11-01.md)。本轮未提交、推送或发布。

2026-10-12 新增独立「主题道具」页签（`#items`），收录 Fortnite 136 项历史对象/道具族，分为 14 个功能分类。全部条目已配图：124 项官方图、12 项经用户授权的社区补图，均保留出处。8 项含历史机制详录、10 个 YouTube 链接、8 张官方版本封面及 6 张官方视频截图；2026-10-25 已为全部 136 项加入可在介绍页直接播放的演示短片，支持半速、重播、循环和全屏，保留原片作者、出处及演示范围。其余 128 项的逐版本参数核对与操作截图仍待补，短片不改变历史研究状态。支持中英文/作用检索、对象类型与资料进度筛选、卡片/列表、收藏及 Markdown/Canvas 导出。8 项原专题不再显示于玩法模式、动态或时间画板；截至 2026-10-27，模式案例为 549 项，模式区另有 19 条基础更新。基础更新数据源共 27 条，8 条作为道具版本依据关联引用。主题道具栏目已于 2026-10-16 按用户指令提交发布；本轮模式补齐仍仅在本地。详见 [专题说明](docs/fortnite-tactical-items.md)。

截至 2026-12-07，玩法库覆盖 10 款游戏。基础更新和 Free Fire 的版本及活动详录各有独立资料源。地图页收录三角洲行动 21 张、战地风云 6 19 张、无畏契约 13 张、PUBG 10 张、Apex Legends 6 张和 Fortnite 1 张地图。原有 6 张玩法机制卡和 6 张关卡机制卡暂存本地。

| 游戏 | 玩法案例 | 基础体验 |
|------|---------:|---------:|
| Fortnite | 94 | 56 |
| PUBG | 37 | 30 |
| PUBG Mobile | 161 | 30 |
| Free Fire | 101 | 14 |
| 和平精英 | 70 | 47 |
| Apex Legends | 59 | 38 |
| 三角洲行动 | 41 | 82 |
| 守望先锋 | 6 | 9 |
| Deadlock | 4 | 9 |
| 无畏契约 | 6 | 9 |

2026-10-27 完整性复核：由 GPT-6 Luna 低消耗模型采集、主流程复核，补入 47 个历史模式案例与 3 条基础更新；官方图均已校验，公告/排期与实际首开日期分开记录。待核来源与未闭合历史范围见 [本轮审计](docs/mode-completeness-audit-2026-10-27.md)。本地修改未自动发布。

## 页面结构

- MC 经典玩法（`#minecraft`）按开局、胜负规则与代表版本整理 Minecraft 历史玩法。资料维护在 `data/minecraft-classics.json`，来源包括原地图作者和服务器运营方。每个日期对应条目中标明的事件，大逃杀原型等历史测试可按原名查找。作品热榜、射击模式库与本栏目分别计数。
- 玩法模式：合并原“发现玩法”后的首页，直接浏览全部模式案例，提供推荐顺序、全文搜索、核心玩法/游戏/主题/LTM 标签筛选及排序；完整拆解收进详情。
- 地图：按游戏归档，支持三角洲行动、战地风云 6、无畏契约、PUBG 和 Apex Legends 筛选，支持中文搜索、放大预览、单图下载和来源跳转。三角洲行动保留本地互动地图入口，可筛选点位、搜索定位、切换楼层与战场配置；战地风云 6 已接入 9 张公开模式战术图，无畏契约已接入 13 张游戏内小地图 / Callout 平面图，PUBG 已接入 10 张 PUBG Planet 2D 平面图，Apex Legends 已接入 6 张 Apex Legends Wiki 地图平面图。
- 主题道具：独立的对象目录，不计入模式数量。涵盖伪装、整蛊、移动、防御、支援、联动能力、载具和地图交互物；区分目录收录与机制详录，历史版本不表示当前赛季可用。
- 武器外观：按八款游戏独立维护枪皮、近战、炫彩、等级及动作媒体；明确上游快照、历史选集、缺图和检视覆盖。官方素材与社区图分别保留出处，GIF 不计为视频。
- 玩法机制、关卡机制：暂停公开；原稿保存在被 Git 忽略的 `local-only/research.json`。旧栏目地址回到模式首页。
- 玩法模式内置三个视图：案例库、玩法动态和时间画板。玩法动态按案例上线时间排列，提供近 30 天、即将上线、LTM 限时模式筛选；时间画板按游戏与六种核心玩法分轨，LTM 标在节点上，与同类核心模式共用轨道。
- 我的收藏：兼容原有浏览器收藏标识，支持玩法、地图与主题道具收藏；既有草稿收藏标识保留在浏览器，但不显示或导出未公开内容。
- 站点在正式 GitHub Pages 域名下把匿名计数事件发送到 Cloudflare Worker，供站长通过私有数据回收 Skill 离线查看全站趋势。前端不提供数据看板；D1 只保存随机浏览器标识的哈希、页面或玩法编号与时间，不保存 IP、账号、设备信息或来源页。

详情支持 Markdown 复制、PNG 分享与来源跳转；分享弹窗和 PNG 卡片同步研究工作台的浅色绿色 UI。顶部可导出当前筛选的 Obsidian Canvas，或收藏的 Markdown 合集。支持分页加载、空结果提示、缺图回退、移动端导航、键盘操作与详情深链接。

道具、地图与 UGC 作品支持「复制分享链接」。粘贴到支持富文本的编辑器时，链接文字是具体条目名称；纯文本保留名称与地址。打开链接会直接显示对应栏目中的条目，其他栏目资料在切换时再读取。原有道具详情地址仍可使用；道具详情打开后会在后台准备清单，返回时即可继续浏览。

## 实现与数据维护

- index.html：页面外壳、模式库与地图入口、详情容器，内含 Lucide 图标符号。
- workspace.css：新版研究工作台排版；styles.css 保留时间画板和分享组件的基础样式。
- workspace.js：导航、搜索、过滤、卡片、详情、资料关联与响应式交互。
- app.js：日期处理、游戏时间画板、收藏、匿名计数上报与导出/分享工具。
- data/modes.json：保留原有案例内容与标识，新增 gameplayTypes 和 isLtm 分类字段。
- data/maps.json：游戏（`game`）、地图名称、模式、官方来源、切片地址和本地图片路径；后续可添加其他游戏。
- maps.js：地图筛选、预览、缩放、下载与本地互动地图弹层。
- assets/maps/delta-interactive/：官方公开地图工具的本地静态快照、点位数据、图标、楼层配置和底图切片；`local-adapter.js` 负责本地路径、键盘操作、返回入口和缺失图标兜底。
- local-only/research.json：未公开设计提炼草稿，通过 sourceModeIds 关联原案例；禁止放入公开数据目录。

本地 research.json 中的 kind 为 mechanics 或 levels；每条资料包含独立 id、modeName、coverHeadline、sourceModeIds、topics、type、oneLineRule、designObservation、createdAt、provenance 和 reviewStatus。原案例的游戏、机制依据、节奏影响、图片和来源由关联记录提供。新增卡片时必须确保所有 sourceModeIds 都存在。

后续接入 AI 任务时应另行记录采集时间、执行结果和审阅状态，不应根据案例的上线日期推断任务成功。详细布局说明见 [研究工作台排版](docs/research-workspace.md)。

## 本地运行

不要直接打开 `index.html`，因为浏览器的 `file://` 模式无法读取 `data/modes.json`。

要预览游戏图鉴并在打开详情时更新 Steam 在线人数，从仓库目录运行 `python scripts/serve_catalog_preview.py`，再打开 [游戏图鉴预览](http://127.0.0.1:4173/index.html#games)。服务仅监听本机。需要换端口时使用 `--port`。静态预览使用保存的快照。

游戏图鉴顶部的 Steam 榜单独立于射击游戏目录，展示 [在线人数](https://store.steampowered.com/charts/mostplayed)、[全球畅销](https://store.steampowered.com/charts/topselling/global)、[最新发行](https://store.steampowered.com/search/?category1=998&sort_by=Released_DESC) 和 [热门新品](https://store.steampowered.com/search/?filter=popularnew) 的官方排序。畅销按营收排名，发行与热门新品沿用商店列表，结果可能受地区和内容偏好影响。与图鉴的 Steam App ID 匹配时可打开站内详情。

选择「仅射击游戏」后，在线榜展示同一小时内有采样的图鉴 Steam 射击游戏前 20 名。全球畅销和热门新品按 Steam 快照筛出图鉴作品，显示筛选后名次及 Steam 原名次。最新发行按图鉴已核实的 Steam 发行日排序。生存建造、角色扮演和生存恐怖等混合玩法作品的排除名单维护在 `data/shooter-games.json` 的 `steamShooterChartExclusions`。

四张 Steam 榜单都显示发售日期、Steam 国区当前售价、全部语言的累计评价数和好评率。售价取 Steam 当前展示的购买选项，折扣期间显示折后价。价格与评测随榜单刷新，每款游戏保留各自的读取时间。

本地运行 `python scripts/refresh_steam_charts.py` 更新 `data/steam-charts.json`，用 `--check` 只验证数据。GitHub Pages 工作流部署时抓取，合入默认分支后每 6 小时刷新一次（北京时间 00:17、06:17、12:17、18:17）。某张榜抓取失败时保留该榜上次成功数据及原读取时间，首次部署可用已核对的随仓快照。榜单由本站加载；Steam 网页证书出错时仍能读榜，可尝试从榜单或图鉴详情打开已安装的 Steam 客户端。

游戏详情的「数据」页展示最近 7、30、90 天的趋势和逐日采样，曲线虚线对应发行商发布更新公告的日期。每日在线数取 [Steam Charts](https://steamcharts.com/) 当天已记录的最高同时在线人数，时间按北京时间归档，缺失日期留空。可用 `python scripts/refresh_steam_player_history.py --updates` 手动刷新，工作流每 6 小时刷新在线数据并在北京时间 06:17 的档次刷新更新公告。

概览和数据页的版本公告默认显示中文短摘要和配图，展开后显示已复核的分点详情及图片来源。中文整理和公告配图按公告地址保存在 `data/shooter-game-updates-zh.json`，包括可追溯的原图链接。公告缺少可核实的配图时，卡片显示标注为「游戏官方宣传图」的图鉴封面。抓到官方公告而尚未完成中文整理时，页面会标示待整理并提供官方链接。

每轮图鉴维护先运行 `python scripts/discover_steam_shooters.py` 检索近期 Steam 射击新作。可用 `--days` 覆盖距上次维护的日期范围，候选和翻页覆盖结果写入 `local-only/steam-shooter-candidates.json`。逐项核实发行状态、核心玩法和 App ID 后入库，补全官方封面、发行日期和可核实的数据。

运行 `python scripts/refresh_shooter_activity.py` 可刷新 Steam 或 Nintendo 的发行日期、发行商的 Steam 版本公告、《绝地潜兵 2》的跨平台银河战争人数及《使命召唤》的 Steam 共用启动器人数。共用启动器人数覆盖《现代战争 4》《黑色行动 7》和《战争地带》等入口。Steam 独立应用保留各自的在线数据。在线人数注明平台或模式范围和采样时间，Fortnite 的 Epic 数据对应大逃杀模式。

运行 `python scripts/refresh_shooter_games.py` 可刷新官方图、Steam 评测和在线快照、IGN 编辑评分。可用 `--media`、`--steam`、`--ign` 指定数据类型，用 `--only` 指定游戏 ID。网站使用归档封面与官方图库链接，保留原图及官方页面地址。Steam 好评率注明语言和样本数。在线人数来自 Valve 或 Steam Charts，页面注明来源及读取或采样时间。IGN 的模式或版本范围注明在分数下方。销量与出货量按发行商披露的日期和范围记录。

在 macOS 上可以双击：

```text
start.command
```

默认地址：

```text
http://127.0.0.1:4173/index.html
```

停止本地服务器：

```text
stop.command
```

也可以在终端指定端口：

```bash
PORT=5173 ./start.command
PORT=5173 ./stop.command
```

## 静态部署

### 本机发布到 shootergames.wiki

已确认发布的公开文件可从这台 Windows 电脑直接上传。先在 `_site-self-hosted` 中核对对应的发布文件，再在项目根目录运行：

```powershell
py scripts/publish_shootergames.py --dry-run styles.css
py scripts/publish_shootergames.py styles.css
```

可按相对路径指定多个文件。用 `--site-dir 目录` 可从单独准备的公开目录发布。正式站使用 `shootergames-publish@111.229.114.250:22` 的受限 rsync 通道，目标为 `/srv/shootergames/https-current`。脚本自动使用这台电脑的站点专用 SSH 密钥并校验主机公钥。

项目可以直接部署为 GitHub Pages 静态页。页面通过相对路径读取：

```text
data/modes.json
```

GitHub Pages 没有可写入的数据库。全站匿名事件经 `workers.dev` 上的 Cloudflare Worker 写入私有 D1 数据库；页面不显示统计数据，站长通过本机私有数据回收 Skill 获取汇总和备份。Worker 源码、D1 表结构和管理密钥只保存在被 Git 忽略的 `local-only/` 与 Cloudflare Secrets 中。

发布通过 `python3 scripts/build_public_site.py` 构建 `_site/`，GitHub Pages 工作流仅上传此目录。首次在本地构建前运行 `python3 -m pip install "Pillow~=12.1"`，用于生成图鉴卡片的公开版封面，本地归档和官方原图链接照常保留。脚本使用明确的公开文件白名单，排除本地草稿、采集草稿、文档及开发脚本。不要将整个项目目录作为部署产物。

普通构建和自托管构建均报告产物的实际字节数，允许站点超过 1 GB。自托管新站使用 `python scripts/build_public_site.py --tactical-hd` 构建到 `_site-self-hosted/`。模式和基础体验条目引用的本地官方大图随自托管站点打包。构建会把高清演示和对应封面装入原有道具链接，单独核算视频容量。媒体包位置和校验命令见[战术道具迁移说明](docs/fortnite-tactical-items.md#自托管新站的高清演示)。

构建会去除 JSON 非语义空白，只打包页面引用的模式封面；较大的 Epic 历史 GIF 在公开版本使用已核官方 CDN，本地原图保留。FF 正文原图和详录下载继续全量打包。

`local-only/` 已加入 `.gitignore`，其中的机制与关卡草稿不应加入 Git 或公共网站。页面不请求这些文件，搜索、关联、收藏导出也不会包含它们。本地维护的副本不因此删除。

## 地图资料

核查日期：2026-09-06。三角洲行动来源为[国服官方地图工具](https://df.qq.com/cp/a20240729directory/)，当前归档覆盖 6 张烽火地带地表图与 14 张全面战场 PC 攻防底图；黑鹰坠落战役暂未找到公开底图。战地风云 6 使用 [EA 官方地图页](https://www.ea.com/games/battlefield/battlefield-6/features/maps)的 16 张地图视觉图，无畏契约使用 [Riot 官方地图页](https://playvalorant.com/en-us/maps/)的 13 张地图视觉图。PUBG 使用 [PUBG 官方地图页](https://pubg.com/en/game-info/maps/taego)核对地图清单，并归档 [PUBG Planet](https://pubgplanet.com/maps) 的 10 张 2D 地图平面图；Apex Legends 使用 [EA 官方地图中心](https://www.ea.com/games/apex-legends/apex-legends/game-objects/maps-hub)核对 6 张 BR 地图清单，并归档 [Apex Legends Wiki 地图图像](https://apexlegends.wiki.gg/wiki/Category:Map_images)。地图名称保留中文并附英文原名。

公开 2D 平面图另外记录在 `planImageUrl`：无畏契约 13 张使用 VALDB / Valorant API 的游戏内小地图，战地风云 6 9 张使用 Battlefield6.gg 的模式战术图，PUBG 10 张使用 PUBG Planet 的烘焙地形与点位图，Apex Legends 6 张使用 Apex Legends Wiki 的 2048 级地图图像。卡片会标记图的类型与来源，不把静态平面图误称为完整互动地图。

地图记录还保留 `wikiUrl`：战地风云 6 与无畏契约跳转到对应地图 Wiki，三角洲行动跳转到 Delta Force Wiki 的地图索引；详情弹窗与卡片都提供 `Wiki ↗` 入口。无畏契约额外保存 `planCalloutPoints`，把 VALDB 的点位名称和百分比坐标直接叠加在地图上。

`assets/maps/delta-force/` 保存 2048 × 2048 JPEG 底图与 512 × 512 缩略图，`assets/maps/delta-force-maps.zip` 提供合集及来源说明。图片由官方公开的 zoom-3 切片按原坐标拼接，未增改地形或点位。它们是二维参考图，不是 3D 模型、编辑器工程或可导入游戏的关卡文件。

每张底图保留专属官方地图链接。互动地图使用本地快照，最高层级使用官方原始切片，较低层级由本地生成；官方工具本身缺少的 24 张潮汐监狱边界切片保留为空白。归档不声称包含当前赛季的实时点位，版权归腾讯所有。

互动资源重建由 `scripts/package_delta_interactive.py` 完成。它读取被 Git 忽略的 `local-only/delta-official-source/` 与 `local-only/delta-layers.json`，将文件复制到公开资源目录并生成低层级切片索引；重新抓取官方资源时应先更新本地缓存，再运行打包脚本。

需要重建归档时安装 Pillow 后运行 `python3 scripts/archive_delta_maps.py`；已有图片默认跳过以避免重复请求。只有明确核实来源更新后才替换对应图片，并更新核查日期。

## UGC 双榜每日监控

侧栏「UGC 榜单」跟踪 CS2、Roblox、堡垒之夜社区和 Minecraft。每个平台提供每日热榜前 100、历史最热门前 200，共 1200 条；支持跨日升降、近 7 天走势、新入榜、强势新进榜、历史快照与中文介绍导出。

本地 AI 定时任务每周四北京时间 20:00 运行一次，统一维护榜单与目录，不另设每日采集或自动补跑。“每日热榜”仅为现有视图名称。首日建立真实基线，随后按保存的历史比较并明确对比日期与间隔，采集失败保留原快照和原更新时间。页面每分钟检查更新后的数据文件。来源、统计口径、执行和故障规则见 [UGC 监控说明](docs/ugc-monitor.md)。

```powershell
python scripts/sync_ugc.py
python scripts/prepare_ugc_chinese.py --refresh-sources
# 按监控说明完成待审核的中文介绍后，再做完整校验。
python scripts/test_ugc.py
node scripts/validate_ugc.cjs
```

本地修改不自动发布；已有公开构建会包含 UGC 前端和快照文件。

「全部收录」提供四个平台公开来源目录，不设作品数量上限，按真实断点持续接续。支持跨分片检索原名、中文参考名、作者、编号、玩法与分类，分页展示作品自己的公开图片；顶部搜索随页面滚动常驻。全站玩法模式、版本目录、地图、主题道具、收藏及 UGC 目录都支持“大图 / 小图”切换，默认为小图，并在当前浏览器共用记忆设置。原名和作者直接可见，中文名放在括号内仅供参考；中文审核、作品身份和封面维护状态保留在数据与报告中，公开页面不提供这些维护筛选。每周四 20:00 的同一次任务承接目录、作者/统一编号核实、缺图补查和 Luna 中文审核；未核实内容保持待整理状态。具体边界与验收方式见 [目录规范](docs/ugc-catalog.md)。

## 项目结构

```text
.
├── index.html                  # 页面结构与静态入口
├── app.js                      # 数据加载、筛选、时间画板、采集、导出、分享图
├── styles.css                  # 页面视觉与响应式布局
├── data/
│   ├── modes.json              # 玩法案例数据源，顶层为 JSON 数组
│   └── fortnite-sync-draft.json # Fortnite 同步脚本输出草稿
├── scripts/
│   └── sync_fortnite.py        # 抓取 Fortnite 官方页面 meta 信息的本地脚本
├── assets/                     # favicon 与本地图片素材
├── start.command               # 启动本地静态服务器
└── stop.command                # 停止本地静态服务器
```

## 数据结构

所有玩法数据集中存放在 `data/modes.json`，顶层是数组，每个条目是一个玩法对象。

| 字段 | 类型 | 必填 | 说明 |
|------|------|:--:|------|
| `id` | string | 是 | 唯一标识，格式 `{game}-{mode-kebab-case}-{year}`，如 `pubg-intense-br-2023` |
| `game` | string | 是 | 游戏名，用于游戏筛选，如 `"Fortnite"`、`"PUBG"`、`"和平精英"`、`"Apex Legends"`、`"三角洲行动"` |
| `modeName` | string | 是 | 模式/玩法名称，作为卡片标题 |
| `year` | string | 是 | 年份标注，显示在卡片右上角 |
| `date` | string | 是 | 简化日期，用于分享图日期显示 |
| `gameplayTypes` | string[] | 是 | 核心玩法枚举数组，首项为主要归属，见下方分类系统 |
| `isLtm` | boolean | 是 | 该案例是否标为限时模式；独立于核心玩法 |
| `tags` | string[] | 是 | 原有标签，保留供兼容；不再作为核心玩法或 LTM 的判断依据 |
| `type` | string[] | 是 | 中文类型标签，显示在卡片标签行 |
| `oneLineRule` | string | 是 | 一句话规则描述，卡片摘要区 |
| `mechanicChange` | string | 是 | 玩法机制变化 |
| `tempoImpact` | string | 是 | 对游戏节奏、行动路径、风险收益的影响 |
| `designObservation` | string | 是 | 通用可复用的设计洞见，最核心字段 |
| `aiCommentator` | string | 否 | 设计观察署名；未填写时页面使用默认 AI 评论署名 |
| `sourceUrl` | string | 是 | 官方来源链接，卡片底部「来源」按钮使用 |
| `imageUrl` | string | 是 | 卡片顶部封面图 URL，优先使用官方公告头图 |
| `imageSource` | string | 是 | 图片来源标注，显示在图片左下角，如 `"官方公告头图"` |
| `launchDate` | string | 是 | 实际上线日期 ISO 8601，如 `"2023-01-17"` |
| `launchLabel` | string | 是 | 上线时间中文显示标签，卡片蓝条使用 |
| `launchNote` | string | 是 | 时间备注，用于说明上线时间的验证来源 |

## 核心玩法与 LTM 标签

核心玩法回答「对局以什么循环组织」，LTM 回答「这个案例是否属于限时模式」。两者分开保存与筛选。

| gameplayTypes 值 | 页面名称 | 归类依据 |
|-----------------|----------|----------|
| `br` | BR（大逃杀） | 大逃杀框架及沿用该框架的变体 |
| `warfare` | 大战场 | 大规模阵营交战、前线推进、攻防与载具战 |
| `bomb` | 爆破模式 | 回合制安装、守护或拆除目标 |
| `extraction` | 搜打撤 | 入局搜集、承担损失风险、带出收益 |
| `pve` | PVE | 以对抗 AI 敌人、合作任务或战役为主 |
| `casual` | 其他（休闲） | 不属于上述框架的死斗、枪械竞赛、派对与训练玩法 |

BR 中同时收录核心 BR 和限时 BR。例如 Reload、Zero Build 与 Floor is Lava 同在 BR 下，Floor is Lava 额外显示 LTM。选择「BR（大逃杀）」浏览全部 BR，再将「模式标签」设为「LTM（限时模式）」可只看限时 BR。

```json
{
  "gameplayTypes": ["br"],
  "isLtm": true
}
```

`isLtm` 针对案例所记录的模式版本，不表示今天仍然开放。`false` 表示未标为 LTM，不代表已确认永久开放。普通地图更新、测试招募、限时奖励活动本身不自动等于限时模式。原 `br-ltm` 混有常规变体，不能直接当成新的 LTM 判断条件。

含 PvE 元素的 BR 仍归 BR；搜打撤中的怪物或 Boss 不改变其搜打撤归属。模式内的新规则与地图更新跟随所属核心玩法。确实同时作用于多个模式的案例可有多个归属，例如三角洲夜战属于大战场与搜打撤；筛选结果按 id 去重，总数不重复计算。时间画板按数组首项归属展示一次，因此分轨数量可与多归属筛选数量不同。

玩法机制、关卡机制继承关联原案例的核心玩法，用于交叉检索；分析卡本身不标 LTM。`type` 继续补充规则细节，例如「16 人」「自动复活」「高地争夺」。

核心玩法和 LTM 筛选可由链接恢复，例如 `#modes?gameplay=br&tag=ltm`；打开或关闭详情会保留这两项筛选。

## 维护流程

自 2026-09-16 起，采集范围同时包含「基础局内体验更新」：地图/POI、地图交互物、装备道具、移动转点、资源经济、救援返场、战斗规则和局内操作反馈。即使没有新模式名称，也需检查并整理。详见 [基础体验更新收集口径](docs/core-experience-updates.md) 和 [FF 首批清单](docs/free-fire-core-updates-2026-09-16.md)。资料保存在 `data/core-updates.json`，独立覆盖账本为 `data/core-update-source-coverage.json`。2026-09-18 已接入案例库、动态和时间轴，通过资料类型和更新类别筛选；基础更新与模式案例分别计数。图片归档在 `assets/core-updates/`，来源和文件校验记录在 `data/core-update-image-sources.json`。运行 `node scripts/validate_core_updates.cjs` 检查图片、日期、筛选、分组与导出。

展示文字以简体中文为主。模式标题使用「中文（英文原名）」；道具、地点与能力先说明含义和用途，再保留必要的原名。没有核实的官方中文名采用说明性译法，未知效果与不同版本的规则分别注明。翻译展示文字时保留 `id`、`game`、来源链接、分类和关联关系。

2026-09-06 已逐条检查全部 148 个模式，修订 140 条中文内容，并同步整理关联研究卡。覆盖范围、已核对的规则修正与待核实项目见 [中文可读性核查记录](docs/chinese-readability-review-2026-09-06.md)。

新增或更新玩法时，优先按这个顺序处理：

1. 从官方公告、补丁说明、官网玩法页、Steam 官方公告或官方社区帖子确认规则和上线时间。
2. 查阅 `data/modes.json`，确认没有重复 `id`，也没有同一玩法的重复收录。
3. 按数据结构补全字段，尤其是 `gameplayTypes`、`isLtm`、`launchDate`、`launchNote`、`mechanicChange`、`tempoImpact` 和 `designObservation`。
4. 只使用官方图片源，优先取 `og:image`、官方公告头图或官方 CDN 图片。
5. 核心玩法与游戏计数根据数据自动生成；先确认主要玩法，再单独判断是否为 LTM，不按游戏名称或旧标签猜测。
6. 启动本地服务器，验证首页动态、筛选、时间画板、卡片图片、分享图、Markdown 导出和 Canvas 导出。

常用校验命令：

```bash
node scripts/validate_taxonomy.cjs
node scripts/validate_tactical_items.cjs
jq 'length' data/modes.json
jq -r '.[].id' data/modes.json | sort | uniq -d
jq 'map(select(.launchDate == null or .launchLabel == null or .sourceUrl == null or .imageUrl == null)) | length' data/modes.json
jq 'group_by(.game) | map({game: .[0].game, count: length})' data/modes.json
```

## 图片规范

硬性规则：禁止使用任何非官方渠道的图片，包括第三方游戏资讯站、百科站、个人博客、视频截图、用户上传图和带水印图片。

主题道具目录例外（用户于 2026-10-12 明确授权）：`data/tactical-items.json` 中暂缺可辨认官方图片的条目，可以使用带明确出处的社区道具图或实机场景图。页面与导出必须区分官方和社区来源，保留官方查找范围、缺图原因、原始图片地址和来源页。当前 136 项全部配图，其中 124 项官方、12 项社区补图；具体条目见 [专题规范](docs/fortnite-tactical-items.md#道具图片)。此例外不扩展到模式和基础体验更新的公开封面。

优先级：

1. 官方公告头图，通常来自 `og:image` 或文章首张 16:9 配图。
2. 官方主站、官方活动页或官方 CDN 的视觉图。
3. Steam 官方商店、Steam 官方公告流或平台方官方素材。

图片 URL 应该是可直接访问的 CDN 地址，不加查询参数，除非确实需要缓存控制；已核实的官方素材也可以归档到 `assets/modes/`，此时在记录中保留 `imageAssetSourceUrl` 追溯原始 CDN。无法确认来源时，不要用作正式封面图。

已认证图片源：

| 游戏 | 可用来源 |
|------|----------|
| PUBG / Krafton | `wstatic-prod-boc.krafton.com`、`shared.akamai.steamstatic.com` |
| Fortnite / Epic Games | `cdn2.unrealengine.com`；由官方开发文档图片元数据核实的 `d1iv7db44yhgxn.cloudfront.net/documentation/images/` |
| 和平精英 / 腾讯 | `game.gtimg.cn/images/gp/`、`static.gametalk.qq.com/image/`、`gp.qq.com/gicp/news/` |
| 三角洲行动 / 腾讯 | `df.qq.com`、`game.gtimg.cn/images/dfm/`、`steamcommunity.com/app/2507950`、`steamstore-a.akamaihd.net/news/externalpost/steam_community_announcements/` |
| Apex Legends / EA | `drop-assets.ea.com`、`shared.akamai.steamstatic.com` |

Apex 图片现状：截至 2026-05，wiki.gg、Fandom 和部分 EA 新闻页无法稳定获取各模式专属图标或头图。当前 Apex 多个模式使用 EA `drop-assets.ea.com` 的 Generic Keyart，图片源标注为 `"EA Official — Apex Legends Generic Keyart"`。后续如果发现可访问的官方模式专属图源，再逐一替换。

## 同步脚本

`scripts/sync_fortnite.py` 是本地同步脚本雏形，用于抓取来源页面的标题、描述和 Open Graph 图片，并写入审阅草稿。脚本当前以 Fortnite 官方页为主要使用场景，但默认会读取 `data/modes.json` 中已有的 `sourceUrl`：

```bash
python3 scripts/sync_fortnite.py
python3 scripts/sync_fortnite.py --url "https://www.fortnite.com/news/..."
```

默认输出：

```text
data/fortnite-sync-draft.json
```

脚本不会自动改写 `data/modes.json`。草稿需要人工或 Codex 审阅后，再整理成正式玩法卡片。

## 后续规划

- 继续补齐各游戏 2026 年玩法节点，并区分新模式、返场和规则微调。
- 扩展玩法时间画板：支持按年度、季度、玩法母题和游戏分轨进行更强的对比。
- 做年度玩法运营复盘：统计新模式数量、返场比例、母题分布、空窗期和节假日填充策略。
- 为数据维护补充自动化检查：重复 `id`、缺失字段、非官方图片域名、不可访问来源链接。
- 将导出的 Markdown 和 Canvas 更好地接入 Obsidian 玩法研究工作流。


### Free Fire BR / CS 版本详录

[当前版本详录](docs/free-fire-patches/README.md) 已按 BR、CS、通用局内调整拆分。案例库保留原有模式/基础更新卡，并提供版本详录入口；时间画板有 BR/CS 版本两线。各版分类小节、参数表和公告正文插图保存在 `data/free-fire-patches.json` 与 `assets/ff-patches/`。其他玩法及局外章节为目录摘要，不代表连续历史覆盖。

版本详录将官方图片直接嵌入有关小节，总览和其他章节图片也直接展示，保留原比例与原图链接。BR/CS 筛选后的剩余图片仍在“其余原文配图”区域可见；Markdown 同步嵌图。后续所有 FF 公告必须逐一核对正文图片清单，不能只存文件或放入默认折叠图库。

更新详录后运行 `python3 scripts/build_ff_patch_docs.py`、`node scripts/validate_ff_patches.cjs`，再执行原有 core/taxonomy 校验和公开构建。本地修改不自动部署。
