# 企业托管线（custody）实现说明

> 2026-12 新增，按设计稿 `/Users/yjj/github-repo/copreg` 的托管组件对齐。这条线与注册线（registration）并行，
> 注册线的 UI、流程、真实支付一行未动。变更记录见 `git-change.md` 的「企业托管」条。

## 1. 定位与流程

- 入口：顶栏（TopNavbar）右侧独立按钮「新增企业」→ 类型选择弹窗选「企业托管」卡片 → 建
  `serviceType: 'custody'` 的主体（2026-12-25 用户要求与设计稿一致；早先「下拉底部第二个按钮、
  不做弹窗」的偏离方案已撤）。
- 三步流转（同页，复用注册线的步骤路由与解锁规则）：
  1. `survey` → `CustodyInfoStep`（托管信息登记：企业名称 / 联系人 / 纳税人类型 / 银行开户 /
     税务报道 / 社保公积金 / 法人信息等）；
  2. `proposal` → `CustodyProposalStep`（三档托管套餐 + 零申报档自选服务）；
  3. `payment` → `AgreementAndPaymentStep` 的托管分支（协议签署 + 支付，前端模拟口径）。
- 第 1 步提交闸门（2026-12-28 加）：「生成托管方案与报价」先过手机号验证闸门 —— 注册线的判据是
  「本地已有委托单号（modifyRecordId）就不弹框」（SurveyStep.tsx:275-281）；托管线没有后端单号，
  等价的本地标记 = 主体已有联系电话（order.contactPhone，第一次验证生成时写入）：有电话直接生成，
  没电话弹 PhoneVerifyModal（原样复用，预填同 suggestedContactPhone 口径）。
  **注意**：验证凭据（smsCodeId / smsValidCode）目前只过前端闸门 —— 前端只校验格式（PhoneVerifyModal.tsx:11），
  服务端比对要等业务接口的 phoneNumber 信封（docs/copreg-custody-api.md §3.6）；发短信仍走现有场景号。
- **没有第 5 步「申报资料填报」**：那是注册线的；深链 `?open=fill-details` 对托管主体不生效（App.tsx 门控）。

## 2. 数据与存档（无后端）

托管线没有任何后端接口（设计稿是参考实现，mock 口径）：

| 数据 | 位置 | 说明 |
|---|---|---|
| 主体列表 | 与注册线同一份（applications.ts，`APPLICATIONS_KEY` 合并写） | `serviceType: 'registration' \| 'custody'`；`isAgreementSigned` / `agreementSignedAt` 仅托管线用 |
| 登记信息 + 方案 | `1b_copreg_app:{id}:custody_draft`（custodyPlan.ts） | `CustodyDraft { info: CustodyInfoData; tier: CustodyTier; addons: string[] }`；addons 存 **id 字符串**（注册线 PlanForm.addons 是对象数组，别混） |
| 订单摘要 | 主体记录的 `order` | 支付完成走 `onPaymentSuccess(order)` 写回（与注册线同口径：顶栏徽标 / 作废入口读它） |

- 方案引擎 `generateCustodyPlan(custody, tier = 'custody_worry_free_small', userSelectedAddons?)`：
  - 三档：零申报 `custody_zero` / 全年无忧小规模 `custody_worry_free_small` / 全年无忧一般纳税人 `custody_worry_free_general`；
  - 只有零申报档有自选服务（`CUSTODY_ASSIST_ADDONS` 的 id 白名单）；`getAutoCustodyAddons(custody)` 按登记信息自动勾选；
  - 档位口径（与设计稿一致）：上一份方案已是零申报档就保持；否则按纳税人身份定全年无忧档（一般纳税人 → general）。
- 刷新 / 切主体时 `runtimeFromApplication` 按 `custody_draft` 现算（托管线没有问卷 / 诊断 / 委托单存档）。

## 3. 支付与签约（前端模拟）

- 支付 modal（扫码 / 银行对公双 tab）：setTimeout 模拟完成（扫码 2s / 转账登记 1s）；
  完成时构造 `updatedOrder` 走 `onPaymentSuccess(order)` —— **注册线的真实微信 Native 支付
  （下单出码 + 二维码渲染 + 轮询查单）不受一行影响**。
- 签约：协议 modal 的托管内容是九节《企业服务委托单》；勾选「我已确认…」点「确认并签署服务协议」后
  `onSignAgreement()` 把 `isAgreementSigned: true` + `agreementSignedAt` 写进主体记录；顶栏徽标变「已签约 · 托管中」。
- 作废：`handleDiscardApplication`（入口：顶栏 / 托管两步页 / 支付页 hero）会同时删 `custody_draft`；
  已支付不能作废（注册线规则同样适用）。

## 4. 组件对照（设计稿 → 本项目）

| 设计稿 | 本项目 | 差异 |
|---|---|---|
| `src/components/CustodyInfoStep.tsx` | `src/copreg/components/CustodyInfoStep.tsx` | 仅 import `../data/mockData` → `../custodyPlan` |
| `src/components/CustodyProposalStep.tsx` | `src/copreg/components/CustodyProposalStep.tsx` | 同上 |
| `src/data/mockData.ts` 托管段 | `src/copreg/custodyPlan.ts` | 本项目另加了 custody_draft 存档读写（设计稿没有这部分） |
| `src/components/AgreementAndPaymentStep.tsx` 托管分支 | `src/copreg/components/AgreementAndPaymentStep.tsx` 的 isCustody 分支 | 支付完成回调改本地契约 `onPaymentSuccess(order)`；注册线清单事项不移植（本地 2026-10 有意删减过） |

## 5. 自检口径

- `npx tsc --noEmit`：0 错误（2026-12-25）。
- `npm run check:entry`：83 项通过（App 树渲染不受托管接线影响）。
- 托管专属的 check / 真机 verify 脚本未建：等用户实测把口径定下来再补（AGENTS.md §3：自检脚本按需跑、按需补）。
