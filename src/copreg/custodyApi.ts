/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * 企业托管线的后端接口纯逻辑。规格：docs/copreg-custody-api-spec.md（2026-12-28 整理）
 * 与 copreg-custody-license-sign-api.md（营业执照上传 + 法大大电子签，2026-12-29 整理）。
 *
 *   ① 建单        POST {host}/xcx/yqt-co/subscribe/custody-create        → { busUnionId, scbUuid }
 *   ② 登记+方案   POST {host}/xcx/yqt-co/subscribe/open-info             （复用申报资料信封，var2 是托管信封）
 *   ⑥ 上传营业执照 POST {host}/xcx/yqt-co/subscribe/custody/bus-license   （multipart；OCR 识别 + 落库）
 *   ⑤ 签约(法大大) POST {host}/xcx/yqt-co/subscribe/custody-agreement/init → CustodyAgreementStatusVo（幂等）
 *      查签约状态  GET  {host}/xcx/yqt-co/subscribe/custody-agreement/status?scbUuid=
 *
 * ③④ 支付下单/查单不走本文件：复用注册线的 wx-pay 接口族（src/payment/*），差别只是下单
 * 报文多带一个 serviceType='custody（见 payment/client.ts 的 CreateOrderPayload）。
 *
 * 与 registration/openInfo.ts 同一套约定：端点由调用方注入（React 层从 config/api.ts 取好），
 * 本文件不 import config/api.ts —— 那个文件读 import.meta.env，只有 Vite 提供，被 scripts/ 下的
 * tsx 自检间接引到就会崩。非 2xx 一律抛带中文原因的 Error（纯文本直接用、JSON 信封只取 message、
 * 网关 HTML 兜底）。与 open-info 的两点差别：建单必须解析响应拿 busUnionId（支付下单/查单挂在
 * 它上，缺了算失败，同注册线 recordId 必给的口径），scbUuid（开户单 uuid，执照/签约等接口的
 * 标识）软解析、缺了不炸建单；签约走法大大 init/status（一次性 H5 链接不落盘，需要时重新调接口）。
 */

import { serverErrorTextOf } from '../utils/serverError';
import { saveOpenInfo, type OpenInfoEndpoint } from './registration/openInfo';
import type { CustodyTier } from './custodyPlan';
import type { CustodyInfoData, CustodyLicenseOcr, RegistrationPlan } from './types';

/** 三个接口都是普通写库操作，不用第 1 步大模型那 5 分钟；超了用户重试一次即可（同 open-info 口径） */
export const CUSTODY_API_TIMEOUT_MS = 15_000;

/** 营业执照上传含 OCR 识别与文件落库，比普通写库慢得多，超时放宽（对齐 10MB 图片上传场景） */
export const CUSTODY_LICENSE_UPLOAD_TIMEOUT_MS = 60_000;

/** 端点：host 与 path 分开注入（host 可能自带 /v1，拼法见 joinUrl） */
export interface CustodyEndpoint {
  host: string;
  /** 留空表示接口还没接：调用时抛 NotConfiguredError，不发请求 */
  path: string;
}

/** host 以 / 结尾、path 以 / 开头时拼出双斜杠，先各自去掉再拼（同 openInfo.ts） */
const joinUrl = (host: string, path: string): string =>
  `${host.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`;

/** 手机验证信封：与 diagnose-architecture 的 phoneNumber 完全同形（规格 §2.1）；v1 可不送（§5.7） */
export interface CustodyPhoneNumber {
  mobile: string;
  smsCodeId: string;
  smsValidCode: string;
}

export interface CustodyCreateInput {
  /** 登记信息 13 字段；服务端原样存（规格 §3.1） */
  custodyInfo: CustodyInfoData;
  /** 选中档位：custody_zero | custody_worry_free_small | custody_worry_free_general */
  tier: CustodyTier;
  /** 自选服务 id（仅零申报档有，规格 §2.3 价目）；缺省空数组 */
  addons?: string[];
  /** PhoneVerifyModal 验证通过交出的凭据；改方案路径（已建单）不送 */
  phoneNumber?: CustodyPhoneNumber;
  /** 链接上的分享人；归属在建单那一刻定死（注册线同口径，规格 §2.1）；缺省空串 */
  shareUserUuid?: string;
}

/** 建单接口没接：提示「还没接入」，不是「网络异常」 */
export class CustodyCreateNotConfiguredError extends Error {
  constructor() {
    super('托管建单接口尚未接入，暂时无法生成托管方案');
    this.name = 'CustodyCreateNotConfiguredError';
  }
}

/** 2xx 但响应里没有单号：支付/签约/查看全挂 busUnionId，缺了这次请求算失败 */
export class CustodyCreateNoRecordError extends Error {
  constructor() {
    super('托管建单未返回委托单号，请稍后重试或联系专属顾问');
    this.name = 'CustodyCreateNoRecordError';
  }
}

const CREATE_LABEL = '托管建单';
const SIGN_LABEL = '托管签约';
const SIGN_STATUS_LABEL = '签约状态查询';
const LICENSE_LABEL = '营业执照上传';

/** 建单响应：busUnionId 硬校验（支付链路依赖）；scbUuid 软解析（老后端可能不返回，缺了为空串） */
export interface CustodyCreateResult {
  busUnionId: string;
  /** 开户单 uuid（t_d_subscribe.UUID）：上传执照、发起/查询签约都拿它做标识，与 busUnionId 不混用 */
  scbUuid: string;
}

/**
 * POST + 超时 + 中文错误：建单与签约共用（② 走 saveOpenInfo，不在这）。
 * 返回响应文本（建单要解析 busUnionId；签约 2xx 即成功、不解析）。
 */
const postCustodyJson = async (
  endpoint: CustodyEndpoint,
  body: unknown,
  label: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch }
): Promise<string> => {
  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? CUSTODY_API_TIMEOUT_MS);

  try {
    const response = await doFetch(joinUrl(endpoint.host, endpoint.path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const text = await response.text();
    if (!response.ok) throw new Error(serverErrorTextOf(text, response.status, label));
    return text;
  } catch (cause) {
    // timedOut 只由上面那个定时器置位，用来把超时和网络故障区分开（同 openInfo.ts）
    if (timedOut) throw new Error(`${label}超时，请稍后重试`);
    if (cause instanceof TypeError) throw new Error('网络异常，请检查网络后重试');
    throw cause;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * ① 托管建单（规格 §2.1）。成功 resolve { busUnionId, scbUuid }，失败抛带中文提示的 Error：
 * 路径没配 / 响应里没有单号 / 非 2xx（优先用响应体里的原因）/ 超时 / 网络不通。
 */
export const custodyCreate = async (
  endpoint: CustodyEndpoint,
  input: CustodyCreateInput,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<CustodyCreateResult> => {
  if (!endpoint.path) throw new CustodyCreateNotConfiguredError();

  const body: Record<string, unknown> = {
    custodyInfo: input.custodyInfo,
    tier: input.tier,
    addons: input.addons ?? [],
    shareUserUuid: input.shareUserUuid ?? ''
  };
  // 验证信封 v1 可选：有验证凭据才带（规格 §2.1 / §5.7 要不要强制后端定）
  if (input.phoneNumber) body.phoneNumber = input.phoneNumber;

  const text = await postCustodyJson(endpoint, body, CREATE_LABEL, options);
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const root = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  const busUnionId =
    root && typeof root.busUnionId === 'string' ? root.busUnionId.trim() : '';
  if (busUnionId === '') throw new CustodyCreateNoRecordError();
  // scbUuid 是 2026-12-29 接口文档新增字段：老后端不返回时给空串，调用方（执照/签约）用到再阻断
  const scbUuid = root && typeof root.scbUuid === 'string' ? root.scbUuid.trim() : '';
  return { busUnionId, scbUuid };
};

/**
 * var2 托管信封（规格 §3.2）：登记信息 + 方案快照 + 协议占位。
 * 服务端原样存、不解析；items 只取规格示例里的四个字段，不带 desc/tag 等本地展示字段。
 * agreement 恒为 null：var2 回写与 ⑤ 单写的关系是二选一（规格 §5.4 待后端确认），
 * 前端以 ⑤ custody-agreement 为签署的唯一写入口，避免双写不一致。
 */
export const custodyOpenInfoEnvelope = (input: {
  custodyInfo: CustodyInfoData;
  plan: RegistrationPlan;
}): Record<string, unknown> => ({
  serviceType: 'custody',
  custodyInfo: input.custodyInfo,
  plan: {
    tier: input.plan.selectedTier,
    tierName: input.plan.tierName,
    items: input.plan.items.map((item) => ({
      id: item.id,
      name: item.name,
      price: item.price,
      originalPrice: item.originalPrice
    })),
    finalPrice: input.plan.finalPrice,
    originalPrice: input.plan.totalOriginal
  },
  agreement: null
});

/**
 * ② 登记信息 + 方案保存（规格 §2.2）：走 open-info 现有信封，savaType='1'（生成时提交；
 * 要不要提供草稿后端定，§5.7），报文带 serviceType='custody 供服务端识别托管单。
 * 错误文案沿用 saveOpenInfo，标签换成「托管登记信息保存」。
 */
export const saveCustodyOpenInfo = async (
  endpoint: OpenInfoEndpoint,
  input: { busUnionId: string; custodyInfo: CustodyInfoData; plan: RegistrationPlan },
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<void> =>
  saveOpenInfo(
    endpoint,
    {
      busUnionId: input.busUnionId,
      form: custodyOpenInfoEnvelope(input),
      savaType: '1',
      serviceType: 'custody'
    },
    { ...options, label: '托管登记信息保存' }
  );

/**
 * GET + 超时 + 中文错误：查签约状态用（init 是 POST 走 postCustodyJson）。
 */
const getCustodyJson = async (
  endpoint: CustodyEndpoint,
  query: Record<string, string>,
  label: string,
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<string> => {
  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? CUSTODY_API_TIMEOUT_MS);

  try {
    const qs = new URLSearchParams(query).toString();
    const base = joinUrl(endpoint.host, endpoint.path);
    const response = await doFetch(qs ? `${base}?${qs}` : base, {
      method: 'GET',
      signal: controller.signal
    });
    const text = await response.text();
    if (!response.ok) throw new Error(serverErrorTextOf(text, response.status, label));
    return text;
  } catch (cause) {
    if (timedOut) throw new Error(`${label}超时，请稍后重试`);
    if (cause instanceof TypeError) throw new Error('网络异常，请检查网络后重试');
    throw cause;
  } finally {
    clearTimeout(timer);
  }
};

/** 缺开户单号（接线前建的旧存档 / 老后端没返回 scbUuid）时不发请求：服务端认不出这笔业务 */
export class CustodyScbUuidMissingError extends Error {
  constructor(action: string) {
    super(`缺少托管单号，请返回第 1 步重新生成方案后再${action}`);
    this.name = 'CustodyScbUuidMissingError';
  }
}

/** 营业执照上传响应（CustodyBusLicenseDto 精简）：fileUuid 落库 BUS_LICENSE_FILE，ocr 供界面核对 */
export interface CustodyBusLicenseResult {
  fileUuid: string;
  /** 服务端保存的文件名（{fileUuid}.{原扩展名}）；界面展示用用户本地文件名 */
  serverFileName: string;
  ocr: CustodyLicenseOcr;
}

const ocrText = (root: Record<string, unknown>, key: string): string =>
  typeof root[key] === 'string' ? (root[key] as string).trim() : '';

/**
 * ⑥ 上传营业执照并 OCR 解析（接口文档 §一）。multipart：file 必填（仅 jpg/jpeg/png ≤10MB），
 * scbUuid 走 Form 带上才会把 OCR 结果落库（法大大实名/合同生成依赖它）。
 * OCR 失败服务端直接 400（reasons[0].message 中文原因），这里只防 2xx 但结构异常的兜底。
 */
export const uploadCustodyBusLicense = async (
  endpoint: CustodyEndpoint,
  input: { file: File; scbUuid: string },
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<CustodyBusLicenseResult> => {
  if (!endpoint.path) throw new Error('营业执照上传接口尚未接入');
  const scbUuid = typeof input.scbUuid === 'string' ? input.scbUuid.trim() : '';
  if (scbUuid === '') throw new CustodyScbUuidMissingError('上传营业执照');

  const form = new FormData();
  form.append('file', input.file);
  form.append('scbUuid', scbUuid);

  const doFetch = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? CUSTODY_LICENSE_UPLOAD_TIMEOUT_MS);

  let text = '';
  try {
    // 不设 Content-Type：multipart 的 boundary 由浏览器随 FormData 自动带
    const response = await doFetch(joinUrl(endpoint.host, endpoint.path), {
      method: 'POST',
      body: form,
      signal: controller.signal
    });
    text = await response.text();
    if (!response.ok) throw new Error(serverErrorTextOf(text, response.status, LICENSE_LABEL));
  } catch (cause) {
    if (timedOut) throw new Error(`${LICENSE_LABEL}超时，请稍后重试`);
    if (cause instanceof TypeError) throw new Error('网络异常，请检查网络后重试');
    throw cause;
  } finally {
    clearTimeout(timer);
  }

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const root = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  const fileUuid = root && typeof root.fileUuid === 'string' ? root.fileUuid.trim() : '';
  if (!root || fileUuid === '') throw new Error('营业执照上传结果异常，请稍后重试');
  return {
    fileUuid,
    serverFileName: typeof root.fileName === 'string' ? root.fileName.trim() : '',
    ocr: {
      companyName: ocrText(root, 'companyName'),
      creditCode: ocrText(root, 'creditCode'),
      companyType: ocrText(root, 'companyType'),
      legalRepName: ocrText(root, 'legalRepName'),
      regAddress: ocrText(root, 'regAddress'),
      establishDate: ocrText(root, 'establishDate'),
      validPeriod: ocrText(root, 'validPeriod'),
      capital: ocrText(root, 'capital'),
      business: ocrText(root, 'business')
    }
  };
};

/** 签约状态响应（接口文档 §二 CustodyAgreementStatusVo）：authUrl/signUrl 是一次性 H5，不落盘 */
export interface CustodyAgreementStatusVo {
  signInfoUuid: string | null;
  contractNo: string | null;
  agreementVersion: string | null;
  /** '0' 未发起 | '10' 待实名/待签署 | '20' 待乙方签署 | '30' 已完成 | '40' 签署失败 | '50' 已作废 */
  status: string;
  statusName: string | null;
  needAuth: boolean;
  authUrl: string | null;
  signUrl: string | null;
  signed: boolean;
  /** 签署完成时间（ISO-8601 带时区偏移）；未完成为 null */
  signedAt: string | null;
  viewUrl: string | null;
  downloadUrl: string | null;
}

const voText = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
const voBool = (value: unknown): boolean => value === true;

const parseAgreementStatus = (text: string): CustodyAgreementStatusVo => {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  const root = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  return {
    signInfoUuid: voText(root.signInfoUuid),
    contractNo: voText(root.contractNo),
    agreementVersion: voText(root.agreementVersion),
    status: voText(root.status) ?? '0',
    statusName: voText(root.statusName),
    needAuth: voBool(root.needAuth),
    authUrl: voText(root.authUrl),
    signUrl: voText(root.signUrl),
    signed: voBool(root.signed),
    signedAt: voText(root.signedAt),
    viewUrl: voText(root.viewUrl),
    downloadUrl: voText(root.downloadUrl)
  };
};

/**
 * ⑤ 发起/获取《企业服务委托单》法大大签署（接口文档 §二）。**幂等**：已有记录复用、
 * 失败/作废记录自动重发。前置校验不过（未支付/未传执照/OCR 未落库/无方案）服务端 400
 * 中文原因，这里原样抛给调用方展示。
 */
export const initCustodyAgreement = async (
  endpoint: CustodyEndpoint,
  input: { scbUuid: string },
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<CustodyAgreementStatusVo> => {
  if (!endpoint.path) throw new Error('托管签约接口尚未接入，暂时无法签署《企业服务委托单》');
  const scbUuid = typeof input.scbUuid === 'string' ? input.scbUuid.trim() : '';
  if (scbUuid === '') throw new CustodyScbUuidMissingError('签署');

  const text = await postCustodyJson(endpoint, { scbUuid }, SIGN_LABEL, options);
  return parseAgreementStatus(text);
};

/**
 * ⑤' 查询签约状态（接口文档 §三）。未发起过返回 status='0'；status='20' 时服务端会
 * 主动向法大大核对结果并重试乙方自动签（回调丢失兜底），供前端轮询/回跳后刷新。
 */
export const getCustodyAgreementStatus = async (
  endpoint: CustodyEndpoint,
  input: { scbUuid: string },
  options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<CustodyAgreementStatusVo> => {
  if (!endpoint.path) throw new Error('签约状态查询接口尚未接入');
  const scbUuid = typeof input.scbUuid === 'string' ? input.scbUuid.trim() : '';
  if (scbUuid === '') throw new CustodyScbUuidMissingError('查询签约状态');

  const text = await getCustodyJson(endpoint, { scbUuid }, SIGN_STATUS_LABEL, options);
  return parseAgreementStatus(text);
};

/** 签约按钮按下后的前端动作：跳一次性 H5（实名/签署）、已完成、乙方盖章中、上次失败待重发 */
export type CustodySignAction = 'auth' | 'sign' | 'signed' | 'party-b' | 'failed';

export interface CustodySignFlow {
  action: CustodySignAction;
  /** 仅 auth/sign 有值：法大大一次性 H5 链接（有时效，不落盘） */
  url?: string;
}

/**
 * 把状态 Vo 映射成前端动作（接口文档 §二「返回分支与前端动作」）：
 * 10+needAuth→实名 H5；10+signUrl→甲方签署 H5；20→乙方自动签中（轮询）；30→已完成；
 * 40/50→上次签署失败/已作废（再点签署即重新 init）；其余（0/10 但链接缺失）按未就绪处理。
 */
export const custodySignFlowOf = (vo: CustodyAgreementStatusVo): CustodySignFlow => {
  if (vo.signed || vo.status === '30') return { action: 'signed' };
  if (vo.status === '20') return { action: 'party-b' };
  if (vo.status === '40' || vo.status === '50') return { action: 'failed' };
  if (vo.status === '10') {
    if (vo.needAuth && vo.authUrl) return { action: 'auth', url: vo.authUrl };
    if (vo.signUrl) return { action: 'sign', url: vo.signUrl };
  }
  throw new Error('签署服务暂未就绪，请稍后重试');
};
