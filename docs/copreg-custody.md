# 企业托管线（custody）实现说明

> 2026-12 新增，按设计稿 `/Users/yjj/github-repo/copreg` 的托管组件对齐；2026-12-28 起按
> `docs/copreg-custody-api-spec.md` 接入后端接口（建单 / 申报资料 / 扫码支付），2026-12-29 起营业执照
> 真上传 + 服务端 OCR 与《企业服务委托单》法大大线上签署按 `copreg-custody-license-sign-api.md` 接入。
> 这条线与注册线（registration）并行，注册线的 UI、流程、真实支付一行未动。变更记录见 `git-change.md` 的「企业托管」条。

## 1. 定位与流程

- 入口：顶栏（TopNavbar）右侧独立按钮「新增企业」→ 类型选择弹窗选「企业托管」卡片 → 建
  `serviceType: 'custody'` 的主体（2026-12-25 用户要求与设计稿一致；早先「下拉底部第二个按钮、
  不做弹窗」的偏离方案已撤）。
- 三步流转（同页，复用注册线的步骤路由与解锁规则）：
  1. `survey` → `CustodyInfoStep`（托管信息登记：企业名称 / 联系人 / 纳税人类型 / 银行开户 /
     税务报道 / 社保公积金 / 法人信息等）；
  2. `proposal` → `CustodyProposalStep`（三档托管套餐 + 零申报档自选服务）；
  3. `payment` → `AgreementAndPaymentStep` 的托管分支（协议签署走法大大 init/status 接口 + 微信扫码
     真实出码 / 银行对公登记口径，见 §3）。支付页托管分支内部是四步清单（设计稿 17765b3）：
     ① 支付托管服务费 → ② 上传营业执照 → ③ 签署《企业服务委托单》 → ④ 官方渠道核验与托管建档；
     顶栏状态徽标相应三档：`已支付 · 待传执照` → `已传执照 · 待签约` → `已签约 · 托管中`；
     签约中另有子态 `甲方已签署 · 乙方自动盖章中`（法大大 status='20'，组件每 5 秒轮询）。
- 第 1 步提交闸门：「生成托管方案与报价」先过手机号验证闸门 —— 判据与注册线同口径「本地已有单号就
  不弹框」（注册线 modifyRecordId，SurveyStep.tsx:275-281；托管线 = custody_draft 里的 custody-create
  单号 busUnionId，2026-12-28 接线时从 order.contactPhone 改过来）：有单号直接生成（改方案路径），
  没单号弹 PhoneVerifyModal（原样复用，预填同 suggestedContactPhone 口径）。
  验证凭据（smsCodeId / smsValidCode）随首次建单上送 custody-create 的 phoneNumber 信封（规格 §2.1），
  服务端比对由后端做（规格 §5.7 定是否强制）；发短信仍走现有场景号（规格 §2.7）。
- **没有第 5 步「申报资料填报」**：那是注册线的；深链 `?open=fill-details` 对托管主体不生效（App.tsx 门控）。

## 2. 数据与存档

接口契约见 `docs/copreg-custody-api-spec.md`（2026-12-28 已按它接线，前端封装在 `src/copreg/custodyApi.ts`）：

- ① 建单 `POST {DOC_HOST}/xcx/yqt-co/subscribe/custody-create` → `{busUnionId, scbUuid}`（2026-12-29 起
  scbUuid 也回传）：首次提交（draft 无单号）时调，验证凭据走 phoneNumber 信封（规格 §2.1）；
  失败留在第 1 步、不落存档不前进。busUnionId 硬校验（空抛错），scbUuid 软解析（缺省空串）。
- ② 申报资料 `POST subscribe/open-info`（报文加 `serviceType: 'custody'`）：建单成功后调，var2 = 托管信封
  （serviceType / custodyInfo / plan 快照 / agreement），改方案重发同一单号；agreement 恒为 null ——
  签约状态走③单写防双写（规格 §5.4 待后端确认）。
- ③ 上传营业执照 `POST {站点根}/zuul/v1/subscribe/custody/bus-license`（multipart：file jpg/png ≤10MB +
  scbUuid；走 zuul 上传网关、host=FILE_UPLOAD_HOST，同申报资料附件上传，2026-12-29 改）
  → `{fileUuid, serverFileName, ocr{九字段}}`（接口文档 §一）：见 §3。
- ④ 法大大签约 `POST subscribe/custody-agreement/init`（幂等，body `{scbUuid}`）与
  `GET subscribe/custody-agreement/status?scbUuid=`（2026-12-29 新增，接口文档 §二/§三）：见 §3。
  旧的 `POST subscribe/custody-agreement` 本地假签约口径（规格 §2.5）已废弃删除。

本地存档（与注册线同一套 localStorage 口径）：

| 数据 | 位置 | 说明 |
|---|---|---|
| 主体列表 | 与注册线同一份（applications.ts，`APPLICATIONS_KEY` 合并写） | `serviceType: 'registration' \| 'custody'`；`isAgreementSigned` / `agreementSignedAt` / `businessLicense` / `custodySign` 仅托管线用；`businessLicense = CustodyLicenseFile { fileName, fileSize, uploadedAt, previewUrl?, fileUuid?, ocr? }`（fileUuid/ocr 服务端回填），`custodySign = CustodySignState { status, statusName?, signInfoUuid?, contractNo?, signedAt?, viewUrl?, downloadUrl? }`（法大大状态快照，authUrl/signUrl 一次性链接**不落盘**） |
| 登记信息 + 方案 + 托管单号 | `1b_copreg_app:{id}:custody_draft`（custodyPlan.ts） | `CustodyDraft { info: CustodyInfoData; tier: CustodyTier; addons: string[]; busUnionId?: string; scbUuid?: string }`；addons 存 **id 字符串**（注册线 PlanForm.addons 是对象数组，别混）；busUnionId = custody-create 返回的托管单号，open-info / 扫码下单查单挂在它上；**scbUuid = 开户单 uuid，上传执照与法大大签约认它**（接口文档口径），2026-12-29 起随 custody-create 响应落盘 |
| 订单摘要 | 主体记录的 `order` | 支付完成走 `onPaymentSuccess(order)` 写回（与注册线同口径：顶栏徽标 / 作废入口读它） |

- 方案引擎 `generateCustodyPlan(custody, tier = 'custody_worry_free_small', userSelectedAddons?)`：
  - 三档：零申报 `custody_zero` / 全年无忧小规模 `custody_worry_free_small` / 全年无忧一般纳税人 `custody_worry_free_general`；
  - 只有零申报档有自选服务（`CUSTODY_ASSIST_ADDONS` 的 id 白名单）；`getAutoCustodyAddons(custody)` 按登记信息自动勾选；
  - 档位口径（与设计稿一致）：上一份方案已是零申报档就保持；否则按纳税人身份定全年无忧档（一般纳税人 → general）。
- 刷新 / 切主体时 `runtimeFromApplication` 按 `custody_draft` 现算（托管线没有问卷 / 诊断 / 委托单存档）。

## 3. 支付与签约（2026-12-28 接口接线后）

- 扫码支付：真实微信 Native（规格 §2.3/§2.4）——下单报文带 `serviceType: 'custody'`（服务端据此走
  托管价目复核与服务群分流），二维码真实渲染（PayQrCode）+ 倒计时 + 轮询查单 + 重新出码，与注册线
  同一 `useWechatNativePay` 实例；查单确认已支付才标 paid（`onPaymentSuccess(order)` 写回主体记录）。
  设计稿的微信/支付宝渠道切换器与假二维码已移除（2026-12-28 用户拍板：真实接口只有微信 Native）。
- 银行对公转账：保留页签，确认后**不标已支付**（2026-12-28 用户拍板）——规格没有对公核账接口，
  点「我已完成银行转账，提交核账」只登记 `paymentMethod: 'bank'`、订单保持 pending，
  toast「已登记银行对公转账信息，财务核账到账后服务即启动；可先上传营业执照，《企业服务委托单》可继续签署」
  （设计稿 17765b3 的 toast 以已支付为前提，本项目按核账口径改写并保留执照引导）；核账到账后由后端置为已支付。
- 上传营业执照（设计稿 17765b3，托管清单第 2 步；2026-12-29 移植，同日接真上传 + OCR）：
  - **真上传 + 服务端 OCR**（接口文档 §一）：弹窗选图/拖拽仅收 JPG/PNG ≤10MB（PDF/WEBP 服务端不收），
    图片压缩到 dataURL ≤360000 字符才存 `previewUrl`（主体列表是一个 localStorage 键，防挤爆配额）；
    确认后组件把真实 `File` + 本地拼的 draft 经 `onUploadBusinessLicense` 交给 App →
    `uploadCustodyBusLicense` multipart（file + scbUuid，60s 超时）→ 成功把 `{...draft, fileUuid, ocr}`
    写主体记录 `businessLicense` 随合并写落盘，刷新 / 切主体都还在；已上传后可「查看/重新上传」
    （重开弹窗回填已有 ocr 展示）。上传在途按钮置「上传识别中…」并禁改文件；失败弹窗不关、
    展示接口中文原因（OCR 不清晰 / 信用代码校验位不过等）；成功后 OCR 九字段在弹窗内展示供核对，
    「完成」按钮收口（本次真上传过才 toast，纯查看静默关）。
  - **上传不要求已支付**（照设计稿）：未支付时清单第 2 步显示「待支付后上传」但按钮可点（浅绿描边样式），
    toast 提示先完成付款；已支付未签约 → 「营业执照上传成功！请继续完成第 3 步《企业服务委托单》签署」。
  - 设计稿弹窗里的「使用示例营业执照」demo 按钮（`btn-use-sample-license`）已按用户要求删除（2026-12-29），
    只保留清晰度指引文案；与登记页删「填入示例」是同一口径：demo 填假数据不上线。
  - 第 3 步签约、第 4 步官方核验建档的门槛随之后移：签约按钮实色要 `isPaid && hasLicense`；
    核验建档 `allCustodyPrereqsDone = isPaid && hasLicense && isAgreementSigned` 才转「进行中」。
  - draft 里没有 scbUuid（2026-12-29 之前的旧存档）时抛「缺少托管单号，请返回第 1 步重新生成方案后再上传营业执照」。
- 签约（2026-12-29 起接法大大，接口文档 §二/§三/§四；旧的 `custody-agreement` 本地假签约已删）：
  - 协议 modal 的托管内容是九节《企业服务委托单》；勾选「我已确认…」点「确认并签署服务协议」后
    `onSignAgreement()` → App `handleSignAgreement` 走 `custody-agreement/init`（body `{scbUuid}`，幂等），
    响应按 `custodySignFlowOf` 分流：`signed`（status='30'）→ 标已签 + toast；`party-b`（'20' 乙方自动签中）→
    关弹窗 toast「稍后查看」；`auth`/`sign` → App **新窗口**打开法大大一次性 H5（实名地址 / 甲方签署地址，
    链接不落盘；被弹窗拦截则退回同页跳转，口径同 `openFillDetailsInNewTab`）；`failed`（'40'/'50'）→ 弹窗提示可重新发起。
  - 状态恢复：组件挂载 + 窗口 `focus` 各查一次 `custody-agreement/status`（法大大回跳后恢复）；
    status='20' 时每 5 秒轮询，签完自动停；未支付或已签署不查。协议弹窗 footer 按状态分四支：
    已签（含查看/下载合同链接，读 `custodySign.viewUrl/downloadUrl`）/ 乙方盖章中（刷新状态按钮）/
    40/50（重新发起签署）/ 默认（勾选 + 确认并签署）。失败展示中文原因、弹窗不关、不标已签。
  - `isAgreementSigned` 仅在服务端 status='30'/signed=true 时置真；`agreementSignedAt` 用服务端 signedAt
    转本地时区串。状态快照存主体记录 `custodySign`（authUrl/signUrl 一次性、不落盘）。
  - draft 里没有 scbUuid（接线前的旧存档）时提示返回第 1 步重新生成方案，不做本地假签。
- 作废：`handleDiscardApplication`（入口：顶栏 / 托管两步页 / 支付页 hero）会同时删 `custody_draft`；
  已支付不能作废（注册线规则同样适用）。

## 4. 组件对照（设计稿 → 本项目）

| 设计稿 | 本项目 | 差异 |
|---|---|---|
| `src/components/CustodyInfoStep.tsx` | `src/copreg/components/CustodyInfoStep.tsx` | 仅 import `../data/mockData` → `../custodyPlan` |
| `src/components/CustodyProposalStep.tsx` | `src/copreg/components/CustodyProposalStep.tsx` | 同上 |
| `src/data/mockData.ts` 托管段 | `src/copreg/custodyPlan.ts` | 本项目另加了 custody_draft 存档读写（设计稿没有这部分） |
| `src/components/AgreementAndPaymentStep.tsx` 托管分支 | `src/copreg/components/AgreementAndPaymentStep.tsx` 的 isCustody 分支 | 扫码改真实微信 Native、对公改登记口径（§3）；上传营业执照步骤（设计稿 17765b3）已移植并升级为真上传 + OCR 展示、toast 按本项目口径适配（§3）；协议弹窗 footer 按法大大状态分四支（§3）；支付完成回调仍是本地契约 `onPaymentSuccess(order)`；注册线清单事项不移植（本地 2026-10 有意删减过） |

## 5. 自检口径

- `npx tsc --noEmit`：0 错误（2026-12-29 执照真上传 + 法大大签约接线后复跑）。
- `npm run check:entry`：83 项通过（2026-12-28 接口接线后复跑；2026-12-29 改动未复跑，等发版前整套回归）。
- 托管专属的 check / 真机 verify 脚本未建：等用户实测把口径定下来再补（AGENTS.md §3：自检脚本按需跑、按需补）。
