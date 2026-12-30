/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * 企业托管线：登记信息常量、自选协助服务与方案计算。
 * 移植自设计稿 src/data/mockData.ts 的托管段（设计稿 b098a79）；注册线（企业设立）不使用本文件。
 * 托管线没有后端诊断接口，方案由 generateCustodyPlan 从登记信息现算；
 * 用户选过的档位与自选项按主体落盘（custodyDraftKey），刷新后由存档重建，口径与注册线的 planDraft 一致。
 */

import {
  AssistStatus3,
  AssistStatus4,
  CustodyInfoData,
  CustodyTaxType,
  OptionalAddonService,
  QuotationItem,
  RegistrationPlan
} from './types';

export const INITIAL_CUSTODY_INFO: CustodyInfoData = {
  companyName: '',
  contactName: '',
  contactPhone: '',
  contactEmail: '',
  contactAddress: '',
  legalRepName: '',
  legalRepIdCard: '',
  legalRepPhone: '',
  bankAccountStatus: '',
  taxRegistrationStatus: '',
  taxpayerType: '',
  socialSecurityStatus: '',
  housingFundStatus: ''
};

export const DEMO_CUSTODY_INFO: CustodyInfoData = {
  companyName: '星辰智汇企业管理咨询（深圳）有限公司',
  contactName: '林楚天',
  contactPhone: '13800138000',
  contactEmail: 'finance@xingchen-advisory.com',
  contactAddress: '广东省深圳市南山区粤海街道高新南一道中科大厦12楼1208室',
  legalRepName: '林楚天',
  legalRepIdCard: '440301199308123418',
  legalRepPhone: '13800138000',
  bankAccountStatus: '已完成',
  taxRegistrationStatus: '未完成，需协助办理',
  taxpayerType: '小规模纳税人',
  socialSecurityStatus: '未完成，需协助办理',
  housingFundStatus: '暂不需要'
};

export const CUSTODY_ASSIST_ADDONS: OptionalAddonService[] = [
  {
    id: 'custody-addon-bank',
    name: '银行对公账户开通',
    desc: '合作商业银行免排队专属绿色通道，专人对接协助开立企业基本户、办理企业网银U盾及结算权限',
    price: 200,
    originalPrice: 400,
    unit: '次',
    defaultSelected: false
  },
  {
    id: 'custody-addon-tax',
    name: '电子税务局开户',
    desc: '国家税务总局新电局税种核定、财务负责人实名绑定、数电发票开票额度核定及首月开业建账辅导',
    price: 100,
    originalPrice: 300,
    unit: '次',
    defaultSelected: false
  },
  {
    id: 'custody-addon-social',
    name: '办理社保公积金开户',
    desc: '办理企业社保局独立单位专户开户、住房公积金管理中心单位缴存登记开户设立，开具官方设立凭据',
    price: 100,
    originalPrice: 300,
    unit: '次',
    defaultSelected: false
  }
];

export function getAutoCustodyAddons(custody: CustodyInfoData): string[] {
  const addons: string[] = [];
  if (custody.bankAccountStatus === '未完成，需协助办理') addons.push('custody-addon-bank');
  if (custody.taxRegistrationStatus === '未完成，需协助办理') addons.push('custody-addon-tax');
  if (
    custody.socialSecurityStatus === '未完成，需协助办理' ||
    custody.housingFundStatus === '未完成，需协助办理'
  ) {
    addons.push('custody-addon-social');
  }
  return addons;
}

export function generateCustodyPlan(
  custody: CustodyInfoData,
  tier: 'custody_zero' | 'custody_worry_free_small' | 'custody_worry_free_general' = 'custody_worry_free_small',
  userSelectedAddons?: string[]
): RegistrationPlan {
  const isZero = tier === 'custody_zero';
  const isGeneral = tier === 'custody_worry_free_general';
  const taxpayerTier: 'small' | 'general' = isGeneral || (!isZero && custody.taxpayerType === '一般纳税人') ? 'general' : 'small';

  const activeAddons: string[] = isZero
    ? (userSelectedAddons !== undefined ? userSelectedAddons : getAutoCustodyAddons(custody))
    : [];

  const items: QuotationItem[] = [];
  let tierName = '';
  let deliverables: string[] = [];

  if (isZero) {
    tierName = '零申报托管套餐';
    items.push({
      id: 'custody-item-zero',
      name: '企业零申报服务（全年12个月）',
      desc: '专人按期代办月度/季度增值税及附加税、企业所得税零申报，出具官方申报凭据，含年度所得税汇算清缴与年报指导',
      price: 600,
      originalPrice: 1200,
      tag: '零申报托管 ¥600/年'
    });

    deliverables = [
      '月度/季度增值税及附加税零申报官方回执（同步发送至联系邮箱）',
      '季度企业所得税及个税全员零申报回执',
      '年度企业所得税汇算清缴申报回执',
      '企业工商年度报告公示填报指导及税务异常预警'
    ];

    CUSTODY_ASSIST_ADDONS.forEach((addon) => {
      if (activeAddons.includes(addon.id)) {
        items.push({
          id: addon.id,
          name: addon.name,
          desc: addon.desc,
          price: addon.price,
          originalPrice: addon.originalPrice || addon.price,
          tag: `自选增值 ¥${addon.price}/${addon.unit}`
        });
        deliverables.push(`${addon.name}办结凭据`);
      }
    });
  } else if (tier === 'custody_worry_free_small') {
    tierName = '全年无忧托管（小规模）';
    items.push(
      {
        id: 'custody-item-bank',
        name: '银行对公账户开通',
        desc: '合作商业银行免排队专属绿色通道，专人对接协助开立企业基本户、办理企业网银U盾及结算权限',
        price: 0,
        originalPrice: 400,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-tax',
        name: '电子税务局开户',
        desc: '国家税务总局新电局税种核定、财务负责人实名绑定、数电发票开票额度核定及首月开业建账辅导',
        price: 0,
        originalPrice: 300,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-social-setup',
        name: '办理社保公积金开户',
        desc: '办理企业社保局独立单位专户开户、住房公积金管理中心单位缴存登记开户设立，开具官方设立凭据',
        price: 0,
        originalPrice: 300,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-social-service',
        name: '社保公积金服务',
        desc: '社保公积金系统企业专属专户全年合规状态维护与基数核定指导（注：本项不含员工增减员及代缴申报）',
        price: 0,
        originalPrice: 200,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-small-acct',
        name: '全年财务代记账服务（小规模纳税人 12个月）',
        desc: '资深注册会计师1对1负责：每月原始凭证审核、记账凭证装订、编制资产负债表与利润表、按期纳税申报（增值税、附加税、所得税、个税）及年度汇算清缴',
        price: 2500,
        originalPrice: 3600,
        tag: '小规模记账托管 ¥2,500'
      }
    );

    deliverables = [
      '银行基本户开户信息表与网银U盾（未开户企业）',
      '电子税务局企业身份开通与新电局实名绑定凭据',
      '企业社保与住房公积金独立单位专户设立凭据',
      '全年小规模财务代记账服务协议与12期财务凭证账簿及纳税申报表'
    ];
  } else {
    tierName = '全年无忧托管（一般纳税人）';
    items.push(
      {
        id: 'custody-item-bank',
        name: '银行对公账户开通',
        desc: '合作商业银行免排队专属绿色通道，专人对接协助开立企业基本户、办理企业网银U盾及结算权限',
        price: 0,
        originalPrice: 400,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-tax',
        name: '电子税务局开户',
        desc: '国家税务总局新电局税种核定、财务负责人实名绑定、数电发票开票额度核定及首月开业建账辅导',
        price: 0,
        originalPrice: 300,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-social-setup',
        name: '办理社保公积金开户',
        desc: '办理企业社保局独立单位专户开户、住房公积金管理中心单位缴存登记开户设立，开具官方设立凭据',
        price: 0,
        originalPrice: 300,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-social-service',
        name: '社保公积金服务',
        desc: '社保公积金系统企业专属专户全年合规状态维护与基数核定指导（注：本项不含员工增减员及代缴申报）',
        price: 0,
        originalPrice: 200,
        isFree: true,
        tag: '免除'
      },
      {
        id: 'custody-item-general-acct',
        name: '全年财务代记账服务（一般纳税人 12个月）',
        desc: '资深注册会计师1对1负责：每月增值税专用发票进项认证勾选抵扣、原始凭证审核、记账凭证装订、编制财务报表、纳税申报及年度汇算清缴',
        price: 3000,
        originalPrice: 4600,
        tag: '一般人记账托管 ¥3,000'
      }
    );

    deliverables = [
      '银行基本户开户信息表与网银U盾（未开户企业）',
      '电子税务局企业身份开通与新电局实名绑定凭据',
      '企业社保与住房公积金独立单位专户设立凭据',
      '全年一般纳税人财务代记账服务协议与12期财务账簿及专票申报底稿'
    ];
  }

  const totalOriginal = items.reduce((sum, it) => sum + it.originalPrice, 0);
  const finalPrice = isZero
    ? items.reduce((sum, it) => sum + it.price, 0)
    : tier === 'custody_worry_free_general'
    ? 3000
    : 2500;
  const totalDiscount = Math.max(0, totalOriginal - finalPrice);

  return {
    selectedTier: tier,
    taxpayerTier,
    tierName,
    companyNameProposal: custody.companyName || '待填写委托企业名称',
    companyType: '存续企业托管',
    taxpayerIdentity: custody.taxpayerType || (taxpayerTier === 'general' ? '一般纳税人' : '小规模纳税人'),
    taxReason: isZero
      ? '适用于暂未产生实际营业收入、无开票需求的存续企业，按期合规零申报防范税务异常。'
      : taxpayerTier === 'general'
      ? '适用于正常经营且涉及增值税专用发票开具与进项税额抵扣的一般纳税人企业。'
      : '适用于正常经营、按季/月规范建账申报的小规模纳税人企业。',
    capitalAmount: '以官方渠道核验结果为准',
    capitalAdvice: '营业执照信息、注册地址、法定代表人信息等，以官方渠道核验结果为准。',
    registeredAddressAdvice: custody.contactAddress || '以官方渠道核验结果为准',
    preQualifications: [],
    postQualifications: [],
    riskTips: [
      '企业营业执照、注册地址及法定代表人信息将通过国家企业信用信息公示系统等官方渠道核验确认，无需重复提交设立材料。',
      '请保持联系邮箱畅通，每期财务报表、完税证明及申报回执将按期推送至您指定的接收邮箱。'
    ],
    items,
    selectedAddons: activeAddons,
    // 本地 RegistrationPlan 比设计稿多一个必填的 report 字段；托管线没有架构诊断报告，恒为 null
    report: null,
    totalOriginal,
    totalDiscount,
    finalPrice,
    estimatedWorkdays: 1,
    deliverables
  };
}

/* ------------------------------------------------- 本地存档（按主体） */

/** 托管档位的字面量清单：校验存档里的 tier 用 */
export type CustodyTier = 'custody_zero' | 'custody_worry_free_small' | 'custody_worry_free_general';

const CUSTODY_TIERS: CustodyTier[] = ['custody_zero', 'custody_worry_free_small', 'custody_worry_free_general'];
const ASSIST_STATUS_3: AssistStatus3[] = ['已完成', '未完成，需协助办理', '未完成，自行办理'];
const ASSIST_STATUS_4: AssistStatus4[] = ['已完成', '未完成，需协助办理', '未完成，自行办理', '暂不需要'];
const CUSTODY_TAX_TYPES: CustodyTaxType[] = ['小规模纳税人', '一般纳税人', '尚未确认'];

/** 托管主体存档键：与注册线方案存档（planFormKey 等）同一 `1b_copreg_app:` 前缀，每个主体一套 */
export const custodyDraftKey = (appId: string): string => `1b_copreg_app:${appId}:custody_draft`;

/**
 * 托管存档：登记信息 + 选中的档位 + 自选服务 id + 托管单号。
 * 注册线的草稿在 planDraft.ts（问卷 + 诊断报告 + 委托凭据）；托管方案由这份存档现算。
 * 单号来自 custody-create 接口（规格 docs/copreg-custody-api-spec.md §2.1），随存档一起落：
 * busUnionId 挂支付下单/查单；scbUuid（2026-12-29 接口文档新增）挂上传执照/法大大签约等接口。
 * 改方案重发时带同一单号（规格 §2.2）。
 */
export interface CustodyDraft {
  info: CustodyInfoData;
  tier: CustodyTier;
  addons: string[];
  /** 托管单号（custody-create 返回）；缺省/空串 = 还没建单 */
  busUnionId?: string;
  /** 开户单 uuid（custody-create 返回）；上传执照、发起/查询签约用它做标识；老存档没有 = 空串 */
  scbUuid?: string;
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const statusOf = <T extends string>(value: unknown, allowed: readonly T[]): T | '' =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : '';

/** 归一一份登记信息：认不出的字段一律收成空串（与 applications.ts 解析层同口径，坏存档不会把页面炸了） */
export const custodyInfoOf = (value: unknown): CustodyInfoData => {
  const source =
    value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  return {
    companyName: textOf(source.companyName),
    contactName: textOf(source.contactName),
    contactPhone: textOf(source.contactPhone),
    contactEmail: textOf(source.contactEmail),
    contactAddress: textOf(source.contactAddress),
    legalRepName: textOf(source.legalRepName),
    legalRepIdCard: textOf(source.legalRepIdCard),
    legalRepPhone: textOf(source.legalRepPhone),
    bankAccountStatus: statusOf(source.bankAccountStatus, ASSIST_STATUS_3),
    taxRegistrationStatus: statusOf(source.taxRegistrationStatus, ASSIST_STATUS_3),
    taxpayerType: statusOf(source.taxpayerType, CUSTODY_TAX_TYPES),
    socialSecurityStatus: statusOf(source.socialSecurityStatus, ASSIST_STATUS_4),
    housingFundStatus: statusOf(source.housingFundStatus, ASSIST_STATUS_4)
  };
};

/** 读某个主体的托管存档；没有 / 坏了都返回 null（调用方回落 INITIAL_CUSTODY_INFO） */
export const loadCustodyDraftFor = (appId: string): CustodyDraft | null => {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(custodyDraftKey(appId));
  } catch {
    return null;
  }
  if (stored === null) return null;
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const source = parsed as Record<string, unknown>;
    const tierRaw = textOf(source.tier);
    const tier = CUSTODY_TIERS.includes(tierRaw as CustodyTier) ? (tierRaw as CustodyTier) : 'custody_worry_free_small';
    const addons = Array.isArray(source.addons)
      ? source.addons.filter(
          (item): item is string =>
            typeof item === 'string' && CUSTODY_ASSIST_ADDONS.some((addon) => addon.id === item)
        )
      : [];
    return {
      info: custodyInfoOf(source.info),
      tier,
      addons,
      busUnionId: textOf(source.busUnionId),
      scbUuid: textOf(source.scbUuid)
    };
  } catch {
    return null;
  }
};

export const saveCustodyDraftFor = (appId: string, draft: CustodyDraft): boolean => {
  try {
    window.localStorage.setItem(custodyDraftKey(appId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
};

/** 作废主体时删掉托管存档（同 App.tsx 的 removeRegistrationDraft：删不掉也无妨，主体已不在列表） */
export const removeCustodyDraft = (appId: string): void => {
  try {
    window.localStorage.removeItem(custodyDraftKey(appId));
  } catch {
    /* 删不掉也无妨：主体已经不在列表里，不会被再读到 */
  }
};

/** 由存档重建运行时方案：零申报档认存档里的自选项，其余档位 generateCustodyPlan 内部恒为空 */
export const custodyPlanFromDraft = (draft: CustodyDraft): RegistrationPlan =>
  generateCustodyPlan(draft.info, draft.tier, draft.tier === 'custody_zero' ? draft.addons : undefined);

/** 由存档现算「套餐名 + 报价」，回填顶栏摘要（与 App.tsx 注册线的 orderSummaryOf 同口径） */
export const custodySummaryOf = (appId: string): { tierName: string; amount: number } | null => {
  const draft = loadCustodyDraftFor(appId);
  if (draft === null) return null;
  const plan = custodyPlanFromDraft(draft);
  return { tierName: plan.tierName, amount: plan.finalPrice };
};
