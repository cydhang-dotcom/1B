# 企业托管线后端接口需求与复用分析

> 2026-12-28 整理。口径：托管线（`serviceType: 'custody'`）上线到真实后端需要哪些接口，
> 哪些能复用注册线现有接口、加什么参数，哪些必须新增。实现现状见 `docs/copreg-custody.md`，
> 注册线接口字段细节见 `docs/copreg-plan-api.md` 与 `src/config/api.ts` 的注释（那是接口形状的权威来源）。

## 0. 结论速览

| 托管线环节 | 需要的能力 | 结论 | 复用方式 / 新增点 |
|---|---|---|---|
| 第 1 步 登记信息落库 | 登记信息跨端留档、服务侧可查 | **复用 + 加参数** | 复用 `open-info` 的 `{busUnionId, var2, savaType}` 信封，var2 装托管 13 字段 JSON；加 `serviceType` 参数；若加短信验证再加 `phoneNumber` 信封 |
| 第 1 步 手机号验证 | 防假号（服务跟进依赖） | **复用（建议加）** | `send_sms` 接口原样（场景号加一个取值）；验证信封与 `PhoneVerifyModal` 组件原样复用 |
| 第 2 步 方案与报价 | 方案内容、价格 | **不需要接口** | 前端 `generateCustodyPlan` 现算；服务端照注册线口径「下单时按单号复核价格」，只需维护托管价目表 |
| 托管建单（委托单号） | 下单 / 查单 / 查看 / 进度都挂在单号上 | **硬缺口：新增或分支** | 注册线单号由 `diagnose-architecture` 顺带返回；托管没有诊断。见 §3.1 两个方案 |
| 第 3 步 支付 | 微信 Native 下单出码 + 轮询查单 | **复用 + 加参数** | `wx-pay/open-acc/pay` / `query/pay` 原样；下单加 `serviceType`（服务端据此走托管价目复核与服务群分流） |
| 第 3 步 签约 | 签署状态落服务端 | **新增（注册线无对应）** | 最小实现：签约保存接口（busUnionId + 协议版本 + 签署时间）；要法律效力则接电子签，另议 |
| 服务侧查看 | 服务人员看托管登记信息 | **复用 + 加响应字段** | `subscribe/{scbUuid}` 原样（含查询码 400 口径）；响应加 `serviceType`，查看页据此分流 |
| 作废 / 进度 | 作废委托、办理进度 | **可后置** | 作废先本地（删 custody_draft）；服务端单状态要不要联动看后端；进度一期继续本地 timeline |

## 1. 现状：托管线今天一个接口都不调

三步全本地：登记信息与方案落 `1b_copreg_app:{appId}:custody_draft`
（`CustodyDraft { info, tier, addons: string[] }`，`src/copreg/custodyPlan.ts`），
支付与签约是设计稿口径的前端模拟（setTimeout）。本文讨论的是**上线接真后端**时的缺口与复用面。

## 2. 注册线现有后端接口盘点（复用面）

| 用途 | 方法 / 路径 | Host | 关键参数 |
|---|---|---|---|
| AI 智能填充 | `POST /api/company-plan/ai-fill` | `VITE_COMPANY_PLAN_HOST`（默认 caa001） | query 腾讯验证码四件套；body `companyDesc` / `bizDesc` |
| 诊断 + 建单 | `POST /api/company-plan/diagnose-architecture` | 同上 | body `formData`(16 字段) + `phoneNumber{mobile, smsCodeId, smsValidCode, shareUserUuid}`；响应 `recordId` 必给（= 委托单号） |
| 修改需求方案 | `POST /api/company-plan/modify-proposal` | 同上 | query 验证码四件套；body `recordId` + `formData` |
| 短信发送 | `GET {SMS_HOST}/v1/sy/sms/send_sms` | `VITE_SMS_HOST`（默认 isp001） | query `mobile` / 验证码四件套 / `type`（场景号，默认 20260311） |
| 支付下单 | `POST {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/pay` | `DOC_HOST` | body `payAmount`(元) + `busUnionId`；★ 金额前端传、服务端按单号复核 |
| 支付查单 | `GET {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/query/pay` | `DOC_HOST` | query `busUnionId`；响应 `status` '1' 已支付 |
| 申报保存 / 提交 | `POST {DOC_HOST}/xcx/yqt-co/subscribe/open-info` | `DOC_HOST` | body `busUnionId` + `var2`(自由 JSON 字符串) + `savaType` 0 草稿 / 1 提交 |
| 经办人读取 | `GET {DOC_HOST}/xcx/yqt-co/subscribe/handler` | `DOC_HOST` | query `busUnionId`；响应 `handName` / `handIdNumber` |
| 服务侧查看 | `GET {DOC_HOST}/xcx/yqt-co/subscribe/{scbUuid}[?code=]` | `DOC_HOST` | 查询码校验 400 + `reasons[]`；申报表在 `openAccApply.var2` |
| 附件上传 | `POST {FILE_UPLOAD_HOST}/zuul/v1/xcx/yqt-co/subscribe/upload/file` | `VITE_FILE_UPLOAD_HOST` | multipart `file`；响应 `fileUuid` / `fileName` |

托管线**用不上**的：ai-fill / 诊断 / 修改方案（托管没有 AI 诊断环节）、handler（注册线委托书章节专用）、
附件上传（托管第 1 步没有附件控件）。腾讯行为验证码（appId 公开值 + 验证码四件套）与短信一样是复用面。

## 3. 逐项分析

### 3.1 托管建单（委托单号）—— 唯一的硬缺口

支付下单 / 查单（`busUnionId`）、服务侧查看（`scbUuid` 关联）、进度都挂在委托单号上。注册线的单号是
`diagnose-architecture` 同一次响应返回的 `recordId`；托管线没有诊断，没人建单。

- **方案 A：`diagnose-architecture` 加分支**。加 `serviceType: 'custody'` 参数：跳过 AI 诊断，
  按托管登记信息直接建委托单，返回 `recordId`；`phoneNumber` 信封与短信验证语义照注册线复用。
  优点：前端零新接口、验证 / 建单口径与注册线完全一致；缺点：托管单号进 company-plan 服务（caa001），
  跨服务边界，且接口名与语义不符。
- **方案 B（倾向）：DOC_HOST subscribe 族新增建单接口**，如 `POST /xcx/yqt-co/subscribe/custody-create`，
  body `{ custodyInfo, tier, addons, phoneNumber?, shareUserUuid }`，返回 `busUnionId`。
  优点：与支付 / 申报 / 查看同服务同族、边界清楚；缺点：多一个接口。
- 两方案的返回值都必须能直接当 `wx-pay` 下单 / 查单的 `busUnionId`（注册线 `recordId` 就是直接这么用的）。
- **否掉的方案 C：前端自造 uuid 当单号** —— 服务端要按 `busUnionId` 复核价格（`src/config/api.ts:11` ★），
  查不到的单号过不了复核，服务侧查看与进度也关联不上。

### 3.2 登记信息落库 —— 复用 `open-info` 的信封

`var2` 是自由 JSON 字符串（服务端不解析结构，申报表只是载荷之一），托管 13 字段
（`CustodyInfoData`：companyName / contactName / contactPhone / contactEmail / contactAddress /
legalRepName / legalRepIdCard / legalRepPhone / bankAccountStatus / taxRegistrationStatus /
taxpayerType / socialSecurityStatus / housingFundStatus）原样装进去即可；
`savaType` 0 草稿 / 1 提交的语义照用。

- 加参数：`serviceType`（服务端与查看页识别托管单）；若加短信验证，加 `phoneNumber` 信封
  （与 `diagnose-architecture` 完全同形，前端 `verification.ts` 的 `PhoneVerification` 原样复用）。
- 连带影响：`copreg-view.html` 读 `openAccApply.var2` 按申报表渲染 —— 托管单的 var2 是登记信息 JSON，
  查看页要按 `serviceType` 分流（前端改；服务端只需在 subscribe 查询响应里回 `serviceType`，见 §3.7）。

### 3.3 方案与报价 —— 不需要接口

托管方案由前端 `generateCustodyPlan(custody, tier, userSelectedAddons?)` 现算
（三档：零申报 600/划线 1200、全年无忧小规模 2500/3600、一般纳税人 3000/4600；
零申报档自选服务 custody-addon-bank 200/400、-tax 100/300、-social 100/300）。
报价口径照注册线：「前端报价、服务端按单号复核价格」。后端只需把这份托管价目表维护在服务端供下单复核；
要存方案快照的话，建单或下单时加 `tier` / `addons` / 明细快照字段即可。

### 3.4 支付 —— 两个接口原样复用

`POST {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/pay`（下单出码）与
`GET {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/query/pay`（轮询查单 + `#paid` 核实）原样复用。

- 下单加参数：`serviceType`（或 productCode）—— 服务端据此走托管价目复核、分流托管服务群；
  金额仍前端传 + 按单号复核（注册线口径不变，含「一次点击只许发一次、失败不自动重试」的去重约定）。
- 查单响应可加 `serviceType` 回显（前端本地存档已分流，非必须）。

### 3.5 签约 —— 注册线无对应，必须新增【已落地：法大大，2026-12-29】

注册线没有签约环节，托管的《企业服务委托单》签署早期是前端模拟（`isAgreementSigned` /
`agreementSignedAt` 落本地主体记录）。当时上线二选一：

- ~~**最小实现（推荐一期）**：签约保存接口，如 `POST {DOC_HOST}/xcx/yqt-co/subscribe/custody-agreement`，
  body `{ busUnionId, agreementVersion, signedAt }`；服务端记签署状态，顶栏徽标 / 支付页读服务端状态。~~
- **要法律效力**：接电子签服务（实名 + 电子签章），属新增第三方对接，不在复用面内。

**后续**：已选电子签路线 —— 法大大线上签署（企业实名 + 甲方签署 + 乙方自动盖章），接口契约见
`copreg-custody-license-sign-api.md`（init/status/回调），前端接线与本地存档口径见
`docs/copreg-custody.md` §3；同日营业执照改为真上传 + 服务端 OCR（bus-license 接口）。

### 3.6 短信验证 —— 复用，建议加

托管登记信息的联系电话 / 法人手机号是服务跟进的唯一抓手（注册线在诊断前验手机号）。
若托管也验：`send_sms` 接口原样（模板不同就给 `type` 场景号加一个取值，`VITE_SMS_SCENE_TYPE` 机制已有）；
验证信封三件套与 `PhoneVerifyModal` / `verification.ts` 原样复用；腾讯行为验证码四件套同形复用。
现状（2026-12-28 更新）：托管第 1 步「生成托管方案与报价」已接 PhoneVerifyModal 前端闸门
（主体已有电话不弹框，与注册线「有单号不弹框」判据同构）；验证凭据尚未交给业务接口比对 ——
服务端比对等后端 phoneNumber 信封（§4 第 2 条）；发短信仍走现有场景号。

### 3.7 服务侧查看 —— 复用 + 响应加字段

`GET {DOC_HOST}/xcx/yqt-co/subscribe/{scbUuid}[?code=]` 原样复用（查询码校验、400 + `reasons[]` 口径不变，
前端 `onceGate` / `snapshotStore` 那套读口径也照用）。响应加 `serviceType`：注册单渲染 `var2` 申报表，
托管单渲染登记信息 + 方案摘要。一期若不让查看页支持托管单，服务端可以不改（前端分流先不开）。

### 3.8 作废与进度 —— 可后置

作废：现状本地（删 `custody_draft` + 移出主体列表）。单号建到服务端后，服务端委托状态要不要联动作废
（如加 `savaType=2` 或独立作废动作）看后端排期；一期本地作废不阻塞上线。
进度：托管的「支付 → 签约 → 承接」进度一期继续本地 timeline；要真实进度再加查单响应字段或新接口。

## 4. 给后端的最小改动清单

> 具体实现规格（方法 / 路径 / 字段表 / 示例 / var2 信封）见 `docs/copreg-custody-api-spec.md`。

1. **托管建单**（新增或 `diagnose-architecture` 加分支）→ 返回 `busUnionId` / `recordId`（支付 / 查看 / 进度的前提）。
2. **`open-info` 加 `serviceType` 参数**（或新增托管登记保存接口）：var2 装托管 13 字段信封；加验证则带 `phoneNumber`。
3. **`wx-pay` 下单加 `serviceType` 参数**（价目复核分流 + 服务群分流）；查单不变或回显 `serviceType`。
4. **签约保存**（新增，最小三字段）；要法律效力另接电子签。
5. **subscribe 查询响应加 `serviceType` 字段**（查看页分流）。
6. （可选）短信场景号加托管模板取值。

不需要动：ai-fill / 诊断 / 修改方案（托管无 AI 环节）、handler、附件上传、腾讯验证码服务本身。

## 5. 待后端确认

- 托管建单归哪个服务（company-plan caa001 还是 DOC_HOST yqt-co 族）？两个服务都要能解析同一个 `busUnionId`
  （注册线 `recordId` 已经跨服务用在 wx-pay 上，先例有）。
- 托管要不要短信验证（决定 `phoneNumber` 信封与场景号加不加）。
- 签约要不要电子签法律效力。
- 托管价目复核口径确认：价目表服务端维护、前端传金额 + 服务端按单号复核（注册线同口径）。
- 服务侧查看页一期是否支持托管单。
