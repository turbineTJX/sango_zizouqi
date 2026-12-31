# 《三国·君临》桌面 UI 清单

**审计对象**　sango_zizouqi 的网页与 Windows Electron 客户端。网页和客户端复用 [index.html](../../index.html) 与 [app.js](../../app.js)。当前项目没有 Godot 场景和 Control 节点。按用户确认，以下以 DOM、Canvas、SVG、原生窗口及其状态为单位。只评估桌面，不改运行时代码，也不纳入手机验收。

**如何使用**　先在此处按编号找界面，再查同编号的[路径](UI_NAVIGATION_MAP.md)和[字段取舍](UI_INFORMATION_HIERARCHY.md)。操作路径和改造顺序见[交互审查](INTERACTION_AUDIT.md)。[删减依据](UI_REDUNDANCY_REPORT.md)、[十一类样板](UI_DESIGN_PROPOSAL.md)、[待确认项](UI_REVIEW_QUEUE.md)供评审。编号是文档索引，不能显示给玩家。

## 范围与证据

- 本地 HEAD 为 `c6198884`，含并行未提交改动，按工作区实况取样。另比对主线 `cba8e22d` 和 [桌面设计规范](../../docs/界面设计规范.md)。主线 app.js 已为出征复核增加地图取景，适性改用设计表标签。两者不算两个页面。未把规范里的纸墨样板当成运行画面。
- 用 Git 列出跟踪和未忽略的新文件，读取 1,848 份源文件。mjs 1768、js 9、css 28、html 27、java 1、cjs 2、py 7、ps1 2、cmd 3、vbs 1。包括构建、测试和文档脚本，排除安装依赖、忽略的产物及临时目录。全量文本检索后人工沿渲染、事件和规则函数追踪，并非逐文件人工通读。HTML 中的资料册、工具、图集、测试夹具不计游戏入口。客户端手册单列。
- 共 104 个可定位的界面或状态，含 69 个 app.js 中直接赋值、判断或打开的具名弹层键。它们不是 104 个独立页面。根渲染只有 lobby、map、battle、observe、ending。同一对象的分页、同一选择器的不同数据、不同剧本和不同角色不重复计数。代码键列含审计简写，只有末尾列出的弹层键逐字对应 ui.modal。
- **实拍**　Edge 独立演示档，1440×900。interface 组拍到主菜单、剧本、势力、战役、天下图、设置和布阵。council 组拍到地图入口、本旬安排、开议裁决、批准后及重要奏报。listDetails 另拍到城市筛选与许昌闲员。Electron 隔离配置实拍预览进度和主菜单，游戏内容区 1424×921。截图暂存在本机 outputs/ui-audit-1230，未提交图片。其余以静态证据为准。
- **未跑通**　listDetails 后续找不到指定候选 yu，affairs 未找到 town-9 的旧控件，battle-review 在构造战况时收到“未知军令”。不能据此认定游戏故障。未验证安装包、系统文件框实际写盘、全部随机事件和每档可达性。凡标待核，只有处理器或条件分支证据。

## A　开局与教学

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|A01 主菜单|`modes`|[campaign-lobby.mjs](../../campaign-lobby.mjs) · `modeLobby`|入口动作与存档可用性|选 A02/A06、E 组或 S02，子页返回首页|
|A02 选择剧本|`national.scenario`|[national-lobby.mjs](../../national-lobby.mjs) · `nationalLobby`|nationalDraft、内置剧本及自编库|选剧本进 A03，返回首页|
|A03 选择势力|`national.faction`|[national-lobby.mjs](../../national-lobby.mjs) · `nationalWorld`|nationalWorld、所选势力、allAI|对照主城与府数量，选势力或观战，查 A04、调 A05，开局→M01，返回重选|
|A04 开局明细|`national-detail`|[national-lobby.mjs](../../national-lobby.mjs) · `nationalDetailMarkup`|openingForce 的城市与武将|查城市或武将、筛选排序→关回 A03|
|A05 势力策略|`national-strategies`|[national-lobby.mjs](../../national-lobby.mjs) · `nationalStrategyMarkup`|nationalDraft、strategyChoices|调整开局草案→确认返回，未开始不推进|
|A06 战役模式|`custom/campaign`|[campaign-lobby.mjs](../../campaign-lobby.mjs) · `campaignLobby`|customBattle、地图库与已过课程|选模板、课程或配双方，进 A07/A08、E01/E03/E04，返回首页|
|A07 战役编成|`scenario-setup`|[scenario-setup.mjs](../../scenario-setup.mjs) · `scenarioSetupSteps`|scenarioSetup 草案、兵额、角色与三槽配装|编队、复核、选队、任职、检查→应用到来源，可退步|
|A08 战前确认|`scenario-review`|[scenario-setup.mjs](../../scenario-setup.mjs) · `scenarioReviewMarkup`|validateCustomBattle 后的草案|确认进 B01，取消回 A06|
|A09 战役军团资料|`scenario-army-info`|[app.js](../../app.js) · `selectedArmy`|战场我方 units 或当前军团|查队伍→关闭，独立战役布阵时改走 A07|
|A10 桃园教学|`tutorial`|[peach-tutorial.mjs](../../peach-tutorial.mjs) · `createPeachTutorial`|三将实付金与补兵、前次净变化、独立演练阵位|练习→B01/R07，可退出到 A01 或从内政、军事指引正式开局|

## M　地图与空间命令

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|M01 天下地图与时间 HUD|`map`|[strategic-hud.mjs](../../strategic-hud.mjs) · `campaignTurnControl`|campaign 日期、势力、暂停与计算状态|定位、缩放、进行或暂停，开 M02/M03/G01，旁观可换视角|
|M02 地图快速目录|`mapDirectoryOpen`|[faction-directory.mjs](../../faction-directory.mjs) · `mapQuickDirectory`|可见世界、主城与府、闲员、军令终点和剩余天数|选行定位或管理，收起留图|
|M03 地图对象与命令菜单|`mapObject`|[map-object-menu.mjs](../../map-object-menu.mjs) · `mapObjectMenu`|可见对象、归属与筹划阶段|管理、查看、下令，关闭回图，敌情按可见性|
|M04 地图管理侧栏|`mapPanelOpen`|[strategic-view.mjs](../../strategic-view.mjs) · `strategicView`|strategyTab、当前城与军团|入 G04、L04、P01、L06，收栏回图|
|M05 侦察地图|`scouting`|[scouting-view.mjs](../../scouting-view.mjs) · `scoutingMarkup`|scoutSelection 路线草稿和可派人员|M06/L03→派遣或取消回图，可读 R01|
|M06 地图选点|`map-target`|[map-target-picker.mjs](../../map-target-picker.mjs) · `mapTargetCandidates`|任务上下文与合法候选点|搜索或点图→确认带回选择，取消还原来源|
|M07 奏报定位|`rewardMapReport`|[strategic-hud.mjs](../../strategic-hud.mjs) · `reward-return-report`|rewardMapReport 对应位置|看地图→返回原报|
|M08 城内近景|`cityScene`|[city-scene.mjs](../../city-scene.mjs) · `citySceneState`|城市地块、工程及人物活动|查地块与人物，缩回地图|

## L　名册与选择

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|L01 本势力名册|`faction-directory`|[faction-directory.mjs](../../faction-directory.mjs) · `factionDirectoryRows`|factionDirectoryRows 与筛选|查 D02/D06/L07/G07，返回名册|
|L02 情报范围|`info-menu`|[campaign-info.mjs](../../campaign-info.mjs) · `campaignInfoMenu`|infoScope 和典籍类别|对象索引 D02 或典籍 D01，关回图|
|L03 事务选人|`assignment-picker`|[assignment-picker.mjs](../../assignment-picker.mjs) · `assignmentPickerMarkup`|assignmentPick、候选与现任差事|侦察、外交筛选后交回调用方。G08 仅复用选人表，不另开 L03|
|L04 据点武将|`city-personnel`|[app.js](../../app.js) · `cityRosterMarkup`|personnelCity、城内人员筛选|查武将后回本城名单|
|L05 麾下武将|`campaign-personnel`|[app.js](../../app.js) · `campaignRosterMarkup`|势力武将与人员筛选|查人→返回，常驻入口待核|
|L06 战役与战线|`campaign-battles`|[strategic-view.mjs](../../strategic-view.mjs) · `battlesPanel`|可见在战记录及归档|准备 B05、切换 B06、看 R08/R09|
|L07 单战场|`faction-battle`|[strategic-view.mjs](../../strategic-view.mjs) · `battlesPanel`|按指定战役过滤的记录|查看或进入，关闭回 L01|
|L08 武将名录|`officers`|[app.js](../../app.js) · `rosterMarkup`|OFFICER_BY_ID 与查询|D07→回名录，主入口待核|
|L09 麾下群英|`owned-officers`|[app.js](../../app.js) · `field-sort-bar`|本方人员和排序|查看人物，外部入口待核|

## D　档案与释义

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|D01 说明与典籍浮层|`textDetails`|[app.js](../../app.js) · `textDetailsTab`|textDetails、选中条目和页签|翻页，关掉最上层还原底页|
|D02 情报索引与对象档案|`campaign-info`|[campaign-info.mjs](../../campaign-info.mjs) · `campaignInfoSections`|infoView、campaignInfoIndex 与可见世界|查关联对象、翻页、管理，按历史或来源返回|
|D03 部队属性|`unit-stats`|[app.js](../../app.js) · `unitStatsModal`|选中部队、作战修正|查 D04/D05，返回原选择|
|D04 武将详情|`unit-officer`|[app.js](../../app.js) · `officerUnitModal`|选中武将、关系与职务|查能力→还原人员或编制上下文|
|D05 战法详情|`tactic-detail`|[app.js](../../app.js) · `tacticDetailModal`|当前战法定义与生效条件|读说明→回原部队|
|D06 薪册请命|`office-review`|[office-view.mjs](../../office-view.mjs) · `officePanel`|petitioner 与薪俸信息|查看并按可用项办理，关闭回 L01|
|D07 名录人物资料|`catalog-detail`|[app.js](../../app.js) · `officerDetailMarkup`|catalogInspect、关系类型|查人物→名录按钮返回|
|D08 城门|`gate`|[app.js](../../app.js) · `siege.gate`|siege.gate.hp 与上限|查看→回战场|
|D09 战场设施|`battle-building`|[app.js](../../app.js) · `battle.buildings`|设施 id 对应建筑状态|查看→回战场|
|D10 贼寨|`bandit-camp`|[bandit-view.mjs](../../bandit-view.mjs) · `banditMarkup`|己方已探明的寨子、通行权和出兵地|本府或异地出击→P01 锁定原寨，确认或取消回图|
|D11 军团编制|`army`|[app.js](../../app.js) · `armyModal`|selectedArmy、canEditArmy|D03/P06/P07，关闭回来源，模式相关|
|D12 兵种与习得|`loadout`|[app.js](../../app.js) · `loadoutModal`|unitTactics、tacticLearning、兵种适性|对照兵种、查战法→返回|
|D13 列释义与羁绊浮签|`hover`|[bond-hover.mjs](../../bond-hover.mjs) · `installBondHover`|列释义与生效羁绊成员|移开或关闭，入口因组件而异|

## G　治理与议事

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|G01 议事厅|`council`|[council-view.mjs](../../council-view.mjs) · `councilMarkup`|hall 临时方案、reports 与实际现令|裁决后可只驳回剩余或恢复原案，批准回图或重新拟定，重要奏报可下钻|
|G02 本旬安排|`turn-plan`|[turn-plan-view.mjs](../../turn-plan-view.mjs) · `turnPlanMarkup`|turnPlan 的各类待办计数|办事或选方向进 P01，按来源回计划，现行入口待核|
|G03 势力内政与外交|`campaign-affairs`|[strategic-view.mjs](../../strategic-view.mjs) · `factionAffairsMarkup`|affairsTab、draft、筹划权限|拖动调序、置顶或逐格移动，委任、提案或答复进 G04/Q03，可回来源报告|
|G04 城内委任|`city-domestic`|[strategic-view.mjs](../../strategic-view.mjs) · `cityDomesticMarkup`|city、委任现状和编辑权限|点空缺或拖负责人头像到其他方向进 P01，点方向查 G05，关闭按 affairsReturn 回来源|
|G05 内政方向|`domestic-direction`|[domestic-direction-view.mjs](../../domestic-direction-view.mjs) · `domesticDirectionMarkup`|cityId、direction 与工作进度|查进度、解除或从空位选人。关闭回 G04|
|G06 内政提案|`domestic-proposals`|[domestic-proposal-view.mjs](../../domestic-proposal-view.mjs) · `domesticApprovalMarkup`|待批提案及 actionKey|审议→返来源，有余项可保持暂停|
|G07 俘虏处置|`prisoners`|[court-view.mjs](../../court-view.mjs) · `prisonerPanel`|本势力俘虏与处置资格|选处置进确认→按 prisonerReturn 回厅或名册|
|G08 宝物与授予|`treasures`|[treasure-view.mjs](../../treasure-view.mjs) · `treasuresMarkup`|treasurePick、检索词、归属及持有人|看 D01，同窗勾选或拖宝物到人选，确认授予或替换。取消回原筛选|
|G09 收支预算内页|`budget`|[city-budget.mjs](../../city-budget.mjs) · `cityBudgetMarkup`|cityBudget 与 cityBudgetDrafts|有权限时改值保存，切换前核对草稿|
|G10 城市科技折叠区|`technology`|[technology-view.mjs](../../technology-view.mjs) · `technologyMarkup`|城市研究状态与技术分支|展开详情，再收起|
|G11 外交办理区|`envoy`|[diplomacy-view.mjs](../../diplomacy-view.mjs) · `diplomacyMarkup`|diplomacyForm、提案版本、在途与合约|答复或安排出使、查履约→返回，可进 M06/Q03|
|G12 待执行命令内页|`orders`|[strategic-order-view.mjs](../../strategic-order-view.mjs) · `pendingOrdersMarkup`|等待命令与当前工作|按可用按钮处理或撤回→回日志|

## P　多步军令

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|P01 战略命令向导|`campaign-picker`|[strategic-command.mjs](../../strategic-command.mjs) · `commandSteps`|officerPick、commandRoute、编成预演|按任务选人编队，委任及出征可框选。选路、复核→提交或退上步，冲突到 Q01/Q02|
|P02 整军|`military-flow`|[military-flow.mjs](../../military-flow.mjs) · `militaryFlowMarkup`|militaryFlow、当前军团与调整预演|选用途、配置、任职及复核→确认或撤回，节点选项受限|
|P03 行军方式|`march-mode`|[app.js](../../app.js) · `marchArmy`|marchArmy、士气和行程|比较、选择并确认，关闭不换方式|
|P04 迎战步骤|`encounter-flow`|[military-flow.mjs](../../military-flow.mjs) · `encounterFlowMarkup`|对应战斗记录与守城候选|对阵、部队、控制权→接战或交托，可逐步退回|
|P05 两军相逢|`encounter`|[app.js](../../app.js) · `state.pending`|pending、攻守军和驻军|查看军团或开战，待决时关闭仍回此处，普通模式主链待核|
|P06 拆分军团简窗|`split`|[app.js](../../app.js) · `selectedSplit`|selectedSplit 与有兵队|勾选确认，错误留窗，区别于 P02|
|P07 合并军团简窗|`merge`|[app.js](../../app.js) · `selectedArmy`|同地本方其它军团|点同地候选合并，错误提示，区别于 P02|

## Q　决策与阻断

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|Q01 命令确认|`campaign-confirmation`|[app.js](../../app.js) · `pendingAction`|pendingAction 与变更清单|执行或 restoreCampaignConfirmation 回草案|
|Q02 内政改派中断|`domestic-interruption`|[app.js](../../app.js) · `interruptionMarkup`|interruption、原工作和替代任务|选时机，取消回 P01 或命令来源|
|Q03 外交改派中断|`diplomacy-interruption`|[app.js](../../app.js) · `diplomaticInterruption`|diplomaticInterruption 与使臣事务|立即或稍后，取消回外交|
|Q04 君主被俘与继位|`court`|[court-view.mjs](../../court-view.mjs) · `courtDialog`|pendingCourt、赎金或继承候选|答复或推举，关闭仅撤二次确认|
|Q05 战果与任命|`postbattle-appointments`|[postbattle-appointments.mjs](../../postbattle-appointments.mjs) · `pendingArmyAppointments`|pendingAppointments 和任职草稿|填缺并提交，未解决会再次置顶|

## B　战场与实时指挥

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|B01 布阵与后备|`battle.deployment`|[battle-council.mjs](../../battle-council.mjs) · `battleReserveBenchMarkup`|未锁定战场、部署选择与后备|拖放、重置、指定后备入口、开始→B02|
|B02 实时战场 HUD|`battle`|[app.js](../../app.js) · `mountBattlePage`|battle 双方、战斗时间、暂停状态|暂停显示敌我姓名与低兵提醒，继续后收起。可开 B03/B04/B07，结算→R07/R08 或 Q05|
|B03 战场军议|`show-council`|[battle-council.mjs](../../battle-council.mjs) · `battleCouncilMarkup`|isBattleCouncil、编队和撤退策略|调阵、撤退设置、任命→继续，依战斗阶段|
|B04 战况、日志、工具抽屉|`battlePanel`|[app.js](../../app.js) · `arena-panel`|battlePanel 与事件筛选|切战况、事件或工具，再点或关闭收起|
|B05 战斗准备队列|`campaign-encounters`|[app.js](../../app.js) · `activeBattles`|activeBattles 的 awaiting 与援军状态|P04、聚焦或军议，按剩余事项重判|
|B06 确认切换|`campaign-navigation`|[app.js](../../app.js) · `campaignNavigation`|campaignNavigation、原战场是否结束|确认聚焦或旁观，取消留原场|
|B07 军略选择与范围|`stratagem-picker`|[stratagem-area-view.mjs](../../stratagem-area-view.mjs) · `areaPreview`|当前可用军略与范围草稿|需要时框选范围→施放或取消|
|B08 援军抵达|`reinforcement-arrival`|[app.js](../../app.js) · `reinforcementArrivalMarkup`|reinforcementCouncil、抵达军团|继续或军议，普通模式另走 B05|
|B09 战场旁观|`observe`|[strategic-view.mjs](../../strategic-view.mjs) · `observedBattleMarkup`|observedBattleId 对应可见战场|旁观，切换或失效回地图，无本方布阵权|
|B10 战场临时查阅|`battleInspection`|[battle-inspection-view.mjs](../../battle-inspection-view.mjs) · `battleInspectionBriefMarkup`|battleHealth 与选中队的实际状态|查阅、返回或符合条件时继续|
|B11 战场指引|`battle-help`|[battle-help.mjs](../../battle-help.mjs) · `battleHelpMarkup`|实战阶段、面板与指引进度|按金框操作或跳过，问号查阅主题|

## R　奏报、战果与回顾

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|R01 侦察报告|`scout-report`|[scouting-view.mjs](../../scouting-view.mjs) · `scoutingReportMarkup`|任务与探报键|查该任务报告，关闭按现有层恢复|
|R02 沿途探报|`opening-scout-report`|[opening-scout-lesson.mjs](../../opening-scout-lesson.mjs) · `scoutLessonReport`|scoutLessonStage 与首旬发现|读探报并继续|
|R03 待答复奏报|`domestic-alerts`|[app.js](../../app.js) · `pendingReportDecisions`|pendingReportDecisions 与已读集合|查 R05 或办理，关闭记已阅并保存，答复另计|
|R04 近期奏报|`journal-reports`|[app.js](../../app.js) · `recentActivityReports`|recentActivityReports|查近期事项或 R05，关闭回日志|
|R05 事项详情|`activity-record`|[app.js](../../app.js) · `activityRecord`|本方 activity.nodes 的指定事件|查看或转 G03，关回 returnModal，缺省 R03|
|R06 日志|`journal`|[strategic-view.mjs](../../strategic-view.mjs) · `campaignJournalMarkup`|可见日志与 journalTab|筛选，进 R04 或关联事项→回图|
|R07 独立战报与教学结果|`report`|[battle-report-view.mjs](../../battle-report-view.mjs) · `battleReportMarkup`|report、分次军略护盾记录、课程进度与测试战役|R10/R11、重战或返回，教学按通关分流|
|R08 普通模式战报|`campaign-report`|[app.js](../../app.js) · `battleRecord`|可见 battleRecord.report|回放或关闭→reportReturn 或后续奏报|
|R09 归档战报|`campaign-archive`|[app.js](../../app.js) · `campaign.archive`|可见 archive 条目|只读摘要，按 snapshotReturn 返回|
|R10 战场回放|`campaign-replay`|[strategic-view.mjs](../../strategic-view.mjs) · `replayMarkup`|currentReplayRecord 和播放位置|播放、定位→回战报或来源|
|R11 战斗日志|`scenario-journal`|[app.js](../../app.js) · `r.logs`|report.logs 和日志筛选|切过滤条件→回战报|
|R12 战史快照|`campaign-history`|[strategic-view.mjs](../../strategic-view.mjs) · `snapshotMarkup`|战线记录和所选日|选日查看→回 snapshotReturn|
|R13 旬收获|`harvest-review`|[app.js](../../app.js) · `harvestReviewId`|全旬净变化与入库、探报和连携|展开看筹划与执行收支，收起或 Esc 后从本旬收获重开|
|R14 整局回顾|`ending`|[campaign-ending-view.mjs](../../campaign-ending-view.mjs) · `campaignEndingMarkup`|campaignEnding 汇总与分页|分页、导出、看地图或新局，M01 可再开回顾|

## S　系统与辅助

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|S01 游戏与教学设置|`settings`|[app.js](../../app.js) · `settingsMarkup`|教学状态、声音和指引偏好|S02/S04/S05、导入或调整，教学只显示对应功能|
|S02 游戏存档与导出|`archives`|[app.js](../../app.js) · `archiveListMarkup`|archiveEntries、导出模式和可写性|读档、新建、备份、导出或 S03，显式按钮回设置或关闭|
|S03 覆盖或删除|`archive-confirm`|[app.js](../../app.js) · `archiveConfirm`|手动档、操作类型与预期版本|确认校验目标版本，成功或失败刷新列表，取消回列表|
|S04 新开一局|`reset`|[app.js](../../app.js) · `reset-confirm`|当前局自动档覆盖规则|确认到 A02，取消不重开|
|S05 页面指引与目录|`page-guide-root`|[page-guide-view.mjs](../../page-guide-view.mjs) · `guideCatalogueMarkup`|pageGuideId、偏好、当前步骤|切主题、教学或 S06→还原底层|
|S06 客户端操作手册|`manualWindow`|[packaging/desktop.mjs](../../packaging/desktop.mjs) · `manualWindow`|客户端随包手册|独立模态阅读窗，关闭归还游戏|
|S07 客户端预览启动窗|`splash`|[packaging/preview-loading.mjs](../../packaging/preview-loading.mjs) · `createLoadingWindow`|预览准备阶段与进度|准备完交棒 A01，启动异常由系统错误框提示|
|S08 导入导出文件框|`file`|[runtime-platform.mjs](../../runtime-platform.mjs) · `exportSaveFile`|选定文件、备份标志和平台能力|系统框结束回来源，浏览器下载路径由环境决定|
|S09 场景等待层|`sceneLoading`|[scene-loading.mjs](../../scene-loading.mjs) · `SceneLoading`|目标场景与资源等待进度|等待资源→进入目标或提示错误|
|S10 轻提示与武将语音条|`toast/voice`|[index.html](../../index.html) · `officer-voice`|动作反馈与语音事件|短暂呈现，不新增返回层|

## E　内容编辑

|编号与界面|代码键或状态|定位文件与检索词|业务数据|主要操作|
|---|---|---|---|---|
|E01 武将编辑器|`officers.editor`|[officer-editor.mjs](../../officer-editor.mjs) · `createOfficerEditor`|本地武将库、当前编辑对象|选人编辑本地库→返回记录入口|
|E02 剧本编辑器|`scenario-editor`|[scenario-editor-panels.mjs](../../scenario-editor-panels.mjs) · `scenarioEditorPanel`|剧本文档和关联武将库|总览与各表编辑→保存或返回|
|E03 宝物编辑器|`treasure-editor`|[treasure-editor.mjs](../../treasure-editor.mjs) · `createTreasureEditor`|宝物包与当前编辑项|编辑宝物库→回来源|
|E04 战场地图编辑器|`maps`|[battle-map-editor.mjs](../../battle-map-editor.mjs) · `createBattleMapEditor`|地图库与自定义战役|绘制、保存或应用到自定义战役→返回|
|E05 随机武将候选区|`randomRoster`|[random-officers-view.mjs](../../random-officers-view.mjs) · `randomRosterMarkup`|空余名额、抽取条件与候选|核对后回编辑器|

## 内嵌结构与易混淆入口

- M01 分列己方主城与府，另列仍有空闲武将的据点数。军团、战场与城市走快速目录，人才、部队走完整名册。M04 同一侧栏可换城、节点、军团、人员与战线。城市有驻城部队、工程、科技、战后恢复和事件相关内容，出现条件各异。近景、村落、瞭望设施和都市圈在地图或对象资料中绘制。
- D02 五类索引按可见世界取数。城有基本、都市圈、收支预算、驻军、武将与内政、当前动态。军团有基本、所属部队、指挥与军略。部队有基本、能力、战法、军略、特性、羁绊、所属武将。武将有基本、兵种适性、特性、战法、军略、交情、家谱、羁绊、列传、当前动态。势力有基本、收支预算、城池与军团、部队与武将。缺资料时按实际分组显示。工作、命令、旅程、使节、侦察、俸禄、宝物、羁押等关联明细不能据此推断有独立菜单。
- L02 另有特性、战法、羁绊和军略典籍。G01 有战略、内政、人事、外交、侦察及重要奏报。G11 包括经费与留存、待答复、等待结果、出使、使臣、接洽中、条约与履约、接洽记录。B04 的工具、事件和战况共用抽屉。B11 有入门、操作、用兵、状态。B01/B03 共用战场和后备、任命等组件。
- 编辑器使用专有 data 属性。排序表头、分兵滑杆、兵装选项、编成职务、出征选路、快捷搜索、战况浮签、音量和字幕不各立新页。原生退出由 runtime-platform 转交客户端，普通网页能否关闭由浏览器决定。预览启动窗仅在 projectPreview 分支核实。
- G02 的独立向导与 G01 的本旬安排不能按同名合并统计。openingPlan、turnPlanBadge 等存在定义不等于现行 HUD 挂载。L08/L09 及 P05–P07 等保留分支先查可达性，不能凭历史手册补入口。

## 弹层覆盖核对

`activity-record` R05 · `archive-confirm` S03 · `archives` S02 · `army` D11 · `assignment-picker` L03 · `bandit-camp` D10 · `battle-building` D09 · `battle-help` B11 · `campaign-affairs` G03 · `campaign-archive` R09 · `campaign-battles` L06 · `campaign-confirmation` Q01 · `campaign-encounters` B05 · `campaign-history` R12 · `campaign-info` D02 · `campaign-navigation` B06 · `campaign-personnel` L05 · `campaign-picker` P01 · `campaign-replay` R10 · `campaign-report` R08 · `catalog-detail` D07 · `city-domestic` G04 · `city-personnel` L04 · `council` G01 · `court` Q04 · `diplomacy-interruption` Q03 · `domestic-alerts` R03 · `domestic-direction` G05 · `domestic-interruption` Q02 · `domestic-proposals` G06 · `encounter` P05 · `encounter-flow` P04 · `faction-battle` L07 · `faction-directory` L01 · `gate` D08 · `harvest-review` R13 · `info-menu` L02 · `journal` R06 · `journal-reports` R04 · `loadout` D12 · `map-target` M06 · `march-mode` P03 · `merge` P07 · `military-flow` P02 · `national-detail` A04 · `national-strategies` A05 · `office-review` D06 · `officers` L08 · `opening-scout-report` R02 · `owned-officers` L09 · `postbattle-appointments` Q05 · `prisoners` G07 · `reinforcement-arrival` B08 · `report` R07 · `reset` S04 · `scenario-army-info` A09 · `scenario-journal` R11 · `scenario-review` A08 · `scenario-setup` A07 · `scout-report` R01 · `scouting` M05 · `settings` S01 · `split` P06 · `stratagem-picker` B07 · `tactic-detail` D05 · `treasures` G08 · `turn-plan` G02 · `unit-officer` D04 · `unit-stats` D03

## 控件定位附录

对根目录游戏源、packaging 非 Android 入口及数据等候选文件提取模板标签、createElement、role、字面 data-action 和其他 data 属性。命中 125 份，225 种静态动作值。下列数字是源码命中次数；循环一处可生成多行，动态按钮工厂、画布命中区和事件委托不能按静态次数推算实例。缓存画布、选择器和装饰属性也会命中，不直接证明可点击。空项表示未命中该模式。引擎层面没有可枚举的固定节点树。

|文件|标记或角色（@）|静态动作|其它属性（省略 data-）|
|---|---|---|---|
|[ability-cues.mjs](../../ability-cues.mjs)|button span×6 img strong|—|—|
|[ability-reference.mjs](../../ability-reference.mjs)|button|ability-reference|kind id effect|
|[ancient-atlas-terrain.mjs](../../ancient-atlas-terrain.mjs)|—|—|season|
|[app.js](../../app.js)|div×3 @button×3 @status×5 button×143 aside×5 main×4 canvas footer×6 section×6 header×6 nav×2 label×8 select×8 option×7 @dialog details×7 summary×7 input×6 template×2 b|audio-toggle retry-scenario rematch-scenario campaign-lobby lobby lesson-hints battle-help battle-panel show-council pause speed tactic-detail unit-stats battle-bonds-toggle battle-bond-side choose-stratagem close-battle-panel custom-edit army effects-mode settings help loadout reset-deployment deployment-cancel deployment-confirm close campaign-person-back inspection-back deployment-select reserve-entry-select reserve-entry-clear unit-officer battle-inspection-resume split merge campaign-command-next diplomacy-target-clear diplomacy-goal map-target-cancel map-target-confirm map-target-open strategy-confirm campaign-confirm-action scout-open diplomacy-assign-now diplomacy-assign-after battle-reinforcement-council battle-reinforcement-continue battle-onboarding-previous battle-onboarding-next march-mode-select march-mode-confirm campaign-command-return campaign-order-choice directory-back campaign-navigation-confirm campaign-info-back campaign-info-home scenario-launch-confirm owned-officers officers save load export import archive-cancel archive-confirm reset start-battle begin-lesson close-report confirm-split reinforcement-continue campaign-replay scenario-replay scenario-journal national-control map-quick-select bandit-open replay-toggle campaign-command-direction scout-dispatch campaign-selection-remove campaign-focus campaign-run|budget-draft-status audio-output building art-portrait art-scene inspect day panel skill command deploy-x deploy-y role first type formation map-object-kind campaign-army kind direction officer mode choice lesson split merge battle town selection-city field-sort sort-key personnel-filter scene-city city-building transfer-target map-camera-moving|
|[aptitude-display.mjs](../../aptitude-display.mjs)|—|—|aptitude-family|
|[army-appointments-view.mjs](../../army-appointments-view.mjs)|label select option×2 @status button|—|appointment-army army-id|
|[army-details.mjs](../../army-details.mjs)|section×2|—|supply-army supply-source|
|[army-inspection.mjs](../../army-inspection.mjs)|section button×2 header|ability-reference|kind id|
|[army-setup-view.mjs](../../army-setup-view.mjs)|label×9 select×5 option×6 button×15 input×6 details summary section×6 @alert header aside|troop-min troop-max|control-key id offset muster-unit officer art-portrait|
|[art-assets.mjs](../../art-assets.mjs)|img×2|—|—|
|[art-battle.mjs](../../art-battle.mjs)|canvas|—|—|
|[art-models.mjs](../../art-models.mjs)|canvas|—|—|
|[art-strategic-map.mjs](../../art-strategic-map.mjs)|canvas button×2 @button section|—|map-view art-ready city|
|[assignment-picker.mjs](../../assignment-picker.mjs)|label×2 button×4 input×2 section|assignment-picker-open campaign-person-detail assignment-picker-cancel assignment-picker-confirm|kind selected direction officer assignment-choice|
|[bandit-view.mjs](../../bandit-view.mjs)|@button details×2 summary×2 button|bandit-open campaign-pick|bandit-node camp x y art-portrait task town bandit-target|
|[battle-appointments-view.mjs](../../battle-appointments-view.mjs)|section|—|—|
|[battle-briefing.mjs](../../battle-briefing.mjs)|section×2 label×4 select×2 option×3 input×2 button×2|custom-event-remove custom-event-add|art-portrait custom-event index|
|[battle-building-art.mjs](../../battle-building-art.mjs)|—|—|painted-building|
|[battle-council.mjs](../../battle-council.mjs)|button×3 details×2 summary×2 label×3 input×4 section×2 header|unit-stats retreat-batch-apply battle-formation|council-unit inspect retreat-pick unit-retreat army-id formation|
|[battle-effects.mjs](../../battle-effects.mjs)|div×2 span×2 strong p|—|—|
|[battle-environment-art.mjs](../../battle-environment-art.mjs)|—|—|environment-asset map-terrain map-x map-y|
|[battle-experience-view.mjs](../../battle-experience-view.mjs)|section|—|—|
|[battle-help.mjs](../../battle-help.mjs)|button×2 details summary nav section|battle-help-tour battle-help-topic|topic|
|[battle-info.mjs](../../battle-info.mjs)|section×2|—|battle-info|
|[battle-inspection-view.mjs](../../battle-inspection-view.mjs)|section×3 button details×2 summary×2|tactic-detail|side inspect skill status|
|[battle-labels.mjs](../../battle-labels.mjs)|—|—|art-portrait|
|[battle-map-editor.mjs](../../battle-map-editor.mjs)|button×4 @button main header aside label×6 select×4 option×6 details×3 summary×3 input×3 section textarea @status|—|map-glyph map-cell map-editor-action x y map-editor-field id ground tool|
|[battle-map-view.mjs](../../battle-map-view.mjs)|section|—|tactic-aim|
|[battle-report-view.mjs](../../battle-report-view.mjs)|details×3 summary×3 header section×3|—|art-portrait|
|[battle-review.mjs](../../battle-review.mjs)|section|—|—|
|[battle-text-cache.mjs](../../battle-text-cache.mjs)|canvas|—|—|
|[bond-display.mjs](../../bond-display.mjs)|button×4 section×2|ability-reference text-details bond-overview|kind id details bond bond-tier bond-name bond-hover-key bond-contributors|
|[bond-hover.mjs](../../bond-hover.mjs)|div @tooltip|—|art-portrait|
|[bond-icons.mjs](../../bond-icons.mjs)|—|—|bond-icon|
|[campaign-ending-view.mjs](../../campaign-ending-view.mjs)|nav×2 button×6 main header section×3|ending-page ending-export ending-map ending-new settings|kind page|
|[campaign-info.mjs](../../campaign-info.mjs)|nav×3 button×11 section×4 label×2 input×2 progress details×2 summary×2 aside×2|info-menu-scope campaign-info-detail campaign-info-page campaign-info-peer campaign-info-tab campaign-info-scope campaign-info-clear|scope kind id page info-kind info-section metropolitan-member info-page art-portrait art-scene|
|[campaign-lobby.mjs](../../campaign-lobby.mjs)|main×2 header×2 button×13 section×2 nav a|settings strategy campaign-lobby officer-editor scenario-editor treasure-editor load exit-game lobby battle-map-editor continue-history|—|
|[city-budget.mjs](../../city-budget.mjs)|section @status×2 @alert label input button×2|city-budget-save city-budget-reset|city-budget label city-budget-key city-budget-id city budget-draft-status|
|[city-opportunities-view.mjs](../../city-opportunities-view.mjs)|section|—|—|
|[city-scene.mjs](../../city-scene.mjs)|@button button×3 header|campaign-info-detail|city-watchtower watchtower-radius model-scale model-building level map-building building-state building-progress city-building building-label site-anchor city-officer kind page id art-portrait scene-city grain-fill gate-condition model-size art-scene|
|[column-help.mjs](../../column-help.mjs)|button|—|column-title column-help|
|[combat-comparison.mjs](../../combat-comparison.mjs)|details×2 summary×2 nav button×4 section×3 input×3 label @status|combat-page campaign-selection-remove campaign-person-detail bond-overview|group page combat-panel art-portrait id command-army-unit officer|
|[council-view.mjs](../../council-view.mjs)|button section×2 label select option nav×2 aside @dialog header main footer|—|value art-portrait art-scene council-key kind index|
|[court-view.mjs](../../court-view.mjs)|button×3|court-decide prisoner-list prisoner-order|art-portrait id kind choice order|
|[custom-battle.mjs](../../custom-battle.mjs)|option×9 section×4 label×15 input×9 select×6 button×9 details summary @alert|scenario-setup-open custom-reinforcement-remove custom-reinforcement-add battle-map-editor custom-swap custom-wave-remove custom-wave-add launch-custom|custom-reinforcement index team reinforcement custom-option custom-wave|
|[decision-items.mjs](../../decision-items.mjs)|button div @tooltip|—|art-portrait preview list-detail|
|[decision-summary-view.mjs](../../decision-summary-view.mjs)|details summary section×2|—|—|
|[deployment-support.mjs](../../deployment-support.mjs)|button|support-preview-skill|support-unit skill formation-peer formation-strong support-target support-preferred support-source support-provider|
|[detail-panels.mjs](../../detail-panels.mjs)|div×2 @dialog×3|—|—|
|[diplomacy-view.mjs](../../diplomacy-view.mjs)|button×14 details×6 summary×6 section×8 header @status×4 input×4 option label×2 select|campaign-info-detail diplomacy-approve diplomacy-renegotiate diplomacy-reject diplomacy-dismiss diplomacy-assign map-target-open diplomacy-target-clear diplomacy-goal diplomacy-cancel-order diplomacy-budget|kind id proposal version diplomatic-proposal officer envoy-direction direction order|
|[diplomatic-matrix.mjs](../../diplomatic-matrix.mjs)|section|—|diplomatic-action unlocked diplomatic-faction|
|[domestic-direction-view.mjs](../../domestic-direction-view.mjs)|button×4 header×2 section @status|campaign-pick domestic-keep campaign-person-detail|domestic-slot task town direction officer domestic-officer art-portrait order domestic-direction-detail|
|[domestic-governance-view.mjs](../../domestic-governance-view.mjs)|button×6 @switch section×3 header×2 @status option select input|campaign-info-detail domestic-governor-approval faction-priority-first faction-appoint affairs-city campaign-person-detail|kind id page city direction city-focus town focus-city-name domestic-work officer|
|[domestic-incident-view.mjs](../../domestic-incident-view.mjs)|—|—|city-event domestic-incident city-incident|
|[domestic-proposal-view.mjs](../../domestic-proposal-view.mjs)|section×2 label select option×2 header×2 button×5|domestic-proposal-reject-page domestic-proposal-approve-page campaign-info-detail domestic-proposal-reject domestic-proposal-approve|city proposal-action proposal-ids domestic-proposal art-portrait kind id page proposal|
|[faction-directory.mjs](../../faction-directory.mjs)|nav×2 button×15 section×4 label×3 input×3 header|officer-directory-tab faction-object map-quick-manage city-idle-assign campaign-focus campaign-history campaign-info-detail map-city-filter map-quick-select map-directory-toggle map-quick-open faction-directory|tab directory-kind kind id art-portrait art-scene officer-page idle-count town battle filter|
|[finance-view.mjs](../../finance-view.mjs)|button section×7 details×2 summary×2|campaign-info-detail|kind id page finance-city label finance-faction|
|[game-audio.mjs](../../game-audio.mjs)|button×3 section label×2 input output select option×2|audio-toggle audio-preview audio-voice-preview|audio-volume audio-output|
|[historical-battle-library.mjs](../../historical-battle-library.mjs)|header details summary section×2 button×2|begin-lesson historical-template|land art-portrait art-scene lesson history|
|[index.html](../../index.html)|@status|—|—|
|[list-sort.mjs](../../list-sort.mjs)|button|—|field-sort sort-key sort-current|
|[map-camera-preview.mjs](../../map-camera-preview.mjs)|canvas|—|—|
|[map-effect-cache.mjs](../../map-effect-cache.mjs)|canvas|—|—|
|[map-object-menu.mjs](../../map-object-menu.mjs)|button×4 section @dialog header nav|—|map-object-kind map-object-id kind id town army task group|
|[map-overview-art.mjs](../../map-overview-art.mjs)|—|—|map-overview-glyph overview-shape overview-art-bounds overview-bounds|
|[map-sprite-cache.mjs](../../map-sprite-cache.mjs)|canvas|—|—|
|[map-target-picker.mjs](../../map-target-picker.mjs)|button×2 @status×2|map-target-open scout-open bandit-open campaign-focus map-target-locate|kind scout-task command-scout bandit-node command-bandit junction command-city city campaign-army command-army transport-officer command-transport map-target id|
|[map-terrain-tiles.mjs](../../map-terrain-tiles.mjs)|canvas|—|—|
|[metropolitan-map.mjs](../../metropolitan-map.mjs)|@button|—|metropolis-region metropolis-focus x y metropolis-projects|
|[metropolitan-regions.mjs](../../metropolitan-regions.mjs)|—|—|map-region region-kind region-metropolis|
|[military-flow.mjs](../../military-flow.mjs)|button label×3 input×4 @alert×2 details summary|—|kind military-target military-unit id battle|
|[national-geography.mjs](../../national-geography.mjs)|—|—|river|
|[national-lobby.mjs](../../national-lobby.mjs)|@button footer button×13 section×6 @alert×2 aside header main×2 nav×2 label×3 input×2 option×2 select×2|select-national-faction load settings select-national-scenario scenario-editor continue-national national-detail national-strategies launch-national strategy-distribute|faction selection-city city-size scenario scenario-preview art-portrait art-scene tab mode faction-strategy|
|[national-map-view.mjs](../../national-map-view.mjs)|@button×2 button×3 aside details×2 summary×2 select option×2|—|city city-size x y metropolis map-view gpu-markup focus-x focus-y map-detail national art-ready season|
|[office-view.mjs](../../office-view.mjs)|button×2 section|office-answer campaign-pick|id choice peer task town|
|[officer-activity-view.mjs](../../officer-activity-view.mjs)|—|—|activity-day activity-node|
|[officer-editor.mjs](../../officer-editor.mjs)|button×2 section×3 header×2 label×9 select×4 @status×2 nav @alert×2 input×5 option×4 main aside textarea footer|—|officer-edit-action officer-edit-field key id page|
|[officer-roster.mjs](../../officer-roster.mjs)|label×4 input select×3 option×3 @status button×7 nav section×3 details summary|custom-person-select catalog-page catalog-detail relationship-reset|id art-portrait page art-scene|
|[opening-guide.mjs](../../opening-guide.mjs)|@status×3 div aside button|campaign-lobby begin-lesson lesson-hints pause campaign-begin council-open faction-appoint|lesson opening staffed guide-action|
|[opening-scout-lesson.mjs](../../opening-scout-lesson.mjs)|button×3 aside|scout-open opening-scout-report dismiss-scout-lesson|town|
|[packaging/preview-loading.html](../../packaging/preview-loading.html)|section @status progress|—|—|
|[page-guide-targets.mjs](../../page-guide-targets.mjs)|@status @dialog|launch-national city-domestic campaign-info-detail map-city-commands domestic-direction-open domestic-dismiss domestic-governor-approval faction-appoint campaign-defense-prepare battle-panel|map-editor-action se-action scenario group task page tab info-section expedition-role scenario-role role battle-appointment-role postbattle-appointment-role choice panel area-action lesson custom-option|
|[page-guide-view.mjs](../../page-guide-view.mjs)|aside header×2 button×15 details summary section×4 footer×2 nav @dialog @button|lesson-hints map-city-commands|guide-topic guide-step art-portrait art-scene guide-action guide-index guide-id opening staffed group|
|[payroll-view.mjs](../../payroll-view.mjs)|button×6 select option×2 details summary section header @status label input|campaign-info-detail office-review payroll-repay|kind id page payroll-grade payroll-officer field short officer-page city payroll-city|
|[peach-tutorial.mjs](../../peach-tutorial.mjs)|button×5 section main header nav footer @status|peach-chapter peach-retry peach-finish peach-campaign|art-portrait art-scene key index peach-step area-action|
|[prefecture-village.mjs](../../prefecture-village.mjs)|—|—|town-space|
|[random-officers-view.mjs](../../random-officers-view.mjs)|button×2 label×2 select option section×3 header×2 main input @alert @status|—|officer-edit-action id roll-field art-portrait candidate|
|[regional-watchtower-view.mjs](../../regional-watchtower-view.mjs)|@button|campaign-info-detail|region-watchtower tower-site kind id|
|[report-presentation.mjs](../../report-presentation.mjs)|button|—|kind|
|[report-scene.mjs](../../report-scene.mjs)|label input|—|art-portrait art-scene report-place report-building|
|[reward-presentation.mjs](../../reward-presentation.mjs)|button×2 section aside details×3 summary×3|diplomacy-review|kind id proposal battle activity-node node town report-node art-portrait art-scene direction report-tone harvest-turn|
|[road-network-view.mjs](../../road-network-view.mjs)|@button|—|metropolis junction x y|
|[runtime-platform.mjs](../../runtime-platform.mjs)|a|—|—|
|[save-archives.mjs](../../save-archives.mjs)|button×6 label input|archive-backup archive-export archive-load archive-overwrite archive-delete archive-create|key archive-key|
|[scenario-editor-panels.mjs](../../scenario-editor-panels.mjs)|option×2 button label×8 input×5 select×4 textarea @button details×3 summary×3 section|—|se-action se-field id key delta index|
|[scenario-editor.mjs](../../scenario-editor.mjs)|button×2 @status×2 summary×4 @alert×4 template×2 main header×2 aside details×3 input×2 section nav label|—|se-action se-field id tab|
|[scenario-setup.mjs](../../scenario-setup.mjs)|button section×2 nav @alert|—|page|
|[scene-loading.mjs](../../scene-loading.mjs)|dialog header @status progress|—|—|
|[scouting-view.mjs](../../scouting-view.mjs)|button×9 section×2 @status×4 details summary aside footer|scout-undo route-reset scout-reselect scout-via scout-choose scout-report scout-recall faction-domestic scout-dispatch|id field art-portrait art-scene task key officer city target|
|[stratagem-area-view.mjs](../../stratagem-area-view.mjs)|button×3 @status|—|area-action zone|
|[strategic-army-markers.mjs](../../strategic-army-markers.mjs)|@button×2|scout-open campaign-focus|card-height card-width scout-task town transport-officer diplomatic-officer campaign-army x y map-day map-session army-state march-edge march-path army-portrait battle|
|[strategic-command.mjs](../../strategic-command.mjs)|button×4 section×2 @status×2 aside×4 @alert×5 label×3 select×2 option×3 input details summary|transfer-relay-clear campaign-command-next|direction transfer-cargo|
|[strategic-dom.mjs](../../strategic-dom.mjs)|template×3|—|—|
|[strategic-hud.mjs](../../strategic-hud.mjs)|button×3 nav×3 aside header|reward-return-report|kind ordered town ready opening staffed art-portrait running|
|[strategic-map-art.mjs](../../strategic-map-art.mjs)|—|—|season|
|[strategic-movement.mjs](../../strategic-movement.mjs)|@button|—|road-from road-to|
|[strategic-order-view.mjs](../../strategic-order-view.mjs)|@alert section×3 button×3 details summary|campaign-order-stop campaign-order-now campaign-cancel-order|order officer work|
|[strategic-roster.mjs](../../strategic-roster.mjs)|input×3 button×3 section label×4 select×2 option×4|ability-reference campaign-person-detail|outlook officer kind id personnel-filter|
|[strategic-map-figures.mjs](../../strategic-map-figures.mjs)|SVG、动画图集|—|—|
|[strategic-view.mjs](../../strategic-view.mjs)|button×12 option×4 label×4 select×3 section×11 main×2 aside×3 @alert nav×2 details×10 summary×10 @button header×2 input canvas|domestic-alert-city map-panel-toggle campaign-tab domestic-proposals journal-reports journal-tab map-city-inspect campaign-person-detail|town battle tab journal-tab city direction domestic-officer officer city-disclosure task priority-direction army army-member replay-unit observed-battle|
|[strategic-vision.mjs](../../strategic-vision.mjs)|—|—|vision-region|
|[talent-view.mjs](../../talent-view.mjs)|details×2 summary×2|—|—|
|[teamwork-feedback.mjs](../../teamwork-feedback.mjs)|—|—|art-portrait|
|[technology-view.mjs](../../technology-view.mjs)|section×3 details×2 summary×2 @status progress|—|technology technology-state city-technology technology-tier|
|[town-setting.mjs](../../town-setting.mjs)|—|—|town-space|
|[town-workers.mjs](../../town-workers.mjs)|—|—|town-worker|
|[trait-display.mjs](../../trait-display.mjs)|button|ability-reference|kind id|
|[treasure-art.mjs](../../treasure-art.mjs)|—|—|art-treasure|
|[treasure-editor.mjs](../../treasure-editor.mjs)|button×2 main header @status input×5 @alert aside label×8 select×4 option×5 section×2|—|treasure-editor-action id treasure-editor-field|
|[treasure-view.mjs](../../treasure-view.mjs)|button×7 section×2 @status×2 label×3 select×3 option×4|text-details treasure-open treasure-select treasure-store treasure-confirm treasure-cancel|details treasure-slot officer id|
|[turn-plan-view.mjs](../../turn-plan-view.mjs)|button×4 nav×2 section×2 input|turn-plan campaign-person-detail turn-plan-tab|art-portrait tab ready direction plan-officer officer town task plan-person battle key|
|[ui-controls.mjs](../../ui-controls.mjs)|div|speed officer-directory-tab combat-page|—|
|[ui-detail-table.mjs](../../ui-detail-table.mjs)|button×5 dialog header footer label input output section nav details summary|text-details text-details-tab|details list-detail index terms|
|[unit-appearance.mjs](../../unit-appearance.mjs)|—|—|model-type|
|[war-recovery-view.mjs](../../war-recovery-view.mjs)|button×2 details summary section header|affairs-city domestic-direction-open|town direction|
