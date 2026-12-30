# 变更记录

> 下次发布后清空此文件

## [开发中]

### 作废唯一主体后弹选择主体类型框（复用首访确认弹框）
- 用户要求（2026-12-30）：「作废按钮在作废唯一的主体后也需要弹框选择主体类型」—— 此前作废最后一个主体会自动补一个空白注册主体（`discardApplication` 的补位规则）；改为弹与首访同款的「选择新增企业服务类型」确认框。
- `src/copreg/App.tsx` `handleDiscardApplication` 加唯一主体分支：作废的是唯一主体时不走补位 —— 作废**立即生效**（显式写**空列表**进存档，`parseApplicationsState` 不认空列表 = 「本地无数据」，刷新后旧主体不会复活），同时内存垫一份注册线临时主体撑住渲染、`setNeedsServiceTypeChoice(true)` 复用首访确认弹框与 `handleInitialServiceTypeChoice`（选托管就地转登记页、选注册留第 1 步，两条路都显式落盘）；没选类型就关页面，下次进来还是弹框。还有剩的主体时口径不变（顺延到剩下的第一个、takeActive 规则不变）。
- `src/copreg/applications.ts` 注释同步口径：纯函数「删到最后一个补空白主体」保留作兜底，App 已在外面拦；`handleInitialServiceTypeChoice` / `needsServiceTypeChoice` 注释改为「首访 / 作废唯一主体后复用」。
- 自检同步：`.mcp-work/verify-initial-service-type.mjs` 加场景 E/F（作废唯一主体 → 弹框 + 存档立即变空列表 → 选托管落盘；作废后没选就刷新 → 弹框仍在、旧主体不复活），断言 15→25；顺手修 harness 一处 bug：种子脚本被 `Page.addScriptToEvaluateOnNewDocument` 注入到**每个**新文档，场景 F 刷新时把存档又用种子盖回去（旧主体假复活）—— 种子加「键不存在」守卫。
- 修一处陈旧断言（回归时发现，与本次改动无关）：`.mcp-work/verify-multi-app.mjs` 的置灰 title 断言还在查「已达上限」，而按钮 title 早已是「最多同时申请 5 个主体，请先作废一个不用的」（HEAD 即如此）—— 断言改查「最多同时申请」，`TopNavbar.tsx:21` 头注释同步。
- 文档同步：`docs/copreg-multi-app.md` §二规则行「最后一个作废后补空白主体」改「作废最后一个主体 → 弹类型选择框」、§三第 2 条补作废后复用弹框段；验收段 check:entry 计数顺手修陈旧数（62→87）。
- 回归：`npm run lint`（tsc --noEmit，0 错误）；`npm run check:entry`（87 项全过）；`.mcp-work/verify-initial-service-type.mjs`（25 项全过，含新增 E/F）；`.mcp-work/verify-multi-app.mjs`（18 项全过 —— 确认首访弹框改动不破坏多主体管理：临时主体 + 弹框不挡程序化点击，新增/改名/作废全正常）；其余自检本层未跑，等发版前整套回归。

### 首访弹框确认服务类型，选完才落盘主体
- 用户要求（2026-12-30）：「无主体的话, 需要新增企业的弹框来确定第一个主体是什么类型的」—— 此前首次访问（本地无主体列表）会自动建一个空白注册主体落盘、落第 1 步；改为先弹「选择新增企业服务类型」确认框让用户定类型。
- 新增 `src/copreg/components/ServiceTypeChoiceModal.tsx`：把顶栏「新增企业」流程里的类型选择弹框抽出来（逐字照设计稿 `TopNavbar.tsx:327-462` 移植，文案 / 结构 / 按钮 id 不动）；不传 `onClose` = 初始化模式（没有 X 按钮、点遮罩不关 —— 用户还没定类型，没有退出）；`TopNavbar` 改引这个组件，自身行为不变。
- `src/copreg/App.tsx`：bootstrap 首访分支不再落盘主体 —— 只在内存垫一个临时主体（`needsServiceTypeChoice`）并弹确认框；合并写 effect 在此期间有闸门（`if (needsServiceTypeChoice) return;`），临时主体不写存储；新 `handleInitialServiceTypeChoice` 选完才落盘：选 custody 就地转托管（serviceType + 默认名「企业托管（主体 1）」+ 按托管存档重建 runtime），选 registration 留在第 1 步；随后显式 `writeApplicationsState` 落盘，失败弹跨页 notice。SSR（没有 window）不弹框，沿用内存兜底。
- 自检同步：`scripts/check-copreg-entry.tsx` 加 `noApplications` 渲染选项 + 4 条断言（弹框出现 / 无 X 按钮 / 确认前不落盘 / 底下垫着注册线临时主体），断言总数 83→87；新增真机验证 `.mcp-work/verify-initial-service-type.mjs`（选托管就地转 / 没选就刷新还会弹 / 选注册留第 1 步 / 已有列表不弹框 4 场景 15 项）；3 个 shot 脚本（tier-cards / proposal-page / proposal-report）补「旧全局键→主体列表」垫片 —— 不补的话截图会被弹框盖住、且本来就落第 1 步截不到目标。
- 文档同步：`docs/copreg-multi-app.md` §三第 2 条改写为首访弹框口径；AGENTS.md 断言数 83→87、verify 脚本数 40→41。
- 回归：`npm run lint`（tsc --noEmit，0 错误）；`npm run check:entry`（87 项全过）；`.mcp-work/verify-initial-service-type.mjs`（15 项全过：选托管就地转 / 没选就刷新还会弹 / 选注册留第 1 步 / 已有列表不弹框）；3 个 shot 脚本本层未跑，等发版前整套回归。

### 支付下单前先查单，已支付就不再创建微信订单
- 用户要求（2026-12-30）：「/xcx/yqt-co/wx-pay/open-acc/query/pay 如果查出来是已支付就不用再创建微信订单了」
- `src/payment/useWechatNativePay.ts`：`start()` 里 `client.createOrder` 之前先调既有的 `recoverIfAlreadyPaid()`（查 `query/pay?busUnionId=`，`status='1'` 就直接切 phase='paid' 并写订单摘要，**不再创建微信订单**）；查不动就当没付照常下单（fail-open，查询故障不挡付款）。`create`/`restart` 共用 `start`，注册线「立即支付」、托管线扫码支付、重新出码都受益——下单接口没有去重键，多下一单是纯浪费，还会撞上服务端「当前订单已完成支付」的拒绝
- `queryPaidSnapshot` 的注释同步改成「下单前预查 + 被拒后补救」双用途口径
- 文档同步：`docs/copreg-steps.md`「订单状态核实与『已经付过了』的自愈」小节新增「下单前预查」条目（原 2/3 顺延为 3/4）
- 回归：`npm run lint`（tsc --noEmit，0 错误）；既有真机桩（verify-header-live-status 等）下单前查单回 '0'，预查照落下单分支，断言口径不受影响；其余自检本层未跑，等发版前整套回归

### toast z-index 抬到弹框之上，修复弹框内出错提示看不到
- 用户反馈（2026-12-29）：「验证这些步骤的弹框出错是 toast 是否比弹框的 z-index 高，目前好像出错时看不到 toast」。根因：toast 与弹框 overlay 同为 `z-50`，z-index 相等时按 DOM 顺序后来者（弹框）居上；且弹框 backdrop 带 `backdrop-blur-xs` + `bg-slate-900/40~60`，把身后的 toast 模糊压暗，等于看不到
- 修复：所有步骤 toast 与全局跨页 notice 的 z-index 由 `z-50` 统一抬到 `z-[80]`，压过弹框层（copreg 内最高弹框为 recordDeleted `z-[70]`、PlanGeneratingModal `z-[60]`；TrustModal `z-[100]` 未被 copreg 引用）——弹框打开时出错提示也能看见
- 共 7 处（均 toast/notice，z-50 → z-[80]）：src/copreg/components/AgreementAndPaymentStep.tsx:840、CustodyInfoStep.tsx:174、RegistrationDetailsStep.tsx:718、SurveyStep.tsx:1000、ProgressAndReviewStep.tsx:825、ProposalStep.tsx:904、src/copreg/App.tsx:1643（跨页 notice）；弹框 overlay 自身 `z-50`/`z-[60]`/`z-[70]` 不动
- 回归：`npm run lint`（tsc --noEmit，0 错误）；其余自检本层未跑，等发版前整套回归

### 法大大签署改为新窗口打开
- 用户要求（2026-12-29）：「使用新窗口打开 法大大的签署网址」——`auth`/`sign` 分流里法大大一次性 H5 由同页跳转改为新窗口打开
- `src/copreg/App.tsx` `handleSignAgreement`：`window.location.href` 改 `window.open(url, '_blank')`（沿用 `openFillDetailsInNewTab` 口径：不带 noopener 以便凭返回值判断是否被弹窗拦截、开成功后手动断 opener；**被拦返回 null 才退回同页跳转**，别让按钮变成没反应）
- `src/copreg/components/AgreementAndPaymentStep.tsx`：auth/sign 分支注释同步（App 已新窗口打开）
- 文档：`docs/copreg-custody.md` 签约段改「新窗口打开」口径
- 回归：`npm run lint`（tsc --noEmit，0 错误）；其余自检本层未跑，等发版前整套回归

### 托管营业执照上传改走 zuul 网关前缀
- 用户要求（2026-12-29）：「上传要加上 zuul 前缀」——营业执照是 multipart 文件上传，与普通托管接口（挂 DOC_HOST、/v1 前缀）不同，要走 zuul 网关（同申报资料附件上传口径）
- `src/config/api.ts`：`CUSTODY_BUS_LICENSE_PATH` 默认值 `/xcx/yqt-co/subscribe/custody/bus-license` 改 `/zuul/v1/xcx/yqt-co/subscribe/custody/bus-license`，注释补 zuul 口径
- `src/copreg/App.tsx`：`CUSTODY_ENDPOINTS.busLicense` 的 host 由 `DOC_HOST` 改 `FILE_UPLOAD_HOST`（zuul 上传网关站点根、不带 /v1；各环境与 DOC_HOST 同域），import 补 `FILE_UPLOAD_HOST`
- 回归：`npm run lint`（tsc --noEmit，0 错误）；其余自检本层未跑，等发版前整套回归

### 托管支付页「订单编号」改显开户单编号 scbUuid
- 用户反馈（2026-12-29）：托管线支付页「订单编号」为空（托管查单不回传 orderNo），改显开户单编号 scbUuid
- `src/copreg/components/AgreementAndPaymentStep.tsx`：新 prop `custodyScbUuid?`；hero 元信息卡「订单编号」改 `isCustody ? custodyScbUuid || order.orderNo : order.orderNo`（旧存档无 scbUuid 回落 orderNo，注册线不动）；托管收银弹窗「订单号」同步改 `custodyScbUuid || order.orderNo`
- `src/copreg/App.tsx`：`AgreementAndPaymentStep` 托管分支传 `custodyScbUuid`（runtime 建单/改方案时已随 custody_draft 落盘）
- 回归：`npm run lint`（tsc --noEmit，0 错误）；其余自检本层未跑，等发版前整套回归

### 托管线：营业执照真上传 + 服务端 OCR、《企业服务委托单》接法大大线上签署
- 用户要求（2026-12-29）：按 `copreg-custody-license-sign-api.md` 对接上传营业执照和法大大线上签署；回跳地址 `https://biz.ibanbu.com/copreg.html`
- **scbUuid 落盘**：`custody-create` 响应新增 `scbUuid`（软解析，缺省空串）；`CustodyDraft` 加 `scbUuid?` 随 custody_draft 落盘（`src/copreg/custodyApi.ts` custodyCreate、`src/copreg/custodyPlan.ts`）；`App.tsx` runtime 加 `custodyScbUuid`，建单/改方案两条路径都写档；上传执照与签约认 scbUuid（接口文档口径），busUnionId 继续挂 open-info/下单查单
- **执照真上传 + OCR**：新增 `uploadCustodyBusLicense`（multipart file+scbUuid、60s 超时、fileUuid 硬校验、ocr 九字段 trim）；`src/config/api.ts` 新增 `CUSTODY_BUS_LICENSE_PATH`；App `handleUploadBusinessLicense(file, draft)` 写主体记录 `{...draft, fileUuid, ocr}`；弹窗仅收 JPG/PNG ≤10MB（PDF/WEBP 服务端不收），上传在途禁改文件+按钮置「上传识别中…」，成功后 OCR 九字段弹窗内展示供核对、「完成」收口（本次真上传过才 toast），失败弹窗不关展示中文原因；重开弹窗回填已有 ocr；旧存档无 scbUuid 抛「缺少托管单号，请返回第 1 步重新生成方案后再上传营业执照」
- **法大大签约**：新增 `initCustodyAgreement` / `getCustodyAgreementStatus` / `custodySignFlowOf`（auth/sign/signed/party-b/failed 五分流）+ `CustodyAgreementStatusVo`；`src/config/api.ts` 新增 `CUSTODY_AGREEMENT_INIT_PATH` / `CUSTODY_AGREEMENT_STATUS_PATH`；**删除**旧本地假签约封装 `signCustodyAgreement` 与 `CUSTODY_AGREEMENT_PATH`/`CUSTODY_AGREEMENT_VERSION`/`CustodySignNotConfiguredError`/`CustodySignMissingRecordError`；App `handleSignAgreement` 按 flow 分流：auth/sign 同页 `location.href` 跳法大大一次性 H5（链接不落盘），signed 标已签，party-b 提示稍后查看，failed 提示重新发起；`persistCustodySignState` 只在 status='30'/signed=true 置 `isAgreementSigned`，`agreementSignedAt` 用服务端 signedAt 转本地时区串，状态快照存主体记录 `custodySign`（types/applications 加 `CustodySignState`，parseApplication 归一）
- **状态恢复**：`AgreementAndPaymentStep` 挂载 + 窗口 focus 各查一次 status（法大大回跳后恢复），status='20' 每 5 秒轮询、签完自动停，未支付/已签署不查；协议弹窗 footer 按状态分四支——已签（查看/下载合同链接读 `custodySign.viewUrl/downloadUrl`，旧档无快照静默隐藏）/ 乙方盖章中（刷新状态按钮）/ 40/50（重新发起签署，免勾选）/ 默认（勾选 + 确认并签署）；hero 徽标与清单头加「乙方盖章中」子态文案；清单第 3 步 desc/statusLabel 同步分态
- 文档同步：`docs/copreg-custody.md`（接口清单③④、存档表、§3 签约段重写）；`docs/copreg-custody-api-spec.md` §2.5 标注作废（存档删除线）；`docs/copreg-custody-api.md` §3.5 标注已落地（法大大路线）
- 回归：`npm run lint`（tsc --noEmit，0 错误）；`npm run check:entry` 本层未跑（无 custody 签约/执照断言脚本），等发版前整套回归；真机 verify 未跑

### 托管线同步设计稿 17765b3：支付页新增「上传营业执照」步骤
- 设计稿更新（2026-12-29 `17765b3` "feat(service): add business license upload step"，改 App.tsx / AgreementAndPaymentStep.tsx / TopNavbar.tsx / types.ts 四个文件），用户要求同步，重点上传营业执照
- 托管支付页清单从三步变四步：① 支付服务费 → ② **上传营业执照**（新增）→ ③ 签署《企业服务委托单》 → ④ 官方核验建档；hero 状态徽标、清单头部「第 N 步」徽标、各步门槛同步后移
- `src/copreg/components/AgreementAndPaymentStep.tsx`：按设计稿移植执照上传弹窗（拖拽/点击上传、图片预览、15MB 与格式校验、`btn-custody-upload-license` / `btn-confirm-upload-license`）与 4 个 handler；新 props `businessLicense` / `onUploadBusinessLicense`；派生 `hasLicense` / `allCustodyPrereqsDone`；清单第 2 步「待支付后上传」未支付也可点（照设计稿）；签约按钮实色与核验建档门槛改为 `isPaid && hasLicense` / 三项齐
- 有意适配（非逐字）：① 对公转账 toast 设计稿以已支付为前提，按 12-28 核账口径改写为「…财务核账到账后服务即启动；可先上传营业执照，《企业服务委托单》可继续签署」；② 扫码成功托管 toast 用设计稿新文案「扫码支付成功！可开具企业发票用于公司报销，请继续上传营业执照」；③ 签约成功 toast 改设计稿三分支，但保留本项目 async 签约的 try/catch（成功才弹）
- `src/copreg/App.tsx`：托管支付页传 `businessLicense={activeApp.businessLicense}` + `onUploadBusinessLicense` 走 `updateActiveApp` 写主体记录（经 mergeApplicationsWrite 落盘，刷新/切主体仍在）；执照纯本地存档、无后端上传接口（设计稿也没有）
- `src/copreg/components/TopNavbar.tsx`：付费后托管徽标从两档改三档——`已支付 · 待传执照`（蓝）→ `已传执照 · 待签约`（靛）→ `已签约 · 托管中`（绿），判据加 `app.businessLicense`
- 设计稿弹窗里的「使用示例营业执照」demo 按钮（`btn-use-sample-license`）用户拍板删除（2026-12-29）：`handleUseSampleLicense` 与按钮一并移除，只保留清晰度指引文案（与登记页删「填入示例」同口径：demo 填假数据不上线）
- 回归：`npm run lint`（tsc --noEmit，0 错误）+ `npm run check:entry`（83 项通过，App 树渲染正常）；check-*.ts / verify-*.mjs 本层未跑（scripts 里无 custody 徽标/清单断言，无脚本需同步改），等发版前整套回归

### 托管登记表单删除「填入示例」按钮 + 支付后隐藏「清空重置」
- 用户要求（2026-12-28）：「删除填入示例按钮和逻辑, 支付后隐藏'清空重置'按钮」
- `src/copreg/components/CustodyInfoStep.tsx`：删除「填入示例」按钮与 `handleFillDemo`（连带不再使用的 `DEMO_CUSTODY_INFO` / `Sparkles` import）；组件加 `paid?: boolean` prop（默认 false），「清空重置」按钮包进 `{!paid && (...)}` —— 支付后不再把已生效登记的资料一键清空
- `src/copreg/App.tsx`：托管 `CustodyInfoStep` 传 `paid={isPaidOrder}`（isPaidOrder = activeApp.order.status 或 order.status 为 paid）
- 可达性：支付后经支付页「修改信息」/「查看/修改托管登记」（onEditCustodyInfo）能回到第 1 步，该状态下清空重置隐藏
- 回归：`npx tsc --noEmit`（0 错误）；真机 verify 未跑

### 托管方案页支付后锁定套餐（禁用档位/税务/加购切换）
- 用户要求（2026-12-28）：「做 A 方案」（针对「支付状态有保存吗? 支付后就不能修改套餐了」给出的 A/B 两选里选了 A）
- 背景：注册线 ProposalStep 有 `locked={paidView}`（已支付锁套餐/加购）；托管线 `CustodyProposalStep` 之前没有 locked prop——档位切换/加购勾选不受已支付约束。虽然当前支付后「返回方案」按钮隐藏 + 顶栏无步骤导航 + hash 锁定（入口不可达），但那是「入口不可达」不是「组件锁定」，属纵深缺口
- `src/copreg/components/CustodyProposalStep.tsx`：加 `locked?: boolean` prop（默认 false）；`handleSelectFamily`/`handleSelectWorryFreeTax`/`handleToggleAddon` 三个处理器入口 `if (locked) return`；零申报/全年无忧两张档位卡 locked 时加 `opacity-60 pointer-events-none`（pointer-events-none 连带锁住卡内税务切换按钮）；顶部「点击卡片切换方案」提示改条件——locked 显示「服务已开通，套餐已锁定」
- `src/copreg/App.tsx`：托管 `CustodyProposalStep` 传 `locked={paidView}`
- 回归：`npx tsc --noEmit`（0 错误）；真机 verify 未跑

### 托管支付页点「立即支付」直接出二维码
- 用户要求（2026-12-28）：「#payment 点击立即支付时, 要直接显示出二维码」
- 根因：托管线「立即支付」按钮（`src/copreg/components/AgreementAndPaymentStep.tsx` `btn-open-custody-pay-modal`）的 onClick 是 `setShowCustodyPayModal(true)` —— 只开弹窗不下单，`pay.phase` 停在 idle、`pay.qr` 为 null，二维码区一直显示「暂未取到支付二维码」；注册线同名按钮（`btn-click-pay` → `handleStartPayment`）是 `pay.create` 出码的，正常
- 修复：托管「立即支付」onClick 改走 `openCustodyPayModal('scan')` —— 与「查看付款/报销说明」同一入口，idle 时先下单出码（规格 §2.3），已有单则沿用现码不重复下单
- 回归：`npx tsc --noEmit`（0 错误）；真机 verify 未跑

### 托管支付前把方案同步到后端一次（确认套餐时重发 open-info）
- 用户口径（2026-12-28）：「点击确认套餐按钮时触发一次重发」（在「方案页改动即重发 / 支付前重发 / 方案页只读」三选里选了支付前触发）
- 背景：托管方案页能切档位 / 勾加购，但改动此前只落本地 `custody_draft`，后端 `var2` 快照还是第 1 步提交那份 —— 后端若在支付时按单号复核价目（规格 §2.3），存的选择与 `payAmount` 会对不上（§5 #6 口径待定）
- 调整 `src/copreg/App.tsx` 托管 `onProceed` 改 async：进支付页前用同一单号重发一次 `open-info`（`saveCustodyOpenInfo` 带最新 `plan` 的档位/加购），让后端存的选择与最终选择一致；**尽力而为** —— 失败不拦着进支付页（金额的权威复核在服务端下单时做），只用 notice 提示；无单号（接线前旧存档）跳过
- 回归：`npx tsc --noEmit`（0 错误）；真机 verify 未跑

### 托管验证码弹框接口失败时保持打开（原地重试）
- 用户要求（2026-12-28）：「验证码弹框 调用接口失败时不要关闭弹框」
- 根因：托管线 PhoneVerifyModal 接线在 onVerified 里先关弹框再调 handleCustodyInfoSubmit、busy/error 写死 —— custody-create / 登记接口失败（后端未实现时必失败）时弹框已经关了，用户得重填手机号重收验证码
- 调整 `src/copreg/App.tsx`：handleCustodyInfoSubmit 改返回 Promise<string>（''=成功、非空=失败中文原因，两处都仍 setNotice）；新增 custodyVerifyBusy / custodyVerifyError 两个 state 交给弹框 busy / error props；onVerified 成功才关弹框、失败留在弹框里展示原因原地重试（单号已先落 draft，重试跳过建单只重发登记）；gate 打开弹框时清 error；注册线「失败留在弹框里」口径未动
- 回归：`npx tsc --noEmit`（0 错误）；真机 verify 未跑

### 托管登记信息实时落盘（刷新不丢数据）
- 用户反馈（2026-12-28）：「刷新页面后 托管流程的第一步数据没保存到本地吗?点击生成方案的时候没有保存数据吗?」
- 根因：设计稿口径是「提交才落盘 custody_draft」—— 填写中只是内存态；接口接线后提交要先过 custody-create 建单（规格 §2.1 失败留在登记页），后端尚未实现该端点，点「生成方案」必然失败、存档落不了盘，刷新必丢
- 用户拍板（2026-12-28）：流程口径维持现状（建单失败按规格留第一步、不做本地降级）；只加登记信息实时落盘
- 调整 `src/copreg/App.tsx`：CustodyInfoStep onChange 顺手写 custody_draft（只覆盖 info；tier/addons/busUnionId 沿用现有存档，单号只在 handleCustodyInfoSubmit 建单成功后写入）—— 刷新 / 切主体后登记信息恢复，建单与提交流程一行未动
- 回归：`npx tsc --noEmit`；真机 verify 未跑

### 托管线按接口规格接入后端（建单 / 申报资料 / 扫码支付 / 签约）
- 用户口径（2026-12-28）：「按 /docs/copreg-custody-api-spec.md 文档接入接口」；两处口径经确认拍板：银行对公「保留页签，确认后不标已支付」、扫码「移除支付宝选项，只留微信扫码」
- 新增 `src/copreg/custodyApi.ts`：custody-create 建单 / open-info 托管信封（serviceType:'custody'）/ custody-agreement 签约（幂等，CUSTODY_AGREEMENT_VERSION='v1'），端点注入 + 15s 超时 + serverErrorTextOf，照 registration/openInfo.ts 模式
- `src/config/api.ts`：新增 CUSTODY_CREATE_PATH / CUSTODY_AGREEMENT_PATH（env 可覆盖，默认 /xcx/yqt-co/subscribe/custody-create | custody-agreement）
- `src/copreg/App.tsx`：handleCustodyInfoSubmit 改异步三段（①首次建单 → 先存单号防重复建单 → ②open-info 托管信封；改方案只重发②），验证闸门判据从 order.contactPhone 改为 custody_draft 的 busUnionId（与注册线 modifyRecordId 同口径），验证凭据随 phoneNumber 信封上送；handleSignAgreement 改异步抛错制（成功才标已签；无单号的接线前旧存档提示回第 1 步，不本地假签）；AppRuntime / runtimeFromApplication 增加 custodyBusUnionId；两处 saveCustodyDraftFor 带 busUnionId
- `src/copreg/custodyPlan.ts`：CustodyDraft 增加 busUnionId?: string（loadCustodyDraftFor 归一）
- `src/copreg/components/AgreementAndPaymentStep.tsx` 托管分支：扫码接真实微信 Native（pay.create 带 serviceType:'custody'，PayQrCode 真码 + 倒计时 + 轮询 + 重新出码；删假二维码 / 微信支付宝渠道选择器 /「演示环境」文案）；银行对公改登记口径（只记 paymentMethod:'bank'、订单停 pending、不发 onPaymentSuccess，toast 提示等财务核账）；paid effect 补关托管弹窗 + 托管 toast；签约按钮 async try/catch（失败展示中文原因、弹窗不关、不标已签）
- `src/payment/client.ts`：CreateOrderPayload 增加 serviceType?: 'registration'|'custody'（undefined 被序列化丢弃，注册线报文不变）；`src/copreg/registration/openInfo.ts`：OpenInfoInput/Request 增加 serviceType、saveOpenInfo 支持自定义 label
- `src/copreg/serviceView.ts`：serviceFormOf 增加 serviceType='custody' 守卫（规格 §2.6；v1 查看页不支持托管单，如实提示而非把信封当申报表渲染）
- 文档：`docs/copreg-custody.md`（§1 闸门判据 / §2 接口清单与 CustodyDraft 字段 / §3 支付与签约 / §4 组件对照 / §5 自检口径）、`AGENTS.md` §1.2 托管条目同步更新（去掉「无后端 / 前端模拟」旧口径）
- 回归：`npx tsc --noEmit`（0 错误）、`npm run check:entry`（83 项通过）；托管专属真机 verify 未建（等用户实测把口径定下来再补，AGENTS.md §3）

### 新增「企业托管线后端接口规格（推荐改法）」文档
- 用户口径（2026-12-28）：「把推荐需要怎么改的接口, 整理出接口文档来」
- 新增 `docs/copreg-custody-api-spec.md`：把复用分析（docs/copreg-custody-api.md）的推荐改法落成后端实现规格 —— 调用时序总览 + 逐接口规格（托管建单新增 / open-info 加 serviceType / wx-pay 下单加 serviceType / 查单回显 / 签约新增 / 查看响应加字段 / 短信场景号可选），字段表带【新增】标记与前端来源、var2 托管信封定义（custodyInfo 13 字段枚举照 types.ts）、兼容回滚、待后端确认 7 条
- docs/copreg-custody-api.md §4 加指向规格文档的一行
- 回归：纯文档，无代码改动

### 托管线第 1 步生成加手机号验证闸门（复用注册线逻辑）
- 用户口径（2026-12-28）：「生成托管方案与报价时需要手机号和短信验证码验证弹框, 把已有的逻辑弄过来, 本地有手机的话就不需要弹框之前是不是这个逻辑?」
- 确认之前的逻辑：注册线判据不是「本地有手机」而是「本地有委托单号」—— SurveyStep.tsx:275 `modifyRecordId !== ''` 走改方案路径不弹框、:281 第一次弹 PhoneVerifyModal；手机号只预填弹框（suggestedContactPhone），弹框自身只校验格式（PhoneVerifyModal.tsx:11），比对在业务接口服务端
- 托管线映射：没有后端单号，等价本地标记 = 主体已有电话（order.contactPhone，第一次验证生成时写入）—— 有电话直接生成、没电话弹框；App.tsx 新增 handleCustodyInfoSubmitGate + showCustodyPhoneModal + PhoneVerifyModal 渲染（预填与按钮文案复用注册线口径，submitLabel「验证并生成托管方案」）
- 调整 `src/copreg/App.tsx`：handleCustodyInfoSubmit 收可选 verifiedPhone —— 订单电话取验证过的手机号（注册线同口径），改方案路径沿用单上已有电话不被表单联系电话覆盖（否则未验证的表单电话会冒充「已验证」）；CustodyInfoStep onSubmit 改接闸门
- 注明：验证凭据目前只过前端闸门（服务端比对等后端 phoneNumber 信封，docs/copreg-custody-api.md §3.6）；发短信仍走现有场景号
- 文档：docs/copreg-custody.md §1 补闸门说明；docs/copreg-custody-api.md §3.6 现状更新
- 回归：`npx tsc --noEmit`；真机 verify 未跑（等发版前或用户开口再整套跑）

### 新增「企业托管线后端接口需求与复用分析」文档
- 用户口径（2026-12-28）：「企业托管新流程需要哪些后端接口? 整理一下, 看看能不能复用之前的接口或多加几个参数什么的」
- 新增 `docs/copreg-custody-api.md`：把托管线三步（登记 / 方案 / 支付+签约）与服务侧查看逐项对照注册线现有 10 个后端接口，给出「复用 + 加参数 / 新增」结论、最小改动清单与待确认问题
- 结论：支付下单 / 查单、短信、腾讯验证码、`open-info` 落库信封（var2 自由 JSON）、subscribe 查看都可复用加参数；硬缺口只有托管建单（注册线单号由诊断接口顺带返回、托管没有诊断），签约注册线无对应需新增；方案与报价不需要接口（前端现算 + 服务端按单号复核价）
- 回归：纯文档，无代码改动

### 修复 #payment 托管 hero 顾问行「作废此服务」按钮文字换行
- 用户反馈（2026-12-25）：「#payment 托管服务的顶部作废服务按钮, 文字换行了, 调试一下看看」
- 根因：`src/copreg/components/AgreementAndPaymentStep.tsx` hero 顾问行的作废按钮 className 漏了 `shrink-0`；这一行占满时 flex 按比例压缩可收缩项（「微信扫码咨询」早已单独补过 shrink-0 所以没事），设计稿是把两按钮同包在带 shrink-0 的 wrapper（设计稿 :914），本地省 wrapper 时漏补
- 修复：作废按钮 className 补 `shrink-0 self-start sm:self-auto`（= 设计稿 wrapper 上的三个类），:1022 适配注释同步展开
- 验证：无头 Chrome 实测 —— 全宽 1524px 也复现换行（按钮被压到 98px、span 58×32 两行）；修复后全宽与 760px 窄窗均单行（按钮 100×30、span 60×16），窄窗下左侧顾问文案块让位收缩（548→397），符合预期
- 回归：纯 className 改动，tsc / check:entry 未重跑；真机 verify 未跑

### 调整顶栏「新增企业」入口对齐设计稿（独立按钮 + 类型选择弹窗）
- 用户口径（2026-12-25）：「右上角的按钮和设计稿一样新增企业为单独的一个按钮, 并弹框和设计稿一致」
- 调整 `src/copreg/components/TopNavbar.tsx`：撤掉下拉底部两个虚线按钮（「新增企业注册」/「新增企业托管」，
  即上一条记录里的有意偏离），改成右侧独立按钮「新增企业」（id=btn-add-enterprise-top）+ 类型选择弹窗
  （设计稿逐字：「选择新增企业服务类型」+「新注册企业 / 企业托管」两张卡片，
  id=btn-choose-new-registration / btn-choose-custody）；数量上限置灰与「改名」仍是本项目必要差异
- 调整 `src/copreg/App.tsx` / `src/copreg/applications.ts`：仅注释口径（handleAddApplication 由弹窗卡片传型）
- 文档：`AGENTS.md` §1.2 托管线条目去掉「双卡片弹窗偏离」说法；`docs/copreg-custody.md` §1 入口口径更新；
  `docs/copreg-multi-app.md` 顶栏描述更新
- 自检：`npm run check:entry`（83 项全过，顶栏入口改动不影响首屏断言）；`.mcp-work` 四个真机脚本的新增入口
  改成「独立按钮 → 弹窗卡片」两步点击（verify-multi-app / verify-phone-prefill / verify-app-switch-isolation /
  verify-cross-tab-apps），未当场跑
- 回归：`npx tsc --noEmit`（0 错误）、`npm run check:entry`（83 项）；真机 verify 未跑（等发版前或用户开口再整套跑）

### 新增「企业托管」模块（第二条业务线，按设计稿对齐）
- 用户口径（2026-12-25）：「按照设计稿，新增『企业托管』模块」
- 新增 `src/copreg/custodyPlan.ts`：托管方案引擎（设计稿 mockData 托管段抽出）—— 三档方案生成
  （零申报 / 全年无忧小规模 / 全年无忧一般纳税人）、零申报档自选服务、`custody_draft` 存档读写
  （`CustodyDraft { info, tier, addons: string[] }`）
- 新增 `src/copreg/components/CustodyInfoStep.tsx` / `CustodyProposalStep.tsx`：设计稿逐字移植
  （只把 `../data/mockData` 的 import 改成 `../custodyPlan`，其余零改动）
- 调整 `src/copreg/types.ts`：新增 `EnterpriseServiceType` / `CustodyInfoData` / `AssistStatus3` /
  `AssistStatus4` / `CustodyTaxType`；`ServiceTierType` 扩成六档（注册三档 + 托管三档）
- 调整 `src/copreg/applications.ts`：主体记录加 `serviceType` / `isAgreementSigned` / `agreementSignedAt`
  （含 parse）；`createApplication` 第 4 参收 serviceType；`addApplication` 透传；`defaultCustodyApplicationName`
- 调整 `src/copreg/components/TopNavbar.tsx`：托管主体徽标口径（ShieldCheck、「托管信息登记」/「待支付与签约」/
  「已支付 · 待签约」/「已签约 · 托管中」）；下拉底部「新增企业托管」按钮（**有意偏离设计稿的双卡片弹窗**：
  那会给注册线入口多加一次点击）
- 调整 `src/copreg/components/ProposalStep.tsx`：按设计稿在组件内把档位类型收窄成 `RegistrationTierType`（注册三档）
- 调整 `src/copreg/App.tsx`：托管线接线 —— `runtimeFromApplication` 按 `custody_draft` 现算；
  `handleCustodyInfoSubmit`（现算方案 + 落档 + 进方案页，档位口径照设计稿）；`handleSignAgreement`；
  `handleDiscardApplication` 同删 `custody_draft`；深链 `?open=fill-details` 对托管主体不生效；
  两步渲染分流 + 支付页 props 透传（含 `onDiscardCurrentService`）；托管存档 addons 从方案明细取 id
  （本地 `addonsOf` 返回对象数组，托管存档要 id 字符串）
- 调整 `src/copreg/components/AgreementAndPaymentStep.tsx`：合并设计稿 isCustody 分支（托管登记信息卡 /
  托管清单事项 / 托管支付 modal（扫码 + 银行对公，前端模拟 setTimeout）/ 协议 modal 九节托管内容 + 签署 footer /
  作废确认 modal）；**注册线真实微信 Native 支付路径逐字节未动**；1177 → 2396 行
- 文档：新增 `docs/copreg-custody.md`；`AGENTS.md` §1.1 对照表补托管三行、§1.2 补托管线有意偏离说明
- 自检：`npm run check:entry`（83 项全过，App 树渲染不受托管接线影响）；托管专属 check / 真机 verify 未建
  （等用户实测把口径定下来再补，AGENTS.md §3 按需）
- 回归：`npx tsc --noEmit`（0 错误）、`npm run check:entry`（83 项）；其余 check / 真机 verify 未跑
  （等发版前整套回归）

### 第 5 步 · 主要人员：总经理改为选填；法定代表人 / 财务负责人 / 联系人可由同一人兼任
- 用户口径（2026-12-21）：「企业主要管理人员：法定代表人与财务负责人，联络人可以同一人。总经理改为不是必填项」
- 调整 `src/copreg/registration/PersonnelSection.tsx`：去掉 `hasGeneralManagerExercising` 与
  `REQUIRED_ROLES.push('总经理')`（必填只剩三职 + 条件命中时的董事 / 监事）；治理横幅改为
  「不设董事会，由总经理代行职权（不设董事，总经理选填）」；底部提示改为
  「法定代表人、财务负责人、联系人可由同一人兼任（同一人员也可同时兼任董事、总经理）」。
  同一人兼多职本来就是允许的（`conflicts.ts` 只管「同一个角色被两位以上人员同时担任」），这里把文案写明
- 调整 `src/copreg/components/RegistrationDetailsStep.tsx`：`validate()` 的 `requiredRoles` 不再因
  「不设董事会 + 由总经理代行职务」强制「总经理」；`BasicInfoSection.tsx` 非董事分支的联动文案从
  「系统已联动要求【总经理】必选」改为「【总经理】可按需指派（非必填）」；`conflicts.ts` 注释同步
- 文档：`docs/copreg-registration-fields.md` §1.3（必设角色去掉总经理 + 同一人可兼任说明）、冲突口径第 1 条
- 自检：`scripts/check-conflicts.ts`（53 → 54 项：新增「同一人兼法定代表人 + 财务负责人 + 联系人（不兼总经理）→ 不报」，
  并把「总经理代行却没指派总经理」的标签改成选填口径）；`scripts/check-copreg-entry.tsx`
  （80 → 83 项：SSR 断言总经理无必填星号、三职仍带星号、文案写明三职可同一人、设董事会 / 设监事时董事监事仍必填）；
  `AGENTS.md` check:entry 计数 80 → 83
- 回归：`npm run lint`、`npx tsx scripts/check-conflicts.ts`（54 项）、`npm run check:entry`（83 项）；
  其余 check / 真机 verify 未跑（等发版前整套回归）

### 第 5 步 · 实际经营办公地址：企业注册阶段不再收场地证明材料
- 用户口径（2026-12-21）：「实际办公地址在企业注册过程中是不需要办公场地证明材料的；银行开户上门核查的时候需要实际办公地址材料。」
  按用户选定方案：**直接删掉实际经营地址的上传区 + 必填校验**；地址输入框 / 地址性质 / 缺填报错照旧，
  原位留一行小字：「企业注册阶段无需上传实际办公场地证明材料；银行开户上门核查时才需要提供实际办公地址材料。」
- 调整 `src/copreg/registration/BasicInfoSection.tsx`：删掉实际经营办公地址那一栏的证明材料上传块
  （「需上传材料（<性质>）」清单、上传框、已传文件列表、`errors.workFiles` 报错）；上传处理只服务
  法定注册地址（`handleFileUpload` / `handleRemoveFile` 去掉 target 参数，固定 `regAddressProof` / `regFiles`）；
  「同法定注册地址」只复制地址与性质（不再 `uid()` 复制 `regFiles` 到 `workFiles`），提示统一为
  「已复制法定注册地址并同步地址性质」；顶部说明 / 服务商提供的徽标与正文去掉实际经营地址要传材料的说法
- 调整 `src/copreg/components/RegistrationDetailsStep.tsx`：去掉 `workFiles` 必填校验；
  `src/copreg/registration/completion.ts`：`panel-05` 的校验 id 去掉 `workFiles`
- 调整 `src/copreg/registration/addressNatureHints.ts`：实际经营地址的「需上传材料」清单恒为空
  （`hintOfKind` 只有 reg 取 MATERIALS；`workAddressMaterials()` 保留导出、返回 `[]`），
  占位 / 缺填报错 / 无偿使用证明的红字强调不变
- 老数据兼容：`types.ts` 的 `workFiles` 标 `@deprecated`（`slot` 的 `workAddressProof` 仅老存档可能还有）；
  `createBlankForm` 不再写 `workFiles: []`；服务人员查看页 `ServiceRecordView` 仅当老记录确实带
  workFiles 附件时才展示；`sanitizeFormAttachments` 仍把它收口成数组（老草稿不会崩）
- 同步文档 / 契约：`docs/copreg-registration-fields.md` §1.1 / §1.1.1、`docs/openapi/copreg-fill-details.yaml`
  （删 `workFiles` schema 与样例、slot 说明去掉 `workAddressProof`、提交前自查第 3 条改为只有 `regFiles` 要）、
  `docs/copreg-dify-tool.md`、`docs/copreg-service-view.md`
- 自检：`scripts/check-address-nature-hints.ts`（59 项，改为 work 材料清单恒空）、
  `scripts/check-completion.ts`（25 → 26 项：workFiles 不再影响 panel-05 完成）、
  `scripts/check-openapi-fill-details.ts`（61 → 62 项：附件位只剩四项 + 界面不再有 workAddressProof）；
  同步更新 `.mcp-work/verify-address-nature-hints.mjs`（只剩 1 个上传框 / 复制不再搬材料等），未跑
- 回归：`npm run lint`、`npx tsx scripts/check-address-nature-hints.ts`（59 项）、
  `check-completion.ts`（26 项）、`check-openapi-fill-details.ts`（62 项）、`check-service-view.ts`（66 项）、
  `check-file-upload.ts`（46 项）、`check-conflicts.ts`（53 项）、`npm run check:entry`（80 项；SSR 断言
  原来拿 work 材料条目当「提示词跟着换」的证据，改成拿实际经营地址的缺填报错原文）；真机 verify-address-nature-hints 未跑（等发版前整套回归）

### 第 5 步 · #fill-details 的接口整理成 OpenAPI 3.1.0（给 Dify 的 Swagger API 工具导入）
- 新增 `docs/openapi/copreg-fill-details.yaml`：**OpenAPI 3.1.0** 一份，四个操作 ——
  `saveSubscribeOpenInfo`（保存草稿 / 提交申请，请求体恰好 `busUnionId` / `var2` / `savaType`）、
  `uploadSubscribeFile`（multipart，字段名 `file`）两个**主用**，加 `getSubscribeHandler`、
  `getSubscribeDetail` 两个只读（做「先读回来 → 改 → 再写回」的 Agent 时用）。
  `servers` 只有一条、指**生产**（`https://yqt.ibanbu.com`；`open-info` 会写库，换环境只改这一条，
  测试地址写在正文与 `docs/copreg-dify-tool.md` 里）；
  `var2` 的完整结构收在 `components.schemas`（与 `registration/types.ts` 一致），说明里带一份
  可照抄的最小 JSON 样例 —— Dify 会把参数说明喂给 LLM，样例比字段清单管用
- 新增 `docs/copreg-dify-tool.md`：导入步骤（认证选「无」）、换环境只改 `servers[0].url`、
  导入后生成的四个工具与参数表，以及四个坑 —— `var2` 必须是**字符串**（传对象会被 Dify 弄成
  单引号假 JSON）、`format: binary` 生成的「文件」型参数只能接用户上传 / 上游节点的文件、
  基地址只认 `servers[0]`、图片地址是另一个 host（`{DOC_HOST}/doc/uuid/{fileUuid}/get`）
- 新增 `scripts/check-openapi-fill-details.ts`（**61 项**，源码级契约）：四条路径与
  `config/api.ts` 的默认值逐条对应（含 `/v1` 与上传那条 `zuul/v1` 的差别）、请求体恰好三字段且
  `savaType` 不许被「顺手改对」、上传是 `multipart/form-data` + `file` + `format: binary`、
  只读两条的入参出参与取值路径（`openAccApply.var2`）、`var2` 字段与地址性质 / 附件位 /
  出资形式 / 角色这些固定取值（含「已下架的地址性质不许写回去」），以及 Dify 侧的硬要求
  （`operationId` ASCII 且不重复、每个操作都有 `responses`、没有 `securitySchemes`）
- 为什么值得钉一道：Dify 导入的是 schema 全文，路径或字段名写错**导入时不报错**，只会在调用时
  静默打错接口 / 存错字段；前端那三层自检完全覆盖不到这份 YAML
- 更新 `docs/copreg-registration-fields.md` §五的「改哪里」：补一行指向这份 YAML 与导入说明
- 基地址按实际导入需要定成**生产**（原稿是测试）：`servers` 只留一条，同步改文件头注释、
  `info.description` 与 `docs/copreg-dify-tool.md` 的环境表；自检里对应两条 ——
  servers 只有一条且是生产、正文不许再写「现在指向测试环境」（改了地址忘了改文案同样会红）
- 回归：`npm run lint`、`npx tsx scripts/check-openapi-fill-details.ts`（61 项）。另用一份临时脚本
  按 Dify 解析器的取值口径（`servers[0]` + `parameters` + `requestBody.content`）模拟了一遍导入：
  四个操作拼出的 URL 与参数类型与预期一致（上传是 FILE，其余是 STRING），未落盘

### 落地页「AI 注册向导」改跳 biz 站 copreg 向导（带分享人参数）
- 调整 用户要求：跳转到 `/CAA` 的功能改为跳转到 `https://biz.ibanbu.com/copreg.html`，参数照旧带上 ——
  Hero / Navbar（桌面 + 移动）/ CTA 四个「AI 注册向导」入口全部改到 biz 站的 copreg 主流程，
  分享人仍由 `appendShareUserUuid` 拼成 `?shareUserUuid=…`；没有分享人时地址不多带空参数
- 调整 目标地址收敛成 `src/hooks/useShareUserUuid.ts` 导出的 `COPREG_WIZARD_URL` 一份常量：
  四个入口以前各写各的字面量，改一处漏三处就会有人还走进旧的 `/CAA`
- 更新 `scripts/check-share-user-uuid.ts`（37 → **40 项**）：新增落地页四个入口都拼同一个常量、
  目标就是 biz 站 copreg.html（不再出现 `/CAA`）、拼出来的地址带 `?shareUserUuid=` 三条断言
- 回归：`npm run lint`、`npx tsx scripts/check-share-user-uuid.ts`（40 项）；另用无头 Chrome 打开落地页
  核对入口（带 `?shareUserUuid=TEST-123` 时 4 个入口都是 `https://biz.ibanbu.com/copreg.html?shareUserUuid=TEST-123`，
  不带参数时是干净的 `https://biz.ibanbu.com/copreg.html`，移动端菜单展开后那个入口也一致），
  再直接打开目标地址确认落在第 1 步 `#survey` 且地址栏保留 `shareUserUuid`

### 第 5 步 · 股东出资（以及主要人员 / 委托书）的绿框判据改成「这一章有没有黄色提示框」
- 修复 用户报的：「股东出资 的绿色完善状态不对，判断上面有没有黄色提示框就行」——
  原来的判据只看**某几个校验 id**（股东那一章看 `shareholders`、人员看 `roles`、委托书看 `auth`），
  而这一章的错还有别的 id：每个股东是 `share-{id}`（如「股东 1（张三）：请补齐身份证人像面和国徽面照片」）、
  出资比例 / 出资额对不上是**冲突项**。结果就是章节上方挂着黄色提示框（「本章节尚有 N 项需完善…」）、
  卡片却亮着绿框
- 调整 `src/copreg/registration/completion.ts`：卡片分成两类 ——
  **整章一张的卡片**（股东出资 / 主要人员 / 委托书办理）判据 = **这一章一条错都没有**
  （与那个黄框同条件，黄框在就不绿）；**基本信息的面板卡片**（01~07）仍按各面板那组 id 判。
  类型也拆开了：`PANEL_CARD_IDS` / `CHAPTER_CARD_IDS`、`PANEL_ERROR_IDS`（原来的 `CARD_ERROR_IDS`）
- 更新 `scripts/check-completion.ts`（22 → **25 项**）：卡片两类、整章判据、用户报的那个 bug 用例
  （只有 `share-{id}` 或认不出的冲突 id 时卡片不能绿）、以及「面板卡片不受别的章的错影响」
- 更新 `.mcp-work/verify-fill-completion.mjs`（14 → **17 项**，真机）：新增第三份草稿 —— 1 位自然人股东、
  人数与比例都对、**只是没传身份证照片**（错 id 是 `share-{id}`）→ 断言黄框在、卡片 `data-card-done="false"`；
  对照组（校验能过的草稿切到股东那一章）黄框消失、卡片亮绿。并出图
  `.mcp-work/shareholder-card-banner.png`（已看图核对：卡片是白的，底下的说明行仍在）
- 更新 `docs/copreg-registration-fields.md` §1.1：写清两类卡片的判据与这次的修复原因
- 回归：`npm run lint`、`npx tsx scripts/check-completion.ts`（25 项）、
  `.mcp-work/verify-fill-completion.mjs`（17 项 + 截图已看）

### 第 5 步 · 完善百分比**只放 var2**，请求体顶层不加
- 调整 用户纠正：「不需要加在顶层，加到 var2 中」—— 上一版把 `completionPercent` 同时拼进了
  请求体顶层，现在**回退掉顶层那个字段**：请求体仍是原来的三字段 `busUnionId` / `var2` / `savaType`，
  完善百分比作为表单快照的一部分写在 **var2** 里（保存草稿与提交都写）
- 调整 `src/copreg/registration/openInfo.ts`：去掉入参 / 请求体的 `completionPercent` 与
  `normalizeCompletionPercent`（那套收口随顶层字段一起去掉），文件头注释改成「三字段 + 完善百分比走 var2」
- 调整 `RegistrationDetailsStep`：两次 `saveOpenInfo` 回到三字段（快照里的 `completionPercent` 留着）
- 更新 `scripts/check-open-info.ts`（**32 项**）：「恰好三个字段」保留，新增一条
  「完善百分比放在 var2 里、顶层不额外加字段」，以及真实发出那次请求里
  `!('completionPercent' in body)`（防止以后又被加回顶层）
- 更新 `.mcp-work/verify-fill-completion.mjs`（**14 项**，真机抓请求体）：保存草稿与提交的请求体
  键集合都是 `busUnionId,savaType,var2`（顶层**没有** completionPercent），而 var2 解析出来的
  `completionPercent` 与界面显示的完善度一致（提交时 = 100）
- 更新 `docs/copreg-registration-fields.md`：接口字段表去掉顶层那一行，改在 `var2` 那行的说明里写清
- 回归：`npm run lint`、`npx tsx scripts/check-open-info.ts`（32 项）、
  `.mcp-work/verify-fill-completion.mjs`（14 项）

### 第 5 步 · 完善百分比补进**接口请求体**
- 修复 用户指出的：完善度只写在 `var2`（表单快照）里，**请求体顶层没有** —— 现在加进接口请求
- 调整 `src/copreg/registration/openInfo.ts`：请求体/入参加 `completionPercent?: number`；
  `openInfoRequestOf` 里用新的 `normalizeCompletionPercent` 收口（非数字 / NaN 当**没给**、
  小数四舍五入、越界夹到 0~100），**没给就不拼这个键**（老调用点 / 老脚本的请求体仍是三字段，
  不会凭空塞个 0 出去）；`0` 是「给过的值」，照样发
- 调整 `RegistrationDetailsStep`：保存草稿与提交两次 `saveOpenInfo` 都带上
  `completionPercent: completion.percent`（与界面底部显示的百分比同一个数）
- 保留 var2 里那份同名字段：只看 var2 的地方（服务人员查看页等）也读得到
- 更新 `scripts/check-open-info.ts`（30 → **36 项**）：新增「给了完善度 → 请求体四字段且值正确」、
  规格化（69.6→70 / 137→100 / -5→0）、NaN 与字符串当没给、`0` 当给过、真实发出那次请求里
  `completionPercent === 90` 等断言；原来那条「恰好三个字段」改成「不给时仍是三个字段」
- 更新 `.mcp-work/verify-fill-completion.mjs`（12 → **15 项**，真机）：断言保存草稿与提交的**请求体顶层**
  都有 `completionPercent`（键集合 = `busUnionId,completionPercent,savaType,var2`），
  且顶层那个数与界面显示的完善度一致；提交时 = 100
- 更新 `docs/copreg-registration-fields.md` 的接口字段表（补一行 `completionPercent`）
- 回归：`npm run lint`、`npx tsx scripts/check-open-info.ts`（36 项）、
  `.mcp-work/verify-fill-completion.mjs`（15 项）

### 第 5 步 · 提交数据带「完善百分比」+「下一项」先存草稿
- 调整 用户要求两条：
  1. 提交数据里加**完善百分比**字段，口径 = **绿框卡片数 / 总卡片数**；
  2. 点「下一项」先调保存草稿逻辑。
- 新增 `src/copreg/registration/completion.ts`（纯逻辑）把「哪些卡片算完成」收成一份口径：
  卡片清单固定 **10 张**（基本信息 7 个面板 + 股东出资 / 主要人员 / 委托书办理）、
  `cardDoneOf(card, errors)`（按这一章的错误 id 判，名称那组用 `name-*` 前缀）、
  `completionOf(errors)` → `{ done, total, percent }`。原来这套判据散在 `BasicInfoSection` 的
  `PANEL_ERROR_IDS` 与三个章节组件的 `Object.keys(errors).length === 0` —— 百分比必须与用户看到的
  绿框同源，各算一套迟早对不上，所以**四个组件改成调这里**（界面外观没变）
- 调整 `RegistrationDetailsStep`：
  - 保存草稿与提交的快照都带上 `completionPercent`（进 `var2`），类型加可选字段 `completionPercent?: number`
    （老存档没有它也不影响渲染，只在保存 / 提交那一刻现算）
  - **「下一项」改成先 `void handleSaveDraft(true)` 再翻章**：本地草稿是同步写的（翻页前已落盘），
    服务端那次 `savaType:'0'` 在后台走 —— 不挡翻页、也不会每翻一章弹一次「草稿已保存」；
    真失败照样弹提示。底部操作条右侧顺带显示「完善度 N%（x/10 项）」便于肉眼核对
- 新增 `scripts/check-completion.ts`（**22 项**，纯逻辑）：卡片清单 10 张与章节归属、各面板 id 命中
  （含 `name-*` 前缀与「相似 id 不误伤」）、章节隔离、百分比与四舍五入、脏 id 不影响、0%/100% 两端
- 新增 `.mcp-work/verify-fill-completion.mjs`（**12 项**，真机 · 两段）：① 半成品草稿 → 第 1 章挂 7 张面板
  且完善度分母是跨章的 10、点「下一项」翻到第 2 章并落了一份本地草稿 + 发过 `savaType:'0'`，
  该次 var2 的 `completionPercent` 与界面百分比一致；② 校验能过的完整草稿 → 跨章 10/10 = 100%，
  点「确认并提交申请」后 `savaType:'1'` 的 var2 里 `completionPercent === 100`、`status === 'submitted'`
- 更新 `docs/copreg-registration-fields.md`：§1.1 补完善度口径与 `completion.ts`、提交小节补字段说明
- 回归：`npm run lint`、`npx tsx scripts/check-completion.ts`（22 项）、`npm run check:entry`（80 项）、
  `.mcp-work/verify-fill-completion.mjs`（12 项）

### 查看页 copreg-view.html：两个勾选框（免申报承诺 / 信息真实性确认）挪到正文最后
- 调整 用户要求：「copreg-view.html 把 2 个勾选协议框放到最后」。查看页正文是照客户「05 确认提交」
  那一章的 `ReviewSection` 渲染的，但这一页在它后面还要补一块 **5. 地址性质与场地证明**
  （`AddressProofCard`，本项目新增），于是两个勾选框被夹在第 4 块和第 5 块中间，读起来像这份资料
  还没填完。现在顺序是 1~4 → 5 地址证明 → 两个勾选框
- 调整 `src/copreg/registration/ReviewSection.tsx`：把最后那两个勾选框（Review Section 6 / 7）
  抽成导出的 `ReviewConfirmSection`（自带 `readOnly`，勾选置灰不变），`ReviewSection` 新增
  `hideConfirmCards` —— 不传时仍内联渲染在章尾，**客户页 `#fill-details` 的版式一字未动**
- 调整 `src/copreg/components/ServiceRecordView.tsx`：`ServiceRecordContent` 给 `ReviewSection`
  传 `hideConfirmCards`，在 `AddressProofCard` 之后渲染 `<ReviewConfirmSection readOnly />`
- 更新 `scripts/check-copreg-entry.tsx`（78 → **80 项**）：新增「两个勾选框挪到正文最后（都排在地址
  证明卡之后）」的位置断言，以及「客户页不传 `hideConfirmCards`、勾选框仍内联」的回归断言；
  顺手修掉那条**恒真**的老断言 —— 「只读时勾选不可改」原来认 `includes('disabled')`，
  而 Tailwind 的 `disabled:cursor-not-allowed` 类名里就有 `disabled`，现在改认 SSR 真渲染的 `disabled=""`
- 更新 `.mcp-work/verify-service-view.mjs`（62 → **65 项**，ok/draft/refresh 三个场景各 +1）：
  真机断言两个勾选框的正文位置都在地址证明卡之后
- 更新 `docs/copreg-service-view.md`：§四 区块表按新顺序排（两个勾选框标「排在最后」）并写明
  「为什么」与「客户页版式未动」、§五 代码位置表补 `hideConfirmCards` / `ReviewConfirmSection`、
  §六 自检项数同步
- 回归：`npm run lint`、`npm run check:entry`（80 项）、`.mcp-work/verify-service-view.mjs`（6 个场景全过）

### 分享人 shareUserUuid：建单上报 + 归属落进这一单（客服码只认单，不认地址栏）
- 调整 用户要求：「查看同目录的 caa 项目，把 shareUserUuid 的逻辑搬到 copreg.html 中」；
  随后用户指出「查看专属二维码的逻辑不对，应该建单后把 shareUserUuid 存到 plan_record 再本地取，
  不然可能联系上不对的客服」—— 本次按后者实现（**归属跟单走**），同一件事的最终口径如下
- 说明 caa 的 shareUserUuid 逻辑是三件事：① 从 URL 读分享人；② 查分享人的专属客服码（拿不到回落通用码）；
  ③ 生成方案请求把它塞进 `phoneNumber` 上送。核对后：本项目 ② 早就有（`utils/customerServiceQr.ts` +
  `hooks/useCustomerServiceQr.ts`），缺 ③；而**② 的分享人来源原来是错的** —— 它读当前地址栏，
  老客户点开别人的分享链接就会显示**别人的**专属码，客户扫过去直接联系错顾问
- 新增 `src/utils/shareUserUuid.ts`（纯逻辑）：参数名常量、`readShareUserUuid(search)`、
  `appendShareUserUuid(href, uuid)`（从 `hooks/useShareUserUuid.ts` 搬出来，hook 再转出，
  Hero/Navbar/CTA 的 import 一行没改）；调整 `useShareUserUuid` 用纯逻辑读（顺手补 SSR 判空）
- 调整 **生成方案请求带上分享人**（对齐 caa 的信封）：`PlanGenerateRequest.phoneNumber` 变成
  `PhoneVerification & { shareUserUuid: string }`（**空串而不是省略字段**），
  `generatePlanReport(survey, phoneNumber, shareUserUuid)` 组装；App 的 `handleSurveySubmit` 传链接上的分享人；
  `modify-proposal` **不带**（归属在建单那一次就定了），已在代码注释与 `docs/copreg-plan-api.md`
  写成「等后端确认字段位置再补」
- 新增 **归属落进这一单**：`PlanRecord` 增加 `shareUserUuid`（空串 = 没有），
  `runPlanSubmit` 接第四个参数 `attributedShareUserUuid` —— 建单用链接上的那个、**改方案沿用单上原有的**
  （不改成地址栏上那个）；`parsePlanRecord` 把缺失 / 非字符串 / 空白一律收成空串
  （老单没存过 → 显示通用码，不拿地址栏上别人去猜）。`App` 把 `planRecord.shareUserUuid` 下发给
  第 3 步与第 5 步
- 修复 **客服码改认单、不认地址栏**：`useCustomerServiceQr(enabled, shareUserUuid)` 不再自己读 URL，
  由调用方传 —— copreg 两处传**这一单的**（props），落地页 TrustModal 没有单，仍传这次进站链接上的
  （与它提交表单带的是同一个值）。老单（这次改动之前建的、凭据里没这个字段）显示通用兜底码
- 调整 链接上下文（上一版为「让地址栏撑住分享人」加的两处，口径改为「供以后再建单上报」）：
  `fillDetailsOpenUrl(origin, pathname, shareUserUuid?)` 把链接上的分享人带进新标签页、
  `searchAfterOpenIntentUsed` 只抹 `open` 而留下分享人；顺带在写步骤 hash 那两处补注释说明
  「纯 fragment 会保留 pathname 与查询串，别改成 `${pathname}${hash}`」
- 更新 `docs/copreg-steps.md`：「微信扫码咨询」那节改成**两个真源**的表格（URL 管建单上报、
  `plan_record` 管此后显示 + 老单空串就走兜底图不许猜）；深链那节写明带过去的是链接上下文、
  不是客服码依据；两节的自检清单同步
- 更新 `docs/copreg-plan-api.md`：2.1 的请求示例与字段表加 `phoneNumber.shareUserUuid`（必给、可空串）
  并说明「这次上报的分享人同时落进这一单的本地凭据」；2b 节写明 `modify-proposal` 不带它、也不覆盖本地那份
- 新增 `scripts/check-share-user-uuid.ts`（**37 项**）：纯逻辑（读/拼/转义/往返一致、七种「没有分享人」）
  + 接线点源码级断言（建单上报、**写进 plan_record**、改方案沿用原值、读档收口空串、
  **客服码 hook 不读地址栏**、两处 copreg 弹窗用 props 的根本、落地页仍用 URL、深链带上、modify 不带）
- 更新 `scripts/check-step-route.ts`（54 → **65 项**）：深链带分享人、没有分享人时地址一字不差、
  只抹 `open`、白名单不留别的参数、空白分享人当没有、转义；`ok()` 补第三个参数用于打印失败详情
- 更新 `.mcp-work/verify-wecom-qr.mjs`（2 幕 → **4 幕**，且每幕一个独立 browser context ——
  共享 context 时 localStorage 串场会让「老单」那一幕假过）：**记录优先于地址栏**（单上是 OWNER-1、
  地址栏是别人的 OTHER-9 → 只查 OWNER-1）、**老单没有分享人 + 地址栏有别人 → 一个请求都不发、
  显示兜底图**、地址栏什么都没有也照样拿专属码、支付成功页**真手势**点按钮 → 新标签页里仍是单上那个人的码
- 更新 `.mcp-work/verify-diagnose-report.mjs`（25 → **26 项**）与 `.page.js`：带着 `?shareUserUuid=SHARE-7`
  走完问卷 → 手机验证，既断言**真实请求体**里 `phoneNumber.shareUserUuid === 'SHARE-7'`，
  也断言**这张单的凭据里存下了 SHARE-7**
- 回归：`npm run lint`、`npx tsx scripts/check-share-user-uuid.ts`（37 项）、
  `npx tsx scripts/check-step-route.ts`（65 项）、`npx tsx scripts/check-customer-service-qr.ts`（20 项）、
  `npx tsx scripts/check-plan-archive.ts`（38 项）、`npm run check:entry`（78 项）、
  `.mcp-work/verify-wecom-qr.mjs`（4 幕全过）、`.mcp-work/verify-diagnose-report.mjs`（26 项）、
  `.mcp-work/verify-paid-cta.mjs`（12 项，确认「不带分享人」那条老口径没被改坏）

### 第 3 步 · 「服务内容与交付清单」弹框删掉底部的包邮文案
- 调整 用户要求：`#paid` 的「服务内容与交付清单」弹框里，删除最底部那句「办结物料顺丰安全包邮寄达」
- 调整 `AgreementAndPaymentStep` 弹框里的「服务保障承诺」块：整句从
  「所选套餐与增值服务已完全缴清，绝无任何二次巧立名目加价**；办结物料顺丰安全包邮寄达**。」
  改成「所选套餐与增值服务已完全缴清，绝无任何二次巧立名目加价。」（只删包邮那半句，
  承诺本身保留；分号也跟着收成句号），原地补了注释
- 更新 `.mcp-work/shot-paid-checklist.mjs`（5 → **8 项**，真机 + 截图）：点开「服务内容详情」，
  断言弹框文案里**不再出现**「包邮寄达 / 顺丰安全」、「服务保障承诺」那句仍在；截图前把弹框滚到底，
  出图 `.mcp-work/paid-service-content.png`（已看图核对：底部只剩服务保障承诺那一行）
- 回归：`npm run lint`、`.mcp-work/shot-paid-checklist.mjs`（8 项 + 两张图已看）

### 第 3 步 · 「服务进度状态与办理清单」删掉 2~7 项
- 调整 用户要求：「#paid 中『服务进度状态与办理清单』删除 2~7 步，没有这些功能」——
  原来那张清单里排着 7 项（1 申报资料填报与合规初审 / 2 市监行政审批送审与执照领办 / 3 公安特行备案
  防伪芯片印章刻制 / 4 合作商业银行对公账户开户预约 / 5 电子税务局税种核定 / 6 全年记账报税托管 /
  7 单位社保与公积金开户），后面 6 项功能目前都**没有**，列在这里等于承诺做不到的事
- 调整 `AgreementAndPaymentStep` 的 `checklistItems`：**只留第 1 项**，其余 6 项整段删掉；
  渲染逻辑没动（这一项本来就有两态：待填报时是「当前进行阶段 + 申报资料填报」按钮，
  提交后是「已完成填报 · 专员初审中 + 查看/修改申报资料」），原地补了注释说明为什么只留一项
- 说明 套餐/报价里的「公安备案防伪芯片印章 5 枚」「全年 12 个月记账报税托管」这些**描述没动**
  —— 那是套餐包含什么的说明，不是这张清单里的「办理进度」
- 新增 `.mcp-work/shot-paid-checklist.mjs`（**5 项**，真机 + 截图）：桩查单回「已支付」→ 断言清单里
  **只剩 1 项**、留下的正是「企业注册申报资料在线填报与合规初审」、2~7 项的字样都不再出现、
  「申报资料填报」按钮还在；并出图 `.mcp-work/paid-checklist.png`（已看图核对）
- 更新 `docs/copreg-registration-fields.md` 的联动表那一行（写明只列这一项与原因）
- 回归：`npm run lint`、`.mcp-work/shot-paid-checklist.mjs`（5 项 + 截图已看）

### 第 1 步 · 手机号预填：新主体借「别的已生成方案的主体」用过的号
- 调整 用户要求：「#survey 手机号如果有其他主体已生成过方案，就带入其他主体的手机号，方便客户不用再次输入」
- 新增 `applications.suggestedContactPhone(state, activeAppId, ownPhone)`（纯逻辑）：**本主体验过的号优先**；
  本主体还没有号时，借**别的已生成过方案的主体**摘要里的号（多个候选取 `updatedAt` 最新的那个）。
  「生成过方案」的判据就用「摘要里有号」—— 手机号只在**生成方案 / 查单确认已支付**时写进
  `order.contactPhone`，有号即说明那个主体走过一次手机验证，不必再判断它的步骤或单号。
  **只读不写**：预填的号不会落到这个主体上，真正写回仍在 `runPlanSubmit`（用他验证过的那个号）
- 调整 `App.tsx`：问卷那一步的 `contactPhone` 从 `order.contactPhone` 换成
  `suggestedContactPhone(apps, activeApp.id, order.contactPhone)`（只影响手机验证弹框的预填）
- 更新 `scripts/check-applications.ts`（74 → **81 项**）：+7 条断言（自己没号→借别人的 / 多候选取最近更新的 /
  自己的号优先 / 只写空格也算没号 / 不拿自己的号当别人的 / 谁都没号→空串 / 新增主体后预填就是老主体的号）
- 新增 `.mcp-work/verify-phone-prefill.mjs`（**8 项**，真机 · 三段）：
  ① 新空白主体 → 手机验证框预填的是**别的主体**用过的号（候选两个时取最近更新的那个）、验证码框仍是空的；
  ② 本主体自己有过号（例如生成方案后又「重置问卷」）→ 预填**自己的**，不借别人的；
  ③ **真链路**：第一个主体走完「填问卷 → 获取验证码 → 验证并生成方案」（短信 / 诊断 / 腾讯行为验证码都打桩）
  → 断言手机号写进了主体摘要 → 再从顶栏「新增企业注册」开一个空白主体 → 它的手机框**自动带上第一个主体的号**
- 更新 `docs/copreg-multi-app.md`：业务规则表里「手机号不复用」改成「手机号预填、但各主体各存各的」，
  实现要点补 `suggestedContactPhone` 的判据与「只读不写」
- 回归：`npm run lint`、`npx tsx scripts/check-applications.ts`（81 项）、
  `.mcp-work/verify-phone-prefill.mjs`（8 项，含真链路）

### 第 2 步 · 「初创期合规避坑建议」的内容合并到一张卡片里
- 调整 用户要求：方案页 01 区块的「初创期合规避坑建议（针对性提示）」下面原来是**每条提示一张卡**
  竖排（避坑指南 + 行业合规提示一共好几张），条目一多就像一串各自独立的板块；合并成**一张卡**，
  卡内逐条列出（圆点小标题 + 说明，条目间距 `space-y-3`），标题与文案都没动
- 调整 `src/copreg/components/PlanReportView.tsx`：`pitfalls` 的容器从 `flex flex-col gap-2.5`
  改成单张卡（`p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 space-y-3`，
  圆角/边框/底色沿用原来每张卡的那套），保留外层 `h3` 小标题；顶部段式注释同步
- 说明 「存为 PDF / 打印」那条路径（`proposalReportDoc.ts` 第四部分）本来就是**一个框里逐条列**，
  这次页面版式与导出件口径终于一致了
- 更新 `docs/copreg-steps.md`（第 2 步版式那段）：把「初创期合规避坑竖排卡片」改成「合并在一张卡里」
- 回归：`npm run lint` 跑过；`.mcp-work/verify-diagnose-report.mjs`（只断言这段文案在不在，未改口径）
  与 `shot-proposal-page.mjs` 未跑（本层未跑，等发版前整套回归）

### 第 1 步 · 「AI 财税与合规引擎正在推演」弹框的四段文案对齐第 2 步的四张建议卡
- 调整 用户要求：生成方案弹框里的四段推演文案改成**符合第 2 步那 4 个建议**的说法，
  并且每段标题要**带动词**（像原来「生成 / 解析」那样的动作词）。原四段是从参考实现逐字搬的
  （业务分类与行业经营范围 / 股权治理与新公司法实缴 / 经营场所与税务身份 / 生成报告与服务清单），
  其中第 1、4 段在方案页上**没有对应物**，弹框承诺了下面看不到的东西
- 调整 `src/copreg/components/PlanGeneratingModal.tsx` 的 `GENERATION_STEPS`：标题改成
  **动词前缀 + 方案页 01 区块四张「核心决策」建议卡的标题**（动词按参考实现那种口气：
  推演 / 测算 / 匹配 / 核验，动词后面那半截与卡片标题逐字一致）—— 推演组织形式与股权架构 /
  测算注册资本与出资规划 / 匹配财税身份与发票统筹 / 核验经营场所与住所合规（即 `report.coreDecisions`
  的四个维度，与 `PlanReportView` / `proposalReportDoc` 第二部分同一口径），描述改成那一档在方案页上
  给出的结论口径（股东构成与表决权、认缴额与 5 年实缴、身份比对与开票、地址类型与住所要件）；
  组件顶部注释记下这条**有意偏离参考实现**的理由；动画节奏（每 10 秒一段 + 停在 95%）与版式未动
- 更新 `.mcp-work/verify-generating-modal.page.js`：`genStep1` / `genStep4` 两条探针换成新文案
  （推演组织形式与股权架构 / 核验经营场所与住所合规），脚本没改判定口径
- 更新 `docs/copreg-plan-api.md`（生成需求方案一节的弹框说明）：补上「四段文案对应四张建议卡、
  不承诺方案页看不到的东西」这条口径
- 回归：`npm run lint` 跑过；`verify-generating-modal.mjs` 未跑（本层未跑，等发版前整套回归）
