/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SurveyData {
  coreNeeds: string[];
  companyDesc: string;
  bizDesc: string;
  scope: string[];
  license: string[];
  sensitive: string[];
  invoiceReq: string;
  monthlyAmount: string;
  revenue: string[];
  revenueOther: string;
  shareholderType: string[];
  shareholderCount: string;
  capitalRec: string;
  capitalAmount: string;
  regAddress: string;
  officeSpace: string;
}

export interface QuotationItem {
  id: string;
  name: string;
  desc: string;
  price: number;
  originalPrice: number;
  isGift?: boolean;
  isFree?: boolean;
  tag?: string;
}

/**
 * 服务线：'registration' 企业设立（注册线，缺省）/ 'custody' 企业托管（托管线）。
 * 托管线是 2026-12 从设计稿对齐过来的存续企业财税托管服务，与注册线共用同一套
 * 主体列表 / 步骤路由 / 支付页骨架，但方案与报价独立（见 custodyPlan.ts）。
 */
export type EnterpriseServiceType = 'registration' | 'custody';

/** 托管登记信息里「银行基本户 / 税务登记」这类事项的三态 */
export type AssistStatus3 = '已完成' | '未完成，需协助办理' | '未完成，自行办理';
/** 社保 / 公积金这类事项的四态：比三态多一个「暂不需要」 */
export type AssistStatus4 = '已完成' | '未完成，需协助办理' | '未完成，自行办理' | '暂不需要';
/** 托管登记的纳税人身份三态 */
export type CustodyTaxType = '小规模纳税人' | '一般纳税人' | '尚未确认';

/** 托管线第 1 步的登记信息（13 个字段）；坏存档由 custodyPlan.ts 的 custodyInfoOf 收成空串 */
export interface CustodyInfoData {
  companyName: string;
  contactName: string;
  contactPhone: string;
contactEmail: string;
  contactAddress: string;
  legalRepName: string;
  legalRepIdCard: string;
  legalRepPhone: string;
  bankAccountStatus: AssistStatus3 | '';
  taxRegistrationStatus: AssistStatus3 | '';
  taxpayerType: CustodyTaxType | '';
  socialSecurityStatus: AssistStatus4 | '';
  housingFundStatus: AssistStatus4 | '';
}

/** 营业执照经服务端 OCR 识别出的工商信息（接口文档 §一 CustodyBusLicenseDto）；字段全为字符串，识别不到为空串 */
export interface CustodyLicenseOcr {
  /** 企业名称 */
  companyName: string;
  /** 统一社会信用代码（18 位，已过 GB 32100 校验位） */
  creditCode: string;
  /** 公司类型（如：有限责任公司(自然人投资或控股)） */
  companyType: string;
  /** 法定代表人姓名 */
  legalRepName: string;
  /** 注册地址 */
  regAddress: string;
  /** 成立日期 yyyy-MM-dd */
  establishDate: string;
  /** 营业期限截止日期 yyyy-MM-dd；长期为「长期」 */
  validPeriod: string;
  /** 注册资本 */
  capital: string;
  /** 经营范围 */
  business: string;
}

/** 企业托管「上传营业执照」步骤上传的执照文件（设计稿 17765b3）；存档进主体记录 */
export interface CustodyLicenseFile {
  /** 用户本地文件名（展示用）；服务端保存名为 {fileUuid}.{扩展名}，走 fileUuid 字段另存 */
  fileName: string;
  fileSize: string;
  uploadedAt: string;
  /** 本地预览 dataURL（AgreementAndPaymentStep 截断到 360000 字符防溢出） */
  previewUrl?: string;
  /** 服务端上传接口返回的文件编号（落库 BUS_LICENSE_FILE；法大大实名的 credit_image_path 来源） */
  fileUuid?: string;
  /** OCR 识别出的工商信息；上传 + 识别成功时才有 */
  ocr?: CustodyLicenseOcr;
}

/**
 * 法大大签约状态存档（仅托管线）。服务端 custody-agreement/status 接口才是权威，
 * 这份是最近一次 init/查询的快照，供刷新后渲染清单与顶栏徽标；
 * authUrl/signUrl 是一次性 H5 链接、不落盘，需要时重新调接口取。
 */
export interface CustodySignState {
  /** '0' 未发起 | '10' 待实名/待签署 | '20' 待乙方签署 | '30' 已完成 | '40' 签署失败 | '50' 已作废 */
  status: string;
  /** 签约状态中文说明（服务端返回） */
  statusName?: string;
  signInfoUuid?: string;
  contractNo?: string;
  /** 签署完成时间（ISO-8601 带时区偏移，服务端时间） */
  signedAt?: string;
  /** 已签合同查看/下载地址（完成后返回） */
  viewUrl?: string;
  downloadUrl?: string;
}

/**
 * 套餐档位。前三档是注册线（企业设立）；后三档是托管线（企业托管），注册线永远不会选到 ——
 * 托管方案由 custodyPlan.ts 的 generateCustodyPlan 计算，不走注册线的报价器。
 */
export type ServiceTierType =
  | 'standard'
  | 'bundle_small'
  | 'bundle_general'
  | 'custody_zero'
  | 'custody_worry_free_small'
  | 'custody_worry_free_general';

/**
 * 架构诊断接口返回的**报告结构**（2026-09 后端改版后的真实形状）。
 *
 * 老版本是平铺的 `companyType` / `taxpayerIdentity` / … 十个字段；现在是一份「报告」：
 * 顶部标题与摘要、四条诊断条、四个核心决策维度（每个维度带若干条 points 论证）、
 * 行业合规提示与避坑指南。前端两套都认：平铺字段仍按老口径取，报告另存一份给方案页渲染
 * （见 planGenerate.ts 的 parsePlanReport 与 applyPlanSuggestion）。
 */
export interface PlanDecisionPoint {
  /** 小标题，服务端形如「【股东与股比】」 */
  title: string;
  /** 这一条的正文 */
  content: string;
}

/** 报告顶部的四条诊断结论（业务方向 / 股东画像 / 场地安排 / 纳税人身份倾向） */
export interface PlanDiagnosticBar {
  businessDirection: string;
  shareholderProfile: string;
  premiseArrangement: string;
  taxIdentityProfile: string;
}

/** 一个核心决策维度：序号 + 标题 + 标签 + 一句结论 + 若干条 points */
export interface PlanCoreDecision {
  dimensionIndex: string;
  dimensionTitle: string;
  tag: string;
  /** 该维度的结论句：组织形式的 recommendedType、注册资本的 recommendedCapital（含单位）等 */
  recommended: string;
  points: PlanDecisionPoint[];
}

/** 避坑指南的一条：第几步 + 标题 + 说明 */
export interface PlanPitfallGuide {
  step: string;
  title: string;
  desc: string;
}

/** 完整报告。任一项缺失都由解析层收成空串 / 空数组，渲染层据此不显示 */
export interface PlanDiagnosticReport {
  reportTitle: string;
  summary: string;
  diagnosticBar: PlanDiagnosticBar;
  /** 组织形式与股权架构 */
  orgStructure: PlanCoreDecision;
  /** 注册资本与出资规划 */
  capitalPlanning: PlanCoreDecision;
  /** 财税身份与发票统筹 */
  taxAndInvoice: PlanCoreDecision;
  /** 经营场所与住所合规 */
  businessPremise: PlanCoreDecision;
  industryComplianceTips: string[];
  pitfallGuides: PlanPitfallGuide[];
}


/**
 * 一份套餐报价：套餐明细 + 费用合计。
 * 报价由 components/proposalQuote.ts 算出，plan.ts 再把它跟问卷答案拼成 RegistrationPlan。
 */
export interface TierQuote {
  selectedTier: ServiceTierType;
  taxpayerTier: 'small' | 'general';
  tierName: string;
  items: QuotationItem[];
  deliverables: string[];
  selectedAddons: string[];
  totalOriginal: number;
  totalDiscount: number;
  finalPrice: number;
}

export interface OptionalAddonService {
  id: string;
  name: string;
  desc: string;
  /** 实收金额（元） */
  price: number;
  /**
   * 划线原价（元）。参考实现用它在加购卡片上标出「已免 ¥差价」；
   * 缺省（或等于 price）表示这一项没有优惠可标。
   */
  originalPrice?: number;
  unit: string;
  defaultSelected?: boolean;
}

/**
 * 已勾选的一项自选增值服务。
 *
 * 本地存档（planDraft 的 `PlanForm.addons`）与确认接口请求体里的 `formData.addons`
 * **共用这一种形状**：存档里存的对象数组，就是点「确认并前往支付」时发出去的那份，
 * 不存在「存的是 id、发的是对象」两套字段名。两边都由 `proposalQuote.addonsOf` 从
 * 同一份报价明细派生，所以也不会出现价格不一致。
 */
export interface PlanAddon {
  /** 自选增值服务 id：`addon-bank` / `addon-tax` / `addon-social` / `addon-zero-tax` */
  id: string;
  /** 服务名称，如「银行对公账户开通」 */
  name: string;
  /** 实收金额（元），取自报价明细，与页面上显示的一致 */
  price: number;
}

export interface RegistrationPlan {
  selectedTier: ServiceTierType;
  taxpayerTier: 'small' | 'general';
  tierName: string;
  companyNameProposal: string;
  companyType: string;
  taxpayerIdentity: string;
  taxReason: string;
  capitalAmount: string;
  capitalAdvice: string;
  registeredAddressAdvice: string;
  preQualifications: string[];
  postQualifications: string[];
  riskTips: string[];
  /**
   * 服务端架构诊断返回的完整报告（新结构）。本地模板方案没有它，为 `null`；
   * 方案页 01 区块有报告时按报告渲染，没有才回落到上面那排平铺字段。
   */
  report: PlanDiagnosticReport | null;
  items: QuotationItem[];
  selectedAddons?: string[];
  totalOriginal: number;
  totalDiscount: number;
  finalPrice: number;
  estimatedWorkdays: number;
  deliverables: string[];
}

export interface PaymentOrder {
  orderNo: string;
  createdAt: string;
  paidAt?: string;
  amount: number;
  paymentMethod: 'wechat' | 'alipay' | 'bank';
  status: 'pending' | 'paid';
  contactName: string;
  contactPhone: string;
  receiptNumber: string;
  invoiceType?: 'personal' | 'company_normal' | 'company_special';
  invoiceTitle: string;
  invoiceTaxId?: string;
  invoiceEmail?: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  role: 'customer' | 'advisor' | 'delivery' | 'ai';
  roleTag: string;
  avatar: string;
  timestamp: string;
  content: string;
  isSelf?: boolean;
  actionPayload?: {
    type: 'timeline' | 'docs' | 'signature';
    title: string;
    description: string;
  };
}

export interface Shareholder {
  id: string;
  name: string;
  idCard: string;
  phone: string;
  ratio: number;
  capitalAmount: number;
}

export interface UploadedDoc {
  id: string;
  name: string;
  type: string;
  required: boolean;
  status: 'pending' | 'uploaded' | 'verified' | 'rejected';
  fileName?: string;
  fileSize?: string;
  feedback?: string;
  updatedAt?: string;
}

export interface RegistrationDetails {
  primaryName: string;
  backupName1: string;
  backupName2: string;
  industryCategory: string;
  registeredCapital: string;
  legalRepresentative: {
    name: string;
    idCard: string;
    phone: string;
    email: string;
  };
  supervisor: {
    name: string;
    idCard: string;
    phone: string;
  };
  financeOfficer: {
    name: string;
    idCard: string;
    phone: string;
  };
  shareholders: Shareholder[];
  officeAddress: {
    region: string;
    detail: string;
    propertyType: string;
    area: string;
  };
  docs: UploadedDoc[];
}

/**
 * 页面步骤，编号与各步骤页眉上标出的「第 N 步」一致。
 * 协议确认与在线支付合并成了一个页面（payment）；企业注册申报资料填报（fill_details）
 * 与办理进度都在本页内，不再有独立的 registration.html。所以序号是 6 个。
 */
export type ProcessStep =
  | 'survey'       // 第 1 步 初步业务信息调研
  | 'proposal'     // 第 2 步 注册方案与服务报价
  | 'agreement'    // 已废弃：协议确认与支付合并到 payment，没有任何入口会走到这里
  | 'payment'      // 第 3 步 协议确认与在线支付
  | 'group'        // 第 4 步 专属服务群（含 AI 助手）
  | 'fill_details' // 第 5 步 企业注册申报资料填报与初审
  | 'progress';    // 第 6 步 客服核验与交付团队办理进度

/** 进度页的「资料审核」演示分支：资料齐全转交交付 / 资料有误提示补正 */
export type ReviewBranch = 'complete' | 'incomplete';

export interface TimelineNode {
  id: string;
  stepNumber: number;
  title: string;
  operator: string;
  dept: string;
  time: string;
  status: 'done' | 'current' | 'waiting';
  detail: string;
  requiresAction?: boolean;
  actionName?: string;
}
