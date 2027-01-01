import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';

// One mapping per maintained workflow. Screens may be shared when actions use
// the same page; the manual keeps only the player's steps, not design prose.
const mapping=`
打开城市命令|guide post-stocks city-menu city-detail|点己方城市、建筑或工地 → 从信息卡片进入“详情” → 在“基本”页对照库存、未来一旬净收支和设施等级 → 点“收支预算”“查看驻军”或“在办”的项数查看明细|主城和府分列计数。府由所属主城管理，只列驻军和存粮，不设本府太守和内政岗位。净收支为预计收入减支出。缺口另列，预留见预算。市场、农田、兵营显示已建等级和理论上限，扩建还要看工地和道路。卡片和详情使用同一兵员统计，点空白或 Esc 收起卡片。
查找空闲人员|turn-overview turn-idle turn-direction turn-cities city-directory city-idle-officers||从武将的“委任”进入，六个方向旁列出本人的对应能力、适用特性和岗位人数。例如陈群有“识才”，可对照技术与人才两行。0 / 3 人表示三个岗位都空着。点头像可查看本人，在选人页返回可为同一人重选方向。
查找军团或战线|raid-route map-companies army-card army-detail army-units army-menu army-shortage battle-history planning-resume|点地图上的己方军团，或从顶部“军团”列表选一支军团 → 在信息卡核对兵员、携粮和粮道 → 按需点“驻守”“变更目的地”“详情”或“管理”。查战史时点“议事厅 → 战略 → 战役记录”，再选战场|旬初要接着指挥上旬的战斗，点顶部“战场”，选“亲自指挥”的战场，再点“开始本旬并续战”。全局会一起推进。途中接战保留原令。获胜后若还有路程，各军休整两天后继续前往各自的终点。要停下或转向，可在旬初确认驻守或变更目的地。军团列表和浮窗显示军令终点、下一处途经地和预计剩余天数。粮道标明供粮来源。在陆路上找举旗步卒和白马骑将，水路上找战船。多支队伍挤在一起时，短线指向实际位置。军团直接列出现役兵、伤兵、部队数、士气、每日耗粮和携粮／容量。点“管理”看缺粮影响。吃不饱一天也会降低攻击和武技、谋略、营务威力。每天供足口粮可恢复一天。己方军团点选后高亮当前接通的粮道，换选随之切换，断开不画旧路线；完整详情与管理页共用统计。
查阅人物与部队|personnel payroll-directory personnel-abilities personnel-aptitudes personnel-bonds s11-pursuits personnel-tactics personnel-stratagems officer officer-upgrade officer-loyalty officer-loyalty-mobile officer-loyalty-landscape officer-unit officer-duty officer-work officer-relations officer-relations-mobile officer-ruler revolt-ambition officer-current-sight captive-current-loyalty battle-unit battle-officer-aptitudes||在武将资料中点“技能 → 特性”，再点特性名查看效果。张飞的“威震”将“震喝”进阶为“怒喝”。未携带原招时，特性仍列出并提示未生效。“势力”表示效忠对象。点“所属”里的部队名查兵力，点内政事务查进度和费用。武将外访时可分别查行程和留守部队。出征前在人才名册点“兵种适性”，再点“舰船”列名排序。挑选舰船适性为卓绝或精通的将领抢占水道，配船后再选水路。
查询敌情|intelligence-menu intelligence-directory officer-current-sight officer-lost-sight scout-report ability-overview ability-overview-bonds traits-guide traits-upgrades|情报 → 选择“本势力”或“天下” → 选择对象类别 → 查找或排序 → 点名称查看详情|查能力时选“情报 → 典籍”，战法分枪兵、戟兵、骑兵、弓兵、攻城与水战五页。特性按侦察与用人、治城、统军与转运、战法进阶分组。羁绊分支援、兵科、谋略、武技、统御和风水六类。在场同项合计满2点即激活，单将也可，升级不加点。每件羁绊宝物加一种羁绊1至3点。宝物可新增羁绊，佩戴者算一人。同一人的同项宝物取最高点数，不同人的点数相加。满档缺关键人物时会显示姓名。点短句展开规则和代表人物。未知不表示零或中立；旧据点情报标观察日期。当前视野可查城内武将详情与忠诚，失去视野立即隐藏，不加入人物侦察报告；我方关押或押送的俘虏可实时查看资料。敌方势力数量只含已知据点和可见人员、军团，不能当作实时总量；返回恢复来源列表。
查看城内与建筑|city-interior building-detail node-panel construction-site construction-progress|放大或双击城市、府、港口或关卡 → 点建筑、工地或人员头像查看详情 → 查看跨城工程时，从承办城或工地所在城的“管理”展开“设施” → 若提示待负责人接续，到承办城“委任”中安排对应方向的负责人|市场、农田、兵营损坏后，耐久每恢复1000相当于恢复一级产能，最多恢复到当前已建等级。建筑卡的“工程”显示本次施工进度，“耐久”计入当地已有的同类设施。工地失守或道路受阻时，恢复施工条件即可续工。原负责人已离任时，由承办城空闲的对应方向负责人接手，已付费用保留。地点卡也可点所属主城名称进入详情。
地图选点|expedition-route transport-relay
委任内政负责人|affairs-focus domestic recovery-city recovery-mobile recovery-farms direction appointment appointment-range appointment-selected appointment-column appointment-probability appointment-cooperation appointment-landscape opportunity-fair traits-architect local-research local-research-mobile technology-details technology-details-mobile|筹划阶段 → 在地图点己方城市的“委任”，或从内政列表点城市行的“委任” → 在空缺方向点“＋ 委任” → 比较事项、太守加成、工期和费用 → 点“先办概率”比较各项事务和适用特性 → 点“预计先办”查看机会和效果 → 勾选或从任用列拖过多行，也可选首人后按住 Shift 点末人 → 点另一人的协作概率查看配合效果和增进交情的机会 → 确认；城市详情“管理” → 展开“城市科技” → 节点“详情”查看效果和缺少的条件 → 点“全部条件”查看研制要求|城池受损时，在“内政”点受损城市，或在“委任”点一项战后重建，查看损失、费用和工期。商业恢复市集，农业复耕荒田，人才安置流民，军务巡防安民。四项可和一项施工同时办理。市场、农田、兵营的耐久越低，产出越少。破城时可能有一处生产设施受损。城门在这场战斗中损失越多，破坏越重。摧毁后若降了一级，修好残址还需扩建才能恢复原规模。开市获利或通商持有者成功招徕商旅，可获商人引荐。督耕成功有粮入库或筹粮购足一批，可帮军务和武备。本人或本城太守有营造，图志可加快施工，工匠也能协助研究。“任职”列分行列出兼任职务。指向或点按已选武将头像可核对所在和任职。点表头的问号可查看该列怎么比较。带箭头的列点名称可排序，点特性名可查完整效果。先办概率表示负责人先选哪件事，办成把握表示选中后能否办成。有急务先办急务，其他时候按需求、特性、本人和在岗太守的性格加权抽取。军务还可以扩建兵营、修缮和布防。工地、经费和目标变化会影响概率。查看详情后返回，已勾选的人选不变。点事项名可看太守加的是进度、成果还是把握。把握加成按百分点显示，已扣除超过上限的部分。实际效果取决于在岗天数和可用产能。两人实际配对时才判定协作。协作确有实效后，每对每旬最多判定一次交情增长。志向相合的搭档更容易亲近，性情急躁或看重情义的人对相助和冒犯反应更大。两人交情尚可、相性距离不超过5且双方主属性都达到60，或交情亲密、相性距离不超过25且双方主属性都达到70，协作成功时数量类事务可达三倍。交情亲密、距离不超过10且两人主属性都达到80，数量类事务可达五倍。建设和研究首次因协作多出进度，可按多做的比例省钱，三倍、五倍搭档分别最多省10%、45%。本人有营造，建成时还可省20%，各项共计最多省一半。整补已达到获准人数时不会多补兵。技术方向使用智力。点拟研的科技名可看本城缘由与期限。商税法让商路也能用于出使，农垦法让军粮可用于救治，军籍法让荐书可用于征兵，省工法让工匠可用于军务修缮，烽堠法让运作中的塔能借图志加快守城准备。技术归本城，每份机会仍只用一次。进阶科技需要同城两名技术负责人、多种设施及治安；详情列出缺少条件。金粮兵基础科技增产20%，对应进阶累计50%；军需法减费25%，省工法建设减费20%。研究目标由负责人自动选择，同城同时一项；已付研究中断后保留进度，接续不重复收费。
改任内政方向|direct-appointment appointment-confirm appointment-conflict direction turn-switch
解除内政|direction-assigned timing
任命或更换太守|governor-entry governor governor-supervision governor-duties governor-assigned traits-architect office-governor|筹划阶段 → 点击己方城市 → 人事 → 太守 → 比较施政倾向和常规增收 → 点“最高加成”查看各项预估 → 返回选择人选 → 确认|确认换人前可查看原太守的忠诚损失。志向高、情义薄、与主君交情浅的人久任60天又独掌重兵，更容易自立。也可在薪册点“请任太守”查看将替换谁。请命者须在同一主城连续任太守30天，离任或换城重新计算。有营造的太守可让本城下属用图志加快施工、请工匠协助研究。日常督办按能力、施政倾向、专长及交情生效。已有事务时可以逐项查看经办人与全程督办预估，暂无事务时以交情泛泛举例。本人经办的事不受自己督办。换任后保留前任已办的贡献，审批须另行委托。
解除太守|governor-assigned governor-removed office-recall|点击己方城市 → 详情 → 管理 → 展开太守 → 解除|主动解除或换人会降低原太守的忠诚，志向越高损失越大，君主本人除外。卸任后若忠诚偏低，可能被敌方故交说动。兼任都督者须先从薪册点“请督两城”收权。解除太守任命同时收回该城太守审批委托，保留其他内政职务。
调整全势力内政优先级|affairs-focus affairs|议事厅 → 内政 → 统一委任 → 点“补缺优先”中的方向将它置顶，或把优先级表中的方向拖到所需顺位，也可用上移、下移微调|点方向不会立即派人。每次调整即保存本势力顺序，关闭不回滚。首位不能上移，末位不能下移。
补齐全势力委任|affairs-focus turn-reassign opening-staff affairs affairs-pin|议事厅 → 内政 → 统一委任 → 沿用顺序、点方向置顶或拖动调序 → 统一委任 → 核对各方向有负责人的城市数 → 点城市行的“委任”可单独选人|本城重心在旬初生效，手动指定的人选优先。若有未批准的议事厅拟案，先核对分工变化和不会派出的侦察。取消可保留拟案，确认后只执行统一委任。产业规模、伤兵、城防破损与战后重建会影响各方向需要的人数。统一委任只补有事可办的岗位。若会调整原有自动委任，核对头像旁的据点和新旧职务，再决定是否确认。旬初开办时，若工地已占、原方向无事可办，自动人选可改任本城其他有需求的空缺。无事可办也无人需要协助时，系统会释放空挂的自动岗位。想留用自动选中的人，在本城相应岗位点“转手动”。
同意一项内政提案|proposals proposals-approved|旬初筹划 → 点“进行” → 遇到资源冲突时查看暂停列出的提案 → 核对经办人、地点、费用、耗时和缺口 → 按需调整该城预算 → 点“同意”|办完独立审批的最后一项会回到原地图或战场，原先播放则继续，原先暂停则停留。军务提案会列出拟征集或整补的人数。整补开办时预留兵源，可在城市军务负责人的“查看事务”中核对拟补部队，完工按实际补员扣除预备兵。
暂缓提案|proposals
同意本页提案|proposals proposals-approved|打开内政提案 → 按需筛选提案类型 → 核对各城开支和“同意可办”旁的数量 → 点“同意可办”|只同意当前筛选下能办理的提案。预算不足的项目需另行处理。
委托太守审批|governor-delegation governor-delegated|先从城市人事任命太守 → 议事厅内的统一委任 → 城市重心与审批 → 找到本城 → 开启太守审批|任命与审批委托分开。再次关闭可收回委托；更换、解除、离城或易主后须重新委托。太守按本城实际资源代批或缓办，汇报收支及异常；未委托时保留人员事务、费用和耗时。
修改城市保留预算|budget budget-draft budget-saved budget-recovery payroll-spending payroll-arrears|城市详情 → 收支预算 → 比较未来一旬的收入、支出、预留和结余 → 修改保留金、保留粮 → 保存预算|本旬预算够用时，守军仍可能在恢复。每日供足口粮可缓解一天缺粮。结算时缺粮仍满三天会减员，满五天会解散。在“未来一旬支出”分项查看建设与科研、日常内政、军务与武备、人才事务、驻军维持费、出征补兵、月俸、补发欠薪、外交与履约、调运金。驻军和在外军团的口粮另看粮食预算。月俸按官阶计算，上旬预留三分之一，中旬累计预留三分之二，月底发放。欠薪记在武将个人名下，同一势力内调任后由新发薪城承接。每旬优先补发旧欠。筹划时若城金足够，可在“本城薪册”点“补清欠薪”。连续欠薪越久，忠诚下降越多。部分欠薪按比例扣减，补齐后仅恢复欠薪所损忠诚的一半，向下取整。粮食收入按预计入仓量显示。调高保留粮可动用预留仓位，仍须实际收获。三级、四级、五级粮仓分别可存5.5万、8.5万、12.5万粮，此后每级再加1万。重置恢复已保存值，关闭不提交。
安排人才工作|revolt-warning revolt-payroll officer-loyalty officer-loyalty-mobile officer-relations loyalty-warning loyalty-talent loyalty-appointment loyalty-assigned talent-sponsor talent-sponsor-mobile talent-local-fit talent-rapport traits-contacts traits-recruit traits-recruit-landscape talent-signed talent-history loyalty-roster payroll-directory payroll-demotion career-petitions career-petitions-mobile career-promotion office-roster office-district office-district-mobile|在城市“委任”中选“人才”，或从异动奏报、忠诚偏低提醒点“人才事务” → 查看周边在野人才并任命负责人 → 签约后可在“日志”中查看奏报 → 在“人才名册”的“任职”页展开“人才接洽” → 在“薪册”点武将姓名，在“基本”页查看忠诚档位和所属 → 切到“交情”，按姓名、势力、关系或交情档位查找其他武将 → 返回名册，搜索“诉求”看进度 → 点姓名下的请命 → 选择答复并核对后果 → 确认或返回|薪册标注的自立传闻可能有误。武将仍驻本方主城时，可从奏报点“人才事务”安排安抚，优先处理传闻涉及的武将。驻府时先调回主城，再从主城委任。也可在筹划时调走本人或分散兵权。忠诚为死忠时，武将不会起兵或追随。亡国投奔者到城后仍须登用。驻城军团里的武将可以在本城访贤和登用。要去外地登用、说服或离间，请委任能离城的人。每旬最多收到一件新诉求。点姓名下的“请领军”“请任太守”或“请督两城”可查看条件、履职天数与婉拒代价。都督任期90天。许昌兼督陈留的示例里，许昌的集市督办从10降到7，陈留从0升到8。邻城与本地太守择优，不叠加。两城各管钱粮和审批，受围暂停。婉拒、提前收权和久候都会降低忠诚，确认前可核对影响。求任要连续任事30天。求历练要比提出时的最高功绩多30点。求晋阶要调到相应官阶并足额发薪。清欠后兑现诉求可提高忠诚，幅度取决于性格，180天内此人不会再提。晋阶、历练久候60天后每月都有可能降低忠诚，闲置或欠薪期间不重复扣。负责人自动选事、挑人并议定官阶。点“周边在野”可看举荐、意愿、进度和拟授待遇。“本城补缺”列出人选能接手的差事和现有替手的最高能力。例如庐江农商最高65，蒋琬有93。太守成功督办后90天内可保举一位已知下落的故旧，意愿加12，签约后用掉这次机会。三国编年剧本中，部分人才会到心仪势力的主城求仕。本城接待“有意来投”者每次30金，普通登用每次180金。整旬留城无事可办时，负责人自动访贤。识才可多荐一人，延揽可加快在野登用。劝说改仕时，负责人会从当前可见邻城中寻找忠诚偏低、没有带兵或外派的合适人选，考虑君主交情、故交引荐和用人缺口。君主、太守和新入仕未满90天者不接受劝说。每次赴访240金，最多三次拜访，须有两轮成功。一次失利间隔30天，谈崩后同势力90天内不能再访。部分达成不计，出色或延揽也不能一次签约。离间另付240金，办成后降低忠诚，之后仍须劝说。登用和劝说都要在旬末复核。发薪城有欠薪或扣除已有开支后负担不起新人一个月的月俸，不能签约。筹划时在“薪册”点“调阶”或在城市“收支预算”的“本城薪册”操作。一至五阶月俸依次为15、30、45、90、180金。升阶不直接加忠诚，降阶会降低忠诚，签约后90天内首次低于承诺官阶会因失信额外下降。低忠诚可安排安抚，基础费用120金，办理10天，办成后忠诚回升。安抚和离间的把握与幅度都看目标性格和主君交情。进取者尤其看重实职，久候或闲置更易失望。看重情义的人更在意和主君的交情。性情越急，越容易被安抚或挑拨，反应也越大。
派遣侦察|map opening-officer opening-destinations opening-preview scout-source scout-cities scout-officers traits-scout traits-road scout-endpoint-map local-scout scout-via scout-legs scout-running map-companies scout-completed scout-landscape player-handoff opportunity-market|议事厅 → 侦察 → 派遣斥候 → 选城 → 选本城武将或打开执行人表 → 选去处或在地图选点 → 核对预计收获、用时和费用 → 派遣 → 安排内政或返回舆图|例如从许昌出发，鄢陵本旬可达。想探明汝南守军则需走得更远。点路段数查看路线，点收获项数查用途。派出城有商税法时，商路可供开市或出使。派出城有运作中的瞭望塔时，图志也可加快守城准备。驻点留探在抵达的节点保留最长视野，可带回图志、入城访贤。沿路设哨在路段保留最长视野，可探明商路。踏勘沿途留探70天，兼得商路和图志，不访贤。识才入城可访两人。抵达终点时，原有的当地侦察视野若剩余时间超过十天，只更新情报。可选正在办理内政的武将、太守或原侦察负责人。派遣前核对将解除的职务、在办事务和剩余天数，点“明细”查看目标及费用。点“立即执行”会解除所列职务并中止当前事务，点“返回”保留原工作。派遣后在大地图上找携弓单骑，走水路时找挂旗的轻舟。斥候先待出发，实际执行才开始扫描，取消或读档不会提前探出贼寨；斥候每旬走27.5点，沿路观察野外军团，到达节点才探明当地据点和贼寨。费用为每4天10金，不足4天按4天计，确认时从派出城一次付清；余额不足不派遣，途中停止不退费。抵达后斥候消失并释放负责人，已留下的视野与据点情报保留。沿途留下固定地点的临时视野，类似侦察守卫；斥候离开或停止后，覆盖区域到期前仍实时可见，有其它覆盖则继续可见。
调整侦察路线|scout-via scout-legs
查看报告|scout-contacts scout-report opening-intel|议事厅 → 侦察 → 派遣斥候 → 展开在途任务的“情报” → 核对对象和观察日期 → 点“查看” → 返回|首旬侦察完成后，也可从旬收获查看探报。出征页若引用他方转报，只显示观察时的驻兵数、来源和时间。转报不提供实时视野和武将忠诚。
停止侦察|scout-running
新增城内部队|troop-list troop-officer troop-officer-landscape troop-edit troop-configured troop-review|城市 → 军事 → 编制 → 新增并选择主将 → 设置兵种、兵力和装备 → 确认该队 → 核对本次变更与全城编制 → 确认编制
调整城内部队|troop-list troop-edit troop-review|编制列表 → 修改目标队 → 调整兵种、兵力、装备 → 确认该队 → 核对本次变更与全城编制 → 确认编制|现役表示当前兵力。若本城无法补充现有兵种或装备，可以保留或调减现役，也可以改为本城支持的配置后补兵。返回保留草稿，取消不扣费。
解散城内部队|troop-list troop-disband troop-disband-review|编制列表 → 解散目标队 → 核对返还预备兵、转入城内的伤兵与剩余驻军 → 确认编制|现役可立即用于同一份编制；随队伤兵进入城市伤兵池，恢复后才能整补。
从现有部队出征|raid-bonds expedition-range expedition-select naval-expedition expedition-roles expedition-route expedition-review expedition-details expedition-shortage expedition-long-route expedition-landscape expedition-intelligence expedition-intelligence-mobile office-leader||有部队携船时，选队表会显示“舰船”和“舰船适性”。长坂余波开局，周瑜和吕蒙已配走舸，可直接选队。甘宁同为卓绝档，走水路前需先配船。夺取主城后的90天内，领军者留在当地并掌握足够兵力，可能自立。从薪册点“请领军”再点“筹划出征”，选入请命者并任命为军团长。本人须带兵，全军至少3000人，在外行军、驻防或交战累计10天才算兑现。核对拟携粮、每日耗粮、无补给续航、预计行程、可用守军和剩余预备兵。展开“部队与属性”可切换查看战法、特性和连携。远征时查看去程与原路往返的粮需。图中张辽从陈留到汝南去程需 1,060 粮，原路往返需 2,120 粮，均预计可供。攻城前看“战前军情”。图中去合肥要23天，刘表的停战还剩21天，最后2天侧翼可能受袭。寿春方向的兵数取自已知军情，估算路程不代表已派援军。再看看谁能接手出征将领的差事。换将、增兵或改道后请重看预计结果。守军只计留城且主将在场的现役兵。确认立即出发会中止可解除的旧工作，外出人员须先返城。
出征前临时编制|expedition-select troop-list troop-edit expedition-guards||例如把曹操的 2,000 人减到 1,000，给夏侯惇补到 2,500。只勾选夏侯惇，曹操仍带 1,000 人留守。要放弃本次编制调整，取消整道军令。
移除已选部队|expedition-select expedition-remove|在已选条点目标队的“×”，也可取消勾选，或从已勾选的框拖过多队批量移除|只取消本次选择，不解散部队。
讨伐贼寨|bandit bandit-expedition bandit-roles bandit-target bandit-review raid-bonds raid-review raid-route|点已发现的贼寨 → 核对情报日期、守军和寨库 → 选择派出城 → 选队与任命 → 核对路线和终点 → 确认讨伐|从己方本府出击可就地接战。异地讨伐锁定原寨，胜后携获返城，不夺取当地据点。原寨已消失时返城或待命。普通出征不会顺带讨伐。练级可先挑单将寨，参战武将按战场贡献获得功绩。多将寨宜先看兵种和总兵力，再决定是否增派人手。日久可能聚成带后备的军团，战乱附近更容易招兵或出现新寨。首次交战后该寨停止扩编。旧报只记录当时的情况，可再派斥候查探。胜后由幸存部队把剩余钱粮带回城。贼寨与府同地时，可沿贼寨标记的引线核对位置。右侧列出出发城和目标贼寨。
增援与护路|expedition-select expedition-route march-route|选来源城或军团 → 出征或调动 → 选战场或道路节点 → 确认军令|部队抵达后才参加增援或驻守。
下达调动或改令|army-card march-route march-review||新的驻守或调动命令会取消原讨伐目标。若目标是其他势力的城，核对页还会列出战前军情，对照停战余期和行程后再下令。
返城或驻守节点|march-route march-review
重置行军路线|march-route
切换行军方式|army-menu march-mode
调整军团编制|army-adjust army-roles army-review
拆分军团|army-split army-split-roles army-split-review
合并军团|army-merge army-merge-review|驻守军团 → 管理 → 调整编制 → 在“整军”页点“合并军团” → 选择同地军团 → 核对两军兵力、携粮与合并队数 → 确认|一个军团最多十支有现役兵的部队。零兵武将继续随军待整编，有空位时可在友城整补成队。
征募整补|army-recruit army-recruit-review army-recruit-units|驻守友城的军团 → 管理 → 征募整补 → 勾选部队并核对各队本次补入人数 → 核阅花费 → 逐队补员 → 返回 → 确认|伤兵入城治好后转为预备兵，编回现役仍需付费。同一批所选部队共用本城可用预备兵和金。编制缺额已扣除伤兵，本次获配人数可为零。
纯人员调任|light-transfer-person light-transfer-target transfer-empty-review|来源城市 → 人事、调任 → 选择空身人员 → 地图选友城 → 物资留零 → 核阅下令|须未携带现役、伤兵与物资；武将已编制的部队会随行，此时属于运输队。
携兵或携物资运输|transfer-person transport transport-review transport-running transport-detail transport-detail-landscape transport-landscape|来源城市 → 人事、调任 → 选人并核对随行部队 → 地图选友城 → 填金、粮、预备兵 → 核对预计抵达 → 下令 → 地图点运输队查看进度。也可在筹划时点“粮不足”，收粮据点已固定，选其他己方据点、押运武将和数量，确认运粮|运兵、运物资与混载同速，统一为常行步兵军团基准的1.5倍；沿实际道路逐段移动，每天至多完成一段。途中遇敌损失随行部队和物资。到城后先卸能入库的货物；粮仓满时，点运输队可查看等候地点与车上余粮。腾出仓位后继续卸粮。
接力运输|transport-options transport-relay transport-review||具备转漕特性时可设置一个己方接力城；抵达后检查再继续，同样使用统一运输速度。
分批运粮|transport-cycles|调任选一名往返运粮人员 → 选择目标和粮数 → 运输选项 → 选择批次 → 确认军令|须具备漕运特性且无现役、伤兵；运粮与空车返程同速。每批从来源城库存装粮，库存不足、城池失守或道路不安全时停止继续装运。
立即执行|timing waiting-people|冲突页 → 立即执行，或在日志 → 命令中点该条命令的“立即执行”|该命令等待的武将会一起停办当前事务。只想让其中一人停办时，点他头像右上方的“×”。他仍参与原命令，其他人继续办事。外出武将先返城，全员就绪后执行。
完成后执行|timing waiting
返回修改|timing
取消等待命令|waiting waiting-people|日志 → 命令 → 指向或点按头像核对姓名、事务、状态和剩余天数 → 取消命令|取消命令会保留仍在办理的事务。头像右上方的“×”会中止该武将的事务，请留意区别。
设置外交目标|diplomacy diplomacy-alliance balance-coalition balance-truce submission-goal||选“势力劝降”，对照“劝降”列的“可议”标记，在地图指定接壤的弱邻，再委任交涉使臣。守方君主志向越高越难归附，尤其是胸怀雄心的人。一般须主城至少3倍、现役至少1.5倍、计入四成预备兵后至少2.5倍，并有进逼、夺城或新君初立的时机。性急、志向较高或看重情义的君主只在新失城池、最后一座主城受压时考虑，三项提高到5倍、2倍、4倍。即使符合也可能拒绝。出使满120天才可再向同一家提议，受降后须安置240天。选“合纵助饷”可查看共同强敌、合适的伙伴及谁出钱。至少三家并立，一家占四成以上主城且领先第二家至少两座时，均与其接壤、交战的两家可以商议。城多的一方出400金给城少的一方，到账后互不侵犯并限制向强敌出兵支援90天。双方签约起180天内不能再签。未谈成的两家需距提议满90天再谈。只剩两强且各有至少两座主城时，可选“减少战线”出300金换30天休整，对方可能拒绝。不能续约，签约后120天内不能再买。面对共同强敌，交情为零也可谈60天“相约限援”。交情达到60可谈180天“联合抗敌”。两种约定都让双方互不侵犯，并限制对共同敌人的军事支援。本方城多且有余力时，委任有“折冲”的交涉使臣，可在盟约中提出派本方军队协防对方边城。使臣到达后，对方还可能派当地守军与你合守港口。批准前先核对各军出发城、将领和驻地。想让对方派兵，交情达到70后另谈“争取援军”。“互通情报”要求交情达到50，双方各交近60天亲察的驻兵军报，只有两方都能获得新情报才交换。
设置外交底线|diplomacy-budget
委任使臣|diplomacy-cities diplomacy-officers opportunity-envoys local-envoys traits-envoy diplomacy-appoint|议事厅 → 外交 → 外交详情 → 委任使臣 → 对应方向 → 城市表 → 点作风查看出使预估 → 比较引荐减免、洽谈时间、费用和回礼 → 委任|引荐减免已计入费用和洽谈天数。卷轴代表名士荐书，齿轮代表工匠来投。指向图标查看用途，点开可核对所有回礼。派出城有商税法时，商路可直接供使臣使用，与开市共用一次。已有商人引荐就先用引荐。借商路开市获利后，原侦察人出使可把接洽费或首轮洽谈工作量减至四分之一，换第三人可减至十分之一。委任不同的人可省接洽费或缩短首轮洽谈。折冲使臣办交好或交涉，洽谈进度翻倍，实际履约后派出城可兼得荐书和工匠。选“联合抗敌”时也能提议主动协防。暂无合适方案时按同一示例比较。出使与谈判由使臣自行办理，最终条款须双方批准。有内政冲突时选择立即或完成后执行。
解除使臣或取消待任|diplomat-assigned|议事厅 → 外交 → 外交详情 → 展开委任使臣并召回使臣，或在返城后安排中取消安排
批准外交方案|diplomacy-visitors diplomacy-proposal diplomacy-terms diplomacy-approved submission-offer submission-warning|旬初从议事厅点“外交 → 外交详情” → 待你答复，或从战略奏报点核阅方案 → 逐条核对双方给予的内容和期限，指向条款查看地点与生效条件 → 按需展开条款与进度 → 批准|对方派使来访时，无需委任我方使臣即可答复。君主办事、随军或在途时也能批准已有方案。签署时仍查原收支城的归属和库存。对方可能为购粮、补兵或求援先来赠礼。收礼只改善交情，后续提议仍须另行答复。“势力劝降”须核对君主性格、主城和兵力门槛，再逐城核对全境和安置费。双方批准后还须通过实际军力复核。受降方从君主城支付安置费，接收城池与军团，部分武将可能辞官。被劝降时可否决。展开“同意归附”再确认，签署后我方失去全境，本局失败，盟友仍然独立。“收支地点”只说明双方收付款来源。普通换城须双方各有至少两座主城，按城池价值、地理得失与补偿议价，交情只影响报价倍率，战时也可办理；减少战线可提出单方割地停战，交城后才生效停战。换城和割地停战均不能交出都城及最后原有主城。
交涉或否决方案|diplomacy-visitors diplomacy-proposal diplomacy-waiting|旬初从议事厅点“外交 → 外交详情” → 待你答复 → 交涉或否决|旬内暂停后可点“提议”查看条款和答复日期。等对方答复时，展开“条款与进度”仍可交涉或否决。交涉会撤回原批准，否决会结束本次接洽。
查看履约|diplomacy-approved diplomacy-terms||“群雄讨董”开局，袁绍与刘备、公孙瓒已有互不侵犯约定，孙坚与刘表暂时停战。“黄巾蜂起”中，奉诏分镇的诸侯也可在此查看与汉军及其他分镇的互不侵犯期限。211 年和 225 年以后的编年剧本已有孙刘同盟，可在此查看剩余期限。互换军报时，双方须各有一至三份能更新对方记录的亲察军报，否则两边都不会交付。限援、同盟等约定要守满期限才能改善交情。
释放本方所俘人员|prisoner release-confirm release-result
赎回己方被俘人员|captive ransom-confirm ransom-result|被俘人物详情 → 点“所属”里的被俘地点 → 赎回 → 核对姓名和赎金 → 确认|取消不扣费，获释后仍须沿路返城。
通过外交交换俘虏|prisoner-exchange|议事厅 → 外交 → 外交详情 → 在待答复的方案中核对双方交换的俘虏与附加条款 → 批准 → 双方签署后从“条约与履约”核对实际交接|批准后还要完成押送。可展开“条款与进度”核对履约情况。
授予宝物|treasures treasure-recipients treasure-drag treasure-grant treasure-equipped|议事厅 → 人事 → 宝物赏赐 → 点“授予” → 同窗查找接收人，勾选或把左侧宝物拖到武将行 → 核对同类装备、羁绊变化与个人合计 → 点“确认授予”，已有同类装备时点“确认替换”|能增加个人羁绊合计的武将优先列出。《吴子》能让原本没有先锋的武将获得先锋2点。双铁戟能让典韦的虎卫从2点升到3点。古代珍宝开局未发现，取得后才能授予。可查找、排序并查看所在、任职与事务。
收回国库|treasure-equipped treasure-returned|议事厅 → 人事 → 宝物赏赐 → 筛选“已授予” → 找到要解除的装备 → 点“收回国库” → 筛选“国库”查看收回结果|随军锁定或随俘封存时不能收回。
查看三类装备|treasure-slots
查看效果与锁定|treasures treasure-effect treasure-equipped|议事厅 → 人事 → 宝物赏赐 → 按类别或“可分配”“随军锁定”“随俘封存”“国库”“已授予”筛选 → 点宝物名称查看效果和触发条件|随军锁定期间不能转授或收回。
处理新战线|encounter defense encounter-control|待处理战线 → 查看敌情 → 整备部队 → 确认指挥 → 亲自指挥或委托作战 → 确认|没有现役守军时，先手动或自动编制守军，也可以放弃守城。
临时守城编制|defense defense-manual defense-edit defense-roster-review|守城准备 → 守城编制 → 新增或修改部队 → 选兵种、填兵力 → 核对编制 → 确认编制|核对驻城武将、预备兵和钱粮消耗，再返回战前准备。
自动编制守城|defense defense-auto
放弃无兵守城|defense defense-confirm defense-result
任命参战指挥|battle-appointments reinforcement-roles|战前军议或援军军议 → 任命 → 选本军团的军团长和军师 → 确认任命|援军抵达后才能在军议中调整该军团的任命。
排列出阵顺序|battlefield council formation-landscape|打开军议 → 在军团长下方选阵 → 查看空格的职责和加成 → 在底部后备席拖动顺序|换阵保留配兵、位置和顺序。首发按开战格、后备按实际入场格取得加成，移动后继续有效。路线相近时，前锋偏向本路，中军可接应被围前锋，殿后倾向保护弓兵。拖动后备松手立即生效，待援部队单独标明。
调整首发站位|battle-support battle-unit deployment-preview deployment-drop|战前拖动我军兵模、头像或血条至合法空格或另一支我军 → 松手立即生效|看支援部队时，金色外框表示站位优先，淡绿内框表示战法按当前需要会选中该队。轻点可查看详情并选择“调整站位”。取消、无效落点或手势中断保留原位置与存档。
设置后备入场位置|battlefield reserve-position reserve-entry-change|底部后备席 → 点已抵达的部队查看详情 → 入场位置 → 点合法格 → 确认|圆环表示已保存的位置，菱形表示新选的位置。点后备席空位会保留当前选择。入口被占时按实际入场格取得阵位加成。取消保留原设置。要清除指定位置，可在详情选择“自动入场”并确认。
布置攻门与护门部队|siege-deployment gate-defense battle-help-tactics|战前打开军议 → 选择阵法并查看格子职责 → 根据攻守方安排前锋和后排|攻方前锋牵制敌军，中军或殿后的器械队寻找攻门位置。能打到城门且尚未接敌时，中军和殿后优先攻门。守方用前锋拦路，弓弩在后掩护城门。
设置自动撤离人数|retreat-settings|军议 → 撤离设置 → 直接修改单队人数，或勾选多队后填写“兵力下限”并点“应用”|留空关闭自动撤离。到达下限后，部队仍须走到出口。
设置撤离目的地|retreat-node|普通模式军议 → 撤离设置 → 撤离地点 → 在地图选择可用地点 → 确认|独立战役沿本方战场出口撤离。
重置阵型|battle-reset|开战前 → 打开军议 → 点击回转箭头重置阵型|重排当前首发的站位，保留选择的阵法。
开始战斗|battlefield council|沿用当前布阵或按需调整 → 如有站位预览先确认或取消 → 点左下“开战”|直接拖动部队松手即生效。从部队详情点“调整站位”后，用勾号确认预览，或点叉号取消。
查看战场与部队|paused-names reinforcement-intel battle-journal-attack battlefield naval-gorge battle-unit formation-details battle-attributes battle-buffs battle-buffs-landscape battle-support-kit battle-support-power battle-support-power-landscape|暂停核对姓名 → 在顶部看双方兵力，点“战况”查援军和后备 → 点部队或头像查看部队属性 → 点状态名查效果 → 按需展开“属性变化”“详细情报”或战法说明|暂停后，圆点标本方，菱形标敌方。姓名旁的叹号表示兵力不超过三成。继续战斗后姓名收起。点“战斗日志”会暂停战斗，可分类查看最近 300 条记录。在场部队展开“详细情报”可查军团阵法、本队阵位和加成。攻城时还能查看攻方各队的攻城职责。武将自动选招。陆上可用携带的兵器战法。水路遭遇全程乘船，港口可水陆并进。携船队入水自动换船。舰船适性影响攻防和航速，卓绝比熟练快 20%。走舸、楼船和斗舰自带舷射，艨艟自带艨冲。船招独立计次和冷却。本队陆上已学的火计、振旅、封谋、识破、乱阵、扰后可带上船，与原有水战招式合并，同招共用次数和冷却。上桥或登岸恢复原兵种和兵器。点战法查看当前威力、门槛与效果。状态名可直接点击、悬停或键盘聚焦查看效果、来源与剩余回合或次数，没有独立的“状态详情”入口。点击固定展开，再次点击或按 Esc 收起。手机轻点查看。数值显示整数。移速100%为每战斗回合1格，攻速100%为每秒1次普攻，普攻间隔显示整数毫秒。收起状态说明不关闭部队面板。返回战场或关闭面板保持暂停，普通战斗中点“继续战斗”才恢复。羁绊浮层可收起、切换敌我。点击羁绊可查同阵人选，悬停看每队实际加点。同伴离场就会失去对应加点。满档说明中提到的个人进阶战法用尽后，保持对应羁绊满档并成功施放军略，每名武将每战可重整一次。有机会恢复出手次数时，军略面板会列出可重整的武将和战法。满东风重整燎原时还要有两队可见敌军正在灼烧。怒喝、锁谋、燎原的战意门槛会随聚敌、牵制和火势变化，点开战法可看当前门槛。查看战法和羁绊详情，按说明选兵种、留射界或冲锋路线。点正在蓄势或冲锋的己方部队，在战况中看战法配合与军略重整。前排贴住目标后，点己方部队看“普攻配合”。掩杀可趁突进或友军牵制重击破甲、眩晕或混乱的目标，列阵枪兵强拦能压住重击。护阵优先救贴敌的邻队，只守一路又无人待救时，可给同排正后方紧邻的弓弩补盾。奇兵弓弩能追射被封技、眩晕或混乱的敌军，神速额外上阵的部队可用战意追击。对手若有破计，尽量别让带盾主力与他贴身。点可见敌军查看应对建议，枪兵列阵能截住无双，抚军安众救回伤兵时会扑灭该队身上的灼烧，地面火场仍在。用振旅为陈宫补战意，让前排贴住敌军。锁谋实际命中至少两队时，受近战牵制的目标封技基准延长至8回合。命中前陈宫的战意每领先目标10点，就有机会使其混乱1回合，威力从80%起提高30个百分点，最高230%。
暂停与变速|battlefield stratagem-result|点击播放或暂停图标 → 点击速度按钮切换倍速|速度依次为正常、2倍、4倍和半速。焦点在战场空白处时，按一次空格可开战、暂停或继续。焦点在军议的“任命”或“撤离设置”上时，空格展开或收起该项。主动暂停和查看部队详情会暂停所有战场。确认切换视图并完成加载后自动继续，玩家同时只指挥一场。
施放全军型军略|stratagem-army stratagem-army-result|点击军略条暂停 → 查看军略提供者和可用状态 → 点击可用项 → 原先暂停则保持暂停，原先播放则继续|每天 24 回合，在场部队的智力影响蓄势速度。军略条蓄满后，对照左上角的累计回合查看效果期限和冷却结束回合。冷却结束时还要检查蓄势、次数和目标。军略条满且有可用项时显示“施放军略”。显示“暂不可施放”时仍可打开列表查看原因，例如还需冷却几回合，或本场已经使用。奇兵突入每方每场限一次，可多派一队已抵达的后备进入空位。军略卡显示施放者能为该队增加的入场战意，战意最高100点。该队溃败或离场后，额外名额消失。成功后短暂标记实际作用对象。
施放范围军略|stratagem-list stratagem-area stratagem-landscape stratagem-advance stratagem-result|点击军略条暂停 → 选择可用军略 → 选落点 → 按需旋转 → 核对目标和效果 → 施放 → 原先暂停则保持暂停，原先播放则继续|选定军略时，先看预计生效到哪一回合，再看冷却何时结束。军略简述用“少量”“大量”等词说明强弱，点“详情”可查看当前主将提供的具体效果。金城汤池以双环标出中心和相邻部队，护盾基准45%，外圈单环为18%。坚壁待变留给被两队近战围住或需要解控的前锋，直接减伤能从45%提高至60%。疾风迅雷可将中心及相邻部队的战法突进续至本次军略时长，双环和姓名显示续时对象。抚军安众需要本场仍有可救伤兵。火烧连营的矩形范围可以转向。攻心乱敌可以打断正在蓄势的战法。取消或按 Esc 保留充能与暂停。
全军撤退|stratagem-army reinforcement-report|点击军略条 → 选“全军撤退” → 等在场部队撤出战场|全军撤退无需等军略条蓄满。战报按双方列出各队贡献，包括后备和援军。未上场的队伍也会列出，贡献为零。
援军抵达军议|reinforcement-arrival reinforcement reinforcement-roles reinforcement-queue|援军抵达时点击“援军军议” → 按需调整新到军团的阵法、任命、后备顺序、入场位置和撤离设置 → 继续作战|援军抵达时，可在提示中直接点“继续作战”沿用原安排。进入援军军议也不能改动在场部队的站位。从地图接管其他战场时先确认切换。
查看或接管其他战线|battle-navigation battle-navigation-confirm battle-navigation-loading|战斗顶部切换视图 → 选其他战场或大地图 → 核对战斗将继续的提示 → 确认 → 加载完成自动继续|玩家同时只指挥一场；原场交 AI 继续作战，返回大地图也继续后台战斗。取消保留原场与播放状态；待部署、军议等仍须完成确认，读档不自动开播。
核阅战果|shield-receipt battle-return lesson-review standalone-report reinforcement-report standalone-journal||独立战役中，关闭战报或按 Esc 返回战役列表，点“首页”返回标题。展开“伤亡与部队战绩”，点军略名称查看各将所得护盾、实际吸收和余量。“替友承伤”只记为其他部队消耗的护盾。合肥一例中，李典自己吸收 702 点，替张辽和乐进吸收 113 点，全队合计 815 点。独立战役的战报有记录时可点“战场回放”，点右上角的叉号或按 Esc 返回战报。普通模式战后暂停并弹出战报，先看战利品和双方损失。关闭后点“进行”继续。展开“伤亡与部队战绩”中的“战法记录”可查进阶战法的交战日、武将、招式与实际结果。回放到命中时也会显示这条记录。在“战斗日志”中选“战况”，可查看近期每次溃败使哪些部队损失了多少战意。括号内是扣减瞬间的前后数值。战报保留最近300条。战意净变化与战法扣减不同时，两者合并显示，例如“战意净减 7（战法扣减 9）”。普通模式显示本场实际收回的伤兵，胜方合计包含接收的敌方伤兵。
战后补任|postbattle-roles standalone-appointments standalone-journal|战后查看仍存军团的空缺职务 → 选择该军符合条件的现役武将 → 确认任命|在独立战役中，确认前可打开战斗日志查阅战绩，返回后保留选择。
开始普通模式|lobby first-scenario first-faction guide council-reports turn-overview council-remaining council-hearing first-turn harvest-turn opening-cities opening-officers|首页点“普通模式” → 在“三国编年”中选 200 年“官渡风云” → 点曹操，不勾“观战”，点“开始游戏” → 点地图左侧的“议事厅” → 打开“重要奏报”，核对待答复事项 → 回到“本旬安排”，定五项方针并查阅标“拟”的命令 → 听取异议，按需批准一条并驳回剩余 → 核对“已批准”和“已驳回”，点“批准方案” → 回地图调整，点“进行” → 下一旬展开收获栏|按年份浏览可看本期局势、与前一期相比的变化和登场人数。选君主时点据点或武将可看驻地。官渡也可选刘备，开局有两座主城和五处府。同城或同行的武将可能建议改动一项方针。“驳回剩余”保留已批准的意见。“恢复原案”会撤销按钮所示数量的批准。放弃拟案可直接手动下令。筹划时日期不动，不用填满岗位或先派侦察。遇到内政提案可选“同意”或“暂缓”。下一旬想出兵，点有驻军的己方城，选“军事”再选“出征”。
全 AI 观察|scenarios observer-faction observer-strategies observer-map|首页 → 普通模式 → 选年份与剧本 → 选择观察势力 → 勾选“观战” → 势力策略 → 交替分配 → 确定 → 开始观战|想看孙刘抗曹，可选208年十月“长坂余波”，关注江夏与柴桑之间的港口。开局两家还没有结盟。从207年“柳城风急”或208年初“赤壁风云”起步，刘备与刘表已有两年同盟。十月开局刘琮已降曹。默认均衡。可为各家单独选择抢攻、稳守或连城。重开同一剧本，点“轮换策略”让各家换打法。局中点“切换视角”也能观察新自立的势力，君主名旁显示当前打法。亲自游玩时也能在开局前设置对手策略。
开始历史战役|lobby first-lesson first-battle first-hold first-result|首页点“战役模式” → 在第 1 战“合肥之战”点“进入布阵” → 沿用现有阵容，点左下“开战” → 看战场上方的天数，守住城门 7 天 → 看战报，获胜后可点“下一战”|部队会自动移动、攻击和施放战法。开战后点武将头像可暂停查看兵力。想练布阵，可在开战前点上方“前后排布阵”，把乐进拖到李典旁的空格。落位后松手即可。战后可点“同局重试”。
编辑自定义战役|custom-editor custom-army custom-reinforcements custom-review|战役模式 → 下翻至“自定义战役” → 选择地图与场景 → 编制双方军团 → 按需添加援军 → 战前确认 → 进入布阵 → 开战|江心遭遇和石壁分流限野战，双方每队都须携船，含后备和援军。也可在历史战役卡上点“调整剧本”，将双方配置载入自定义战役。
编辑单支战役军团|custom-army custom-select custom-roles custom-army-review historical-redistribute historical-redistributed|编制军团 → 新增或调整部队 → 编组 → 选择部队 → 下一步 → 任命军团长和军师 → 下一步 → 确认编组|历史战役也可在开战前打开军议，点军团旗帜调整现有部队。想集中兵力，先减后加，让待分配归零。例如下邳一战，侯成从 4,000 减至 2,000，吕布从 5,000 加至 7,000。只能在本军内调，不能挪用援军或剩余预备兵。
新建或修改地图|map-editor map-preview map-library|地图编辑器 → 选择用途分类 → 新图或载入 → 绘制地形与道路 → 预览 → 保存或用于战役
管理地图包|map-library|地图库 → 导入地图或导出已保存地图包|草稿尚未完成时也可导出已有地图。若另一窗口改了同一张地图，可以另存副本后保存手头的修改，或从目录重新选择最新地图。
重试战役|standalone-report standalone-retry-deployment|独立战役结束 → 完成必要的战后补任 → 选择“同局重试”或“换局再战”|同局重试沿用原局，可重新布阵。换局再战会更换随机种子。
进行|turn-overview planning-pay council-remaining council-hearing opening-ready turn-ready turn-proposal teamwork-live harvest-turn|在议事厅裁决异议，点“批准方案”回地图继续调整，也可直接手动下令 → 点地图“进行”开始本旬 → 需要时点“暂停”，再点“进行”继续 → 下一旬查看收获栏|在拟案中去薪册调阶，返回后会按原方针重新拟定。先核对变化，再听取异议。每旬十天。旬初点“进行”就开始计时，筹划用时计入首日的 3 秒。筹划结果显示并保存成功后，才会推进到下一天。暂停或切到后台时不补跑。遇到提案或战前准备，先处理弹窗。想检查还有哪些事能做，在议事厅手动办理区点人像查武将、城楼查委任、兵刃查战场。数字表示还剩多少人、多少城、几处战场尚未安排。三处都安排好时亮起绿勾。卷轴与绿勾可同时出现。点“维持原任”收起提议，点“查看改任”先核对原职。在手动办理区采纳武将自荐，按提议让本人改任，办事时可能发生好事或坏事。新岗位所需的能力越强、忠诚越高，越容易遇到好事。反复查看或读档不会改变结果。若原职还有事务，须等办完再改任。中途改为立即执行会失去这次机会。也可留人听用，直接过旬。连携时左侧是相助者，右侧是经办人，错过可在旬收获里查看。
处理奏报|council-reports journal-reports incident-optional reports report-detail career-report revolt-warning revolt-outcome|暂停或在筹划时点议事厅 → 重要奏报 → 查待答复、本旬或上旬 → 选一条消息点查看事项 → 按需查看城市、武将或战场 → 返回奏报 → 查看安排|“黄巾蜂起”中，汉军看到“将奉诏分镇”时可查看拟交接的城池。下旬末按实际驻军交接，想中止本次分镇，可在此前调离主将。自立传闻可能有误，先对照忠诚、交情和兵权，再决定是否安抚或撤职。若真有异动，仍有一旬应对。失城奏报会说明谁据城反叛、谁追随、谁撤离。本旬与上旬的灾损、人物纪事和签约等已结算消息不会打断推进。人物纪事会分别列出实际收支和交情变化。武将提出的诉求还在办理时，点奏报上的“查看诉求”可直达本方薪册。钱粮缺口为当时的预测。只有需要你答复的外交提议会主动弹出战略奏报。点“核阅方案”处理，或点“稍后处理”，在截止前从外交页答复。
查看旬收获|harvest-turn harvest-fold opening-intel teamwork-detail-mobile teamwork-market opportunity-harvest opportunity-market appointment-results appointment-results-mobile governor-income harvest-outcomes report-facility local-breakthrough||全旬净变化按旬末库存减旬初库存计算。展开看筹划增减和执行增减，入库只算收入。点“收起”或在地图按 Esc 可让出地图，点“本旬收获”重开，探报仍可查阅。点探报查看上旬侦察发现和实际收获。斥候还在路上时可查所剩天数。有连携时，收获栏显示一项配合。展开后点“本旬连携”旁的次数，逐项回看两位武将的配合。可核对协作前后的数值和交情变化。建设或研究因协作省钱时，在“额外成果”中查实省金额。增量已经计入实际结果。点“查看成果”核对技术在哪座城生效和新增用途。在设施卡上点“查看事项”，镜头会推近到实际工地。点“看全景”可对照周围建筑，点“查看设施”可在地图上定位。机会从下一旬起保留两旬，由本城其他武将自动使用一次。同类不叠加，逾期或失城即清除。点“任职成效”查看具体事务和督办结果，点“太守常规增收”逐城核对实际入库。
查看当前动态与日志|journal-reports journal-capture journal-loss officer||日志“全部”中，一次易主只记一笔。失守方看失守记录，占领方和能看见城池的其他势力看占领记录。点“查看奏报”打开失守事项，可核对占领方接收的钱粮和预备兵。本方有奏报时，日志上方显示条数。点“查看奏报”能查到本旬和上旬的消息。己方军团从运输队接粮后，在日志“全部”可核对交接地点、运输人、接粮军团、实收粮数和车上余粮。
查看战史与回放|battle-history battle-replay battle-report||普通模式下，己方战斗结束后弹出战报。可在战役列表点“战报”重看，展开“伤亡与部队战绩”核对伤亡和收容人数。回放只供查阅，不回退世界或重算战果。独立战役可在战报中点“战场回放”，关闭后回到刚才查看的位置。
查看整局结果|ending submission-ending||举境归附后，本局以失败结束。结局列出实际签署的两位君主。疆域栏单列受降接管和归附交出的城池数，战事栏只计算实际交战。
新建手动存档|settings save-create saves historical-archives
读取存档|saves historical-archives save-unreadable-backup||本机记住存档时的地图视角和收获栏收起状态，导出的存档不含这两项偏好。从首页、剧本或势力选择页打开时，点“返回”回到原页，保留当前选择。从设置打开时可点“返回设置”。只可读取当前格式的存档。遇到版本不兼容，请先备份原件，再重新开局。读取时核对势力、年月日和当前阶段，独立战役核对地图与阶段。读取中可关闭窗口或改选，完成后暂停。若其他窗口已更新这份进度，列表会刷新，可重新选择。无法读取时可点“备份原件”导出原始记录，再选其他存档或新开一局。
覆盖或删除手动档|saves save-overwrite save-delete||核对档名后确认。若另一窗口已更改这份存档，列表会刷新，须重新选择。
导出当前进度|save-transfer archive-export-selection|设置 → 导出 → 对局中保存当前进度，首页选择要导出的存档|首页可按剧本、势力和日期选择本机存档。导出的正常存档可直接导入。“备份原件”会原样保留无法读取的记录，包括不完整的内容，不会修复文件。
导入文件|save-transfer|设置 → 导入 → 选择 JSON 文件 → 校验通过后载入|校验期间可按 Esc 退出并保留原局，也可改选另一份文件。若本机写入失败，游戏会暂停，切换到后台仍保留原档。请先在设置中导出当前进度，再重试保存。
调整声音与表现|settings
查阅指引|start-guide guide desktop-manual-settings desktop-manual-catalogue||首页“新手指引”进入桃园初战。点“开局提示”回首页重看短提示，按 Esc 跳过。按 F1 查规则。电脑版从“设置”或“全部指引”打开“操作手册”，按 Esc 返回游戏。
设置指引偏好|settings guide
查看战场指引|battle-help-first battle-help-first-landscape battle-help-first-combat battle-help-basics battle-help-controls battle-help-tactics battle-help-statuses|首次非教学战斗 → 打开战况核对兵力 → 收起战况，布阵后开战 → 打开战斗日志 → 收起日志，继续战斗|跟随金色箭头操作，也可以自由下令。打开日志会暂停战斗。点“跳过”或按 Esc 结束首战提示。右上问号可查入门、操作、用兵和状态，F1 查看当前操作。
编辑普通剧本|scenario-editor-overview scenario-city-development scenario-person-appointment scenario-person-schedule scenario-custom-force scenario-initial-diplomacy scenario-landscape-schedule|普通模式 → 剧本编辑器 → 模板、同步武将库 → 设置年月日及城池发展科技 → 配置势力、人物身份与任职、登场及在野日期 → 设置初始外交 → 修正检查 → 保存 → 选择势力 → 开始游戏|19 个三国模板自带832名公共人物和128名地方人物，各城已配好驻将和兵力。六个血色衣冠模板自带独立人物，修改后保存为副本。“赤壁风云”从208年初开始，“长坂余波”从同年十月开始。人物登场资料只到年份时按1月1日处理。日期按每月30日填写。在野起始日期只控制何时进入在野，不安排在仕人物定时离职；“和平无约”允许开局后宣战。停战、互不侵犯和同盟按设定天数生效，初始条约不产生费用或功绩。游戏保留剧本及人物快照。
交换与管理剧本|scenario-editor-overview scenario-editor-factions|剧本编辑器 → 导入剧本并按提示确认替换草稿，或直接导出剧本，或在目录中点删除并确认|导入完整校验后写入，重复编号另存副本；删除前确认，不影响已开局进度。若另一窗口已修改同一剧本，可将本窗草稿另存副本。
编辑宝物配置|treasure-editor treasure-editor-landscape|首页点“宝物编辑”，或在战役页点“宝物编辑器” → 按名称、原主或羁绊查找 → 选择宝物 → 修改名称与效果，可选26种羁绊之一并设为加1、2或3点，或调整武器属性增幅 → 保存配置|《吴子》默认加先锋2点，详情可查兵书取意。保存后用于新局，已有存档保留开局配置。导入后须保存，导出可备份；撤销、重做与恢复默认可回退。两窗可分别改不同宝物。同一件发生冲突时，可先导出本窗草稿，再刷新查看已保存配置。
编辑武将|officer-editor officer-editor-custom officer-editor-landscape|首页点“武将编辑”，或战役页点“武将编辑器” → 查找人物、新建或复制新建 → 修改五项能力、陆战和舰船适性、人物资料 → 在“性格”选择性情、志向、情义的档位 → 保存|性情影响反应和冒险意愿，志向影响拓土与求任，情义影响对故交和旧主的看重。三项默认自动推算，每项有五档可选。修改任一项就会手动设定整组。点“恢复自动”只还原这三项，再点“保存”生效。自建人物可在战役选用并进入普通模式人才池。未保存返回可保存、舍弃或取消。导入确认后覆盖同编号记录，已有存档保留开局资料。
就地驻守|army-card army-hold army-card-landscape army-hold-landscape
查看内政事务|city-work-count city-work officer-duty officer-work domestic-jobs domestic-job-detail incident-risks incident-review incident-receipt recovery-guard||沙漏表示待命，双竖线表示暂停。展开“未任内政”可查其他驻城武将。点己方城市的“委任”，展开“轮值守备”可查当班人员。每班30天，优先让久闲且带兵至少1000的武将值守。轮值减轻治安损失和民户流离，计入任事，仍可派往别处。内政页有城中近况时，点开可看风险、常规工期、经费和负责人。田灾影响到期时能入仓的收成，霉变损及届时仍在仓中的粮食。技术负责人可借来访名匠或缴获器械加快研制。下一旬筹划时，点内政下方的上旬纪事，可核对人物交情、事发时库存和实际得失。交情是否变化、变化多少要看两人的性格。即使交情未变，城中收支也会照常结算。内政的“人员事务”表中，点事务名可查地点、费用、计划和太守督办情况。有机会时可查看促成人和用途，已使用时显示实际节省的时间或额外进度。换任后可分别查看各任太守已督办的天数。待命时事务栏显示“—”。
桃园初战|lobby start-guide peach-appoint peach-harvest peach-troop peach-bench peach-bond peach-deploy peach-command peach-aim peach-win peach-compare training-launch training-appoint training-review training-result field-start field-send field-journey field-report field-units field-review||重心决定派人顺序。结算时查看各将花费、补入兵力和后续收益。下段战斗独立配兵，三兄弟各领三千。桃园练习不写存档。点“换重心对比”可从同一开局重算一旬，比较两次净增减。内政指引和军事指引进入普通模式，开始游戏会更新自动存档。统一委任若显示拟案差异，核对后再确认。军事指引可跳过侦察。侦察会实际付费，跨旬不用重派。查探报时留意观察时间。出征复核时，点取消放弃草案，点确认出征会正式下令。点“隐藏提示”隐藏箭头和操作提示，点“显示提示”恢复。
查看武将家谱|lord-family||仅列人物库已收录关系。配偶、义兄弟和收养关系不作为血缘依据。
决定君主赎回与继位|lord-ransom lord-offer lord-heirs||我方君主被俘或俘获敌君时立刻暂停，赎回后须实际返城。无力支付赎金时只能处决。己方君主战死或被处决，仍有主城则优先从在仕亲生儿子中推举，其次选其他在仕血亲，最后取累计功绩前五名。
在人才事务处置俘虏|prisoner-list prisoner-recruit||在人才名册使用薪册以外的分栏。筹划时可处置已到押且未进入外交交接的俘虏。招降每人每旬一次，关押城支出100金。成功率取决于忠诚、情义、志向和他与双方主君的交情。原势力灭亡后更容易归降。成功后留在该城，保留两成功绩。
`.trim().split('\n').map(line=>line.split('|'));

export async function loadManualContent(root){
// Keep action-113 retired so existing bookmarks still open the original workflows.
let nextId=1;
const entries=new Map(mapping.map(([name,images,steps,note])=>{
 if(nextId===113)nextId++;
 return [name,{id:'action-'+nextId++,images:images.split(' '),steps,note}];
}));
assert.equal(entries.size,mapping.length,'Duplicate workflow name');
const reference=await readFile(resolve(root,'docs/玩家行动交互流程.md'),'utf8');
const captures=JSON.parse(await readFile(resolve(root,'docs/images/player-actions/captures.json'),'utf8'));
const categories=[];let category=null,table=false;
for(const line of reference.split(/\r?\n/)){
 if(line.startsWith('## ')){category={name:line.slice(3),actions:[]};categories.push(category);table=false;}
 if(/^\| (行动|选择) \|/.test(line))table=true;
 else if(table&&line.startsWith('| ')&&!line.startsWith('| ---')){
  const [name,sequence]=line.split('|').slice(1).map(s=>s.trim());const m=entries.get(name);assert.ok(m,'Missing screenshots: '+name);
  category.actions.push({id:m.id,name,steps:(m.steps||sequence).split(/\s*→\s*/).map(s=>s.replace(/`/g,'')),images:m.images,note:m.note||''});entries.delete(name);
 }else if(table&&!line.trim())table=false;
}
assert.equal(entries.size,0,'Mapping contains workflows not present in reference');
const chapters=categories.filter(c=>c.actions.length);chapters.unshift(chapters.splice(chapters.findIndex(c=>c.name==='开始游戏与编辑'),1)[0]);const actions=chapters.flatMap(c=>c.actions);
const used=[...new Set(actions.flatMap(a=>a.images))];
for(const id of used){assert.ok(captures[id],'Missing capture '+id);assert.ok((await stat(resolve(root,'docs',captures[id].file))).size>1000,'Empty screenshot '+id);}
return {reference,chapters,actions,used,captures};
}
