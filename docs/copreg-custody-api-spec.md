# 企业托管线后端接口规格（推荐改法）

> 2026-12-28 整理。「为什么这么改」的复用分析见 `docs/copreg-custody-api.md`；本文是**给后端的实现规格**：
> 每个要改 / 要新增的接口给出方法、路径、host、请求与响应字段（【新增】标记）、前端调用时机与示例。
> 字段枚举值以 `src/copreg/types.ts` 为准、原样存字符串；host 与环境变量以 `src/config/api.ts` 为准。
> 信封与错误约定沿用 subscribe / wx-pay 族现状（如订阅查询的查询码 400 + `reasons[]`）；本文没写的由后端定、前端适配。

## 1. 调用时序总览

```
托管第 1 步提交（手机号验证闸门通过后）
  → ① POST subscribe/custody-create        建委托单，拿 busUnionId
  → ② POST subscribe/open-info             存登记信息 + 方案快照（var2 托管信封，savaType=1）
支付页（托管分支；模拟支付接真支付）
  → ③ POST wx-pay/open-acc/pay             下单出码（serviceType=custody【新增参数】）
  → ④ GET  wx-pay/open-acc/query/pay       轮询查单（请求不变，响应回显 serviceType【新增】）
签约
  → ⑤ 法大大线上签署（2026-12-29 起取代本条）：init/status 见 copreg-custody-license-sign-api.md
服务侧查看
  → ⑥ GET  subscribe/{scbUuid}[?code=]     请求不变，响应加 serviceType【新增】
手机号验证（发短信那一步）
  → ⑦ GET  {SMS_HOST}/v1/sy/sms/send_sms   不变；托管场景号取值【可选】
```

**前端现状**：①②③④ 已接线（2026-12-28）；签约已升级为法大大线上签署（2026-12-29，接口文档
`copreg-custody-license-sign-api.md`，§2.5 作废）；⑦ 手机号验证闸门仍走注册线现有场景号。
前端调用点在 `App.tsx`（handleCustodyInfoSubmit / handleUploadBusinessLicense / handleSignAgreement /
refreshCustodySignStatus）与 `AgreementAndPaymentStep.tsx` 托管分支。

## 2. 逐接口规格

### 2.1 托管建单【新增接口】

`POST {DOC_HOST}/xcx/yqt-co/subscribe/custody-create`

- **时机**：托管第 1 步「生成托管方案与报价」手机号验证闸门通过后、落本地存档之前。
- **为什么**：注册线的委托单号是 `diagnose-architecture` 同一次响应返回的 `recordId`；托管没有诊断环节、没人建单，
  而支付下单 / 查单、服务侧查看、进度全挂在单号上（分析文档 §3.1）。备选方案（给 diagnose 加
  `serviceType=custody` 分支）的取舍见分析文档，本规格按 subscribe 族新增接口写。
- **请求体**：

| 字段 | 类型 | 必填 | 说明 | 前端来源 |
|---|---|---|---|---|
| `custodyInfo` | object | 是 | 登记信息 13 字段，见 §3.1 | CustodyInfoStep 表单（`CustodyInfoData`） |
| `tier` | string | 是 | `custody_zero` \| `custody_worry_free_small` \| `custody_worry_free_general` | 方案选中档位 |
| `addons` | string[] | 否 | 自选服务 id（仅零申报档有）：`custody-addon-bank` / `custody-addon-tax` / `custody-addon-social` | 方案勾选加购的 id |
| `phoneNumber` | object | 否 | 验证信封 `{mobile, smsCodeId, smsValidCode}`，与 diagnose-architecture 完全同形；服务端按 `smsCodeId` 比对 `smsValidCode` | PhoneVerifyModal 验证通过交出的一组凭据 |
| `shareUserUuid` | string | 否 | 链接上的分享人；归属口径照注册线：建单那一刻定死 | URL |

- **响应**：`{ "busUnionId": "..." }`（委托单号，之后作为 ③④⑤ 的 `busUnionId`、⑥ 的 `scbUuid`）；建议带 `createdAt`。
- **错误**：验证不过（`phoneNumber` 比对失败）返回 4xx + 中文原因，前端显示在验证弹框里留在原页；
  建单失败返回非 2xx + 中文原因，前端提示后留在登记页。**v1 可以不带 `phoneNumber`**（前端闸门暂不送服务端比对，
  见分析文档 §3.6）——要不要强制，后端定（§5）。
- **约束**：`busUnionId` 必须能被 wx-pay 族解析（先例：注册线 `recordId` 已跨服务用在 wx-pay 上）。

### 2.2 登记信息与方案保存【现有接口加参数】

`POST {DOC_HOST}/xcx/yqt-co/subscribe/open-info`（现有 `{busUnionId, var2, savaType}` 信封复用）

- **body 新增**：`serviceType: 'custody'`【新增】——服务端与查看页识别托管单；缺省按 `'registration'` 走老逻辑不变。
- **`var2`**：JSON 字符串，托管单信封见 §3.2；服务端不解析结构、原样存（申报表只是载荷之一的现状口径不变）。
- **`savaType`**：托管 v1 在生成时调 `1`（提交）；要不要 `0`（草稿）取决于是否提供「填一半存草稿」，后端定（§5）。
- **时机**：① 建单成功后紧接着同一次提交动作；改方案重新生成时带同一 `busUnionId` 重发。

### 2.3 支付下单【现有接口加参数】

`POST {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/pay`

- **现有参数不变**：`payAmount`（元）、`busUnionId`。
- **新增**：`serviceType: 'custody'`【新增】——服务端据此走托管价目复核与托管服务群分流。
- **复核价目**（`custodyPlan.ts` 同源，服务端维护一份供复核）：零申报 600（划线 1200）、全年无忧小规模 2500（3600）、
  一般纳税人 3000（4600）；零申报档自选 `custody-addon-bank` 200（400）、`-tax` 100（300）、`-social` 100（300）。
- **口径不变**：金额前端传、服务端按单号复核；一次点击只许发一次下单、失败不自动重试（注册线去重约定）。
- **响应不变**（`outTradeNo` / `codeUrl` 等按现有）。

### 2.4 支付查单【现有接口，响应回显】

`GET {DOC_HOST}/xcx/yqt-co/wx-pay/open-acc/query/pay?busUnionId=...`

- 请求不变；响应加 `serviceType` 回显【新增，可选】（前端本地存档已分流，回显主要供排查）。
- `status` 口径不变（`'1'` 已支付）。

### 2.5 签约保存【已作废，2026-12-29】

> 本条的本地假签约口径已被法大大线上签署取代（`copreg-custody-license-sign-api.md`：
> `POST subscribe/custody-agreement/init` 幂等发起 + `GET subscribe/custody-agreement/status` 查询，
> 前置校验要求已支付、执照已上传且 OCR 落库）。前端旧封装 `signCustodyAgreement` 与
> `VITE_CUSTODY_AGREEMENT_PATH` 已删除。以下内容仅存档：

~~`POST {DOC_HOST}/xcx/yqt-co/subscribe/custody-agreement`~~

- ~~**时机**：托管支付页「确认并签署服务协议」之后。~~
- ~~**请求**：`{ busUnionId, agreementVersion, signedAt }`。~~
- ~~**响应**：`{ signed: true, signedAt }`；**幂等**。~~
- ~~**范围外**：要法律效力的电子签是另一个第三方对接。~~ ← 现已落地（法大大）。

### 2.6 服务侧查看【现有接口，响应加字段】

`GET {DOC_HOST}/xcx/yqt-co/subscribe/{scbUuid}[?code=]`

- 请求不变；查询码校验与 400 + `reasons[]` 口径不变。
- **响应新增**：`serviceType: 'registration' | 'custody'`【新增】——查看页 `copreg-view.html` 据此分流：
  注册单渲染 `var2` 申报表（现状），托管单渲染 §3.2 信封（登记信息 + 方案摘要）。
- v1 可以让查看页暂不支持托管单：后端只要回 `serviceType`，前端分流后开。

### 2.7 短信【现有接口，场景号可选】

`GET {SMS_HOST}/v1/sy/sms/send_sms` 不变；托管若用独立短信模板，给 `type` 场景号加一个取值
（前端 `VITE_SMS_SCENE_TYPE` 配置机制已有）；当前复用注册线场景号。

## 3. var2 托管信封定义

### 3.1 `custodyInfo`（13 字段；枚举以 `src/copreg/types.ts` 为准，原样存字符串）

| 字段 | 类型 / 枚举 | 说明 |
|---|---|---|
| `companyName` | string | 企业名称 |
| `contactName` | string | 联系人姓名 |
| `contactPhone` | string | 联系电话（11 位手机号） |
| `contactEmail` | string | 联系邮箱（可空串） |
| `contactAddress` | string | 联系地址 |
| `legalRepName` | string | 法人姓名 |
| `legalRepIdCard` | string | 法人身份证号 |
| `legalRepPhone` | string | 法人手机号 |
| `bankAccountStatus` | `已完成` \| `未完成，需协助办理` \| `未完成，自行办理` \| `''` | 银行基本户 |
| `taxRegistrationStatus` | 同 `AssistStatus3` \| `''` | 税务登记 |
| `taxpayerType` | `小规模纳税人` \| `一般纳税人` \| `尚未确认` \| `''` | 纳税人身份 |
| `socialSecurityStatus` | `AssistStatus4`（多一个 `暂不需要`）\| `''` | 社保 |
| `housingFundStatus` | 同 `AssistStatus4` \| `''` | 公积金 |

### 3.2 `open-info` 的 `var2` 托管单信封

```json
{
  "serviceType": "custody",
  "custodyInfo": { "...": "§3.1 的 13 字段" },
  "plan": {
    "tier": "custody_zero",
    "tierName": "零申报托管",
    "items": [
      { "id": "custody-addon-bank", "name": "银行基本户开户协助", "price": 200, "originalPrice": 400 }
    ],
    "finalPrice": 600,
    "originalPrice": 1200
  },
  "agreement": { "version": "v1", "signedAt": "2026-12-28T10:00:00+08:00", "signed": true }
}
```

- `plan` 是前端 `generateCustodyPlan` 返回的 `RegistrationPlan` 序列化快照（来源 `src/copreg/custodyPlan.ts`），
  服务端原样存、不解析；`items` 的 id 含零申报档自选服务 id。
- `agreement` 与 ⑤ 的关系二选一（var2 回写 vs ⑤ 单写），避免双写不一致——后端定（§5）。

## 4. 兼容与回滚

- `serviceType` 缺省 `'registration'`：diagnose / 申报 / wx-pay 的老调用行为一行不变；新增参数都是可选追加。
- 新接口全部在 subscribe 族新增端点、不动老路径；回滚 = 前端停传新参数、停调新接口，数据无迁移成本。

## 5. 待后端确认

1. 建单归属：subscribe 族新增 `custody-create`（本规格推荐）还是 `diagnose-architecture` 加分支。
2. 各新接口的错误码 / `reasons[]` 结构按族内约定，请给具体取值（前端中文原因原样展示）。
3. `signedAt` 信不信前端时钟。
4. `agreement` 写 var2 还是 ⑤ 单写（避免双写）。
5. 托管短信模板与场景号取值。
6. 托管价目复核不一致时的处理口径（注册线现状如何，后端补）。
7. 托管要不要 `savaType=0` 草稿；① 要不要强制 `phoneNumber` 服务端比对。
