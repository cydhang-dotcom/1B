/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { CustodyInfoData, RegistrationPlan, ServiceTierType } from '../types';
import {
  CUSTODY_ASSIST_ADDONS,
  generateCustodyPlan,
  getAutoCustodyAddons
} from '../custodyPlan';
import {
  Check,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Receipt,
  Clock,
  Trash2,
  Building2,
  Info
} from 'lucide-react';

interface CustodyProposalStepProps {
  custodyInfo: CustodyInfoData;
  plan: RegistrationPlan;
  onUpdatePlan: (newPlan: RegistrationPlan) => void;
  onProceed: () => void;
  onBack: () => void;
  onDiscardCurrentService?: () => void;
  /** 已支付（App 传 paidView）时锁定套餐：档位/税务/加购都不可再切换（与注册线 ProposalStep 的 locked 对齐） */
  locked?: boolean;
}

type CustodyTierKey = 'custody_zero' | 'custody_worry_free_small' | 'custody_worry_free_general';

export const CustodyProposalStep: React.FC<CustodyProposalStepProps> = ({
  custodyInfo,
  plan,
  onUpdatePlan,
  onProceed,
  onBack,
  onDiscardCurrentService,
  locked = false
}) => {
  const defaultWorryFreeTax: 'small' | 'general' =
    plan.selectedTier === 'custody_worry_free_general'
      ? 'general'
      : plan.selectedTier === 'custody_worry_free_small'
      ? 'small'
      : custodyInfo.taxpayerType === '一般纳税人'
      ? 'general'
      : 'small';

  const [worryFreeTax, setWorryFreeTax] = useState<'small' | 'general'>(defaultWorryFreeTax);
  const [packageFamily, setPackageFamily] = useState<'zero' | 'worry_free'>(
    plan.selectedTier === 'custody_zero' ? 'zero' : 'worry_free'
  );
  const [selectedAddons, setSelectedAddons] = useState<string[]>(() => {
    if (plan.selectedTier === 'custody_zero' && plan.selectedAddons) {
      return plan.selectedAddons;
    }
    return getAutoCustodyAddons(custodyInfo);
  });
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const currentTier: CustodyTierKey =
    packageFamily === 'zero'
      ? 'custody_zero'
      : worryFreeTax === 'general'
      ? 'custody_worry_free_general'
      : 'custody_worry_free_small';

  const activePlan = generateCustodyPlan(
    custodyInfo,
    currentTier,
    packageFamily === 'zero' ? selectedAddons : []
  );

  const basePackageItems = activePlan.items.filter((item) => !item.id.startsWith('custody-addon-'));

  const formatMoney = (val?: number | null) => {
    if (val === undefined || val === null || isNaN(val)) return '0';
    return val.toLocaleString();
  };

  const syncPlan = (
    nextFamily: 'zero' | 'worry_free',
    nextTax: 'small' | 'general',
    nextAddons: string[]
  ) => {
    const nextTier: CustodyTierKey =
      nextFamily === 'zero'
        ? 'custody_zero'
        : nextTax === 'general'
        ? 'custody_worry_free_general'
        : 'custody_worry_free_small';
    const updated = generateCustodyPlan(
      custodyInfo,
      nextTier,
      nextFamily === 'zero' ? nextAddons : []
    );
    onUpdatePlan(updated);
  };

  const handleSelectFamily = (family: 'zero' | 'worry_free') => {
    if (locked) return; // 已支付锁定套餐：不再切换档位
    setPackageFamily(family);
    syncPlan(family, worryFreeTax, selectedAddons);
  };

  const handleSelectWorryFreeTax = (tax: 'small' | 'general', e?: React.MouseEvent) => {
    if (locked) return;
    if (e) e.stopPropagation();
    setWorryFreeTax(tax);
    setPackageFamily('worry_free');
    syncPlan('worry_free', tax, selectedAddons);
  };

  const handleToggleAddon = (addonId: string) => {
    if (locked) return; // 已支付锁定：加购也不可改
    const nextAddons = selectedAddons.includes(addonId)
      ? selectedAddons.filter((id) => id !== addonId)
      : [...selectedAddons, addonId];
    setSelectedAddons(nextAddons);
    syncPlan('zero', worryFreeTax, nextAddons);
  };

  const statusRows = [
    { label: '银行基本户开户', value: custodyInfo.bankAccountStatus || '待确认' },
    { label: '税务报道', value: custodyInfo.taxRegistrationStatus || '待确认' },
    { label: '税务类型', value: custodyInfo.taxpayerType || '待确认' },
    { label: '社保单位开户', value: custodyInfo.socialSecurityStatus || '待确认' },
    { label: '公积金单位开户', value: custodyInfo.housingFundStatus || '待确认' }
  ];

  const autoNeededAddons = getAutoCustodyAddons(custodyInfo);

  return (
    <div className="pb-32">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-4">
        {/* Top Step Heading */}
        <section className="mb-6">
          <div className="text-xs font-medium text-[#1D6C5E] mb-2 select-none">
            企业托管 · 第 2 步 / 共 3 步
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mb-1.5 text-slate-900">
            <span className="text-[#2AA894]">第 2 步：</span>
            <span className="text-[#1D6C5E]">选择企业托管套餐与费用明细</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
            本托管服务不含公司注册流程，提供「零申报托管」与「全年无忧托管」两类方案，并结合企业当前状态承接协助开户事项。
          </p>
        </section>

        {/* ==================== 01 委托方信息与企业现状核对 ==================== */}
        <div className="rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] flex items-center justify-center text-[#2AA894]">
                <Building2 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  <span className="text-[#2AA894] mr-1">01 ·</span>委托方及企业现状确认
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onBack}
              className="text-xs font-medium text-[#1D6C5E] hover:underline cursor-pointer"
            >
              修改登记信息
            </button>
          </div>

          {/* Client details clean grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs pb-4 mb-4 border-b border-slate-100">
            <div className="flex items-start justify-between sm:justify-start gap-2 sm:col-span-2">
              <span className="text-slate-400 shrink-0 w-28">委托方（企业名称）</span>
              <span className="font-semibold text-slate-800">{custodyInfo.companyName || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">联系人姓名</span>
              <span className="font-medium text-slate-800">{custodyInfo.contactName || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">联系电话</span>
              <span className="font-medium text-slate-800 tabular-nums">{custodyInfo.contactPhone || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">接收报表/回执邮箱</span>
              <span className="font-medium text-slate-800 break-all">{custodyInfo.contactEmail || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">联系地址</span>
              <span className="font-medium text-slate-800">{custodyInfo.contactAddress || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">法人姓名</span>
              <span className="font-medium text-slate-800">{custodyInfo.legalRepName || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2">
              <span className="text-slate-400 shrink-0 w-28">法人手机号</span>
              <span className="font-medium text-slate-800 tabular-nums">{custodyInfo.legalRepPhone || '未填写'}</span>
            </div>
            <div className="flex items-start justify-between sm:justify-start gap-2 sm:col-span-2">
              <span className="text-slate-400 shrink-0 w-28">法人身份证号</span>
              <span className="font-mono font-medium text-slate-800 tabular-nums">
                {custodyInfo.legalRepIdCard || '未填写'}
              </span>
            </div>
          </div>

          {/* 5 Enterprise Status rows */}
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs mb-3.5">
            {statusRows.map((row) => {
              const needsAssist = row.value === '未完成，需协助办理';
              return (
                <div
                  key={row.label}
                  className={`p-2.5 rounded-xl border ${
                    needsAssist
                      ? 'border-[#2AA894]/35 bg-[#F7FCFA]'
                      : 'border-slate-100 bg-slate-50/70'
                  }`}
                >
                  <div className="text-[11px] text-slate-400 mb-1">{row.label}</div>
                  <div className={`font-semibold text-xs ${needsAssist ? 'text-[#1D6C5E]' : 'text-slate-700'}`}>
                    {row.value}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#2AA894] shrink-0" />
            <span>备注：营业执照信息、注册地址、法定代表人信息等，以官方渠道核验结果为准。</span>
          </div>
        </div>

        {/* ==================== 02 企业托管套餐选择（2个套餐） ==================== */}
        <div className="rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between mb-3.5">
            <div>
              <div className="text-xs font-semibold text-[#1D6C5E] mb-0.5">02 · 托管套餐（不含公司注册）</div>
              <h2 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                选择企业托管套餐
              </h2>
            </div>
            <span className="text-xs text-slate-400 hidden sm:inline">
              {locked ? '服务已开通，套餐已锁定' : '点击卡片切换方案 · 费用清单实时联动'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Package 1: 零申报托管套餐 */}
            <div
              id="tier-card-custody-zero"
              onClick={() => handleSelectFamily('zero')}
              className={`p-5 rounded-xl transition-colors flex flex-col justify-between ${
                locked ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
              } ${
                packageFamily === 'zero'
                  ? 'border border-[#36B39E] bg-[#F8FCFB]'
                  : 'border border-slate-200/80 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-medium text-slate-500">
                    无经营流水 · 合规维系存续
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                      packageFamily === 'zero'
                        ? 'bg-[#36B39E] border-[#36B39E] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {packageFamily === 'zero' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </div>

                <h3 className="text-base font-bold text-slate-900">零申报托管套餐</h3>
                <p className="text-xs text-slate-500 mt-1 mb-3">
                  适合暂未开展经营、无收支及开票需求的企业，按期合规零申报防异常
                </p>

                <div className="py-2.5 my-2 border-y border-slate-100 flex items-baseline justify-between tabular-nums">
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-xs font-bold text-slate-400">¥</span>
                    <span
                      className={`text-2xl font-black ${
                        packageFamily === 'zero' ? 'text-[#36B39E]' : 'text-slate-800'
                      }`}
                    >
                      600
                    </span>
                    <span className="text-xs text-slate-400 ml-0.5">/年</span>
                    <span className="text-xs text-slate-400 line-through ml-2">¥1,200</span>
                  </div>
                  <span className="text-xs font-medium text-[#1D6C5E]">省 ¥600</span>
                </div>

                <ul className="space-y-2 text-xs text-slate-600 my-3.5">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>月度/季度增值税及附加税按期零申报（全年12个月）</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>季度企业所得税与个人所得税全员零申报</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>年度企业所得税汇算清缴（无经营标准版）</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>工商企业年报公示指导与官方申报回执邮箱同步</span>
                  </li>
                  <li className="flex items-start gap-2 text-slate-400 pt-1.5 border-t border-slate-100">
                    <span className="w-3.5 text-center text-slate-300 shrink-0">—</span>
                    <span>不含公司注册；可按需单项加购银行/税务/社保/公积金开户协助</span>
                  </li>
                </ul>
              </div>

              <div className="pt-3 mt-1 border-t border-slate-100">
                <button
                  type="button"
                  className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    packageFamily === 'zero'
                      ? 'bg-[#36B39E] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {packageFamily === 'zero' ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>已选零申报托管</span>
                    </>
                  ) : (
                    <span>选择零申报托管</span>
                  )}
                </button>
              </div>
            </div>

            {/* Package 2: 全年无忧托管套餐 */}
            <div
              id="tier-card-custody-worry-free"
              onClick={() => handleSelectFamily('worry_free')}
              className={`p-5 rounded-xl transition-colors flex flex-col justify-between ${
                locked ? 'opacity-60 pointer-events-none' : 'cursor-pointer'
              } ${
                packageFamily === 'worry_free'
                  ? 'border border-[#36B39E] bg-[#F8FCFB]'
                  : 'border border-slate-200/80 bg-white hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-semibold text-[#1D6C5E]">
                    推荐 · 正常经营记账与开户全包
                  </span>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center transition-all shrink-0 ${
                      packageFamily === 'worry_free'
                        ? 'bg-[#36B39E] border-[#36B39E] text-white'
                        : 'border-slate-300 bg-white'
                    }`}
                  >
                    {packageFamily === 'worry_free' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h3 className="text-base font-bold text-slate-900">全年无忧托管套餐</h3>
                  {/* Interactive segmented toggle for 小规模 vs 一般纳税人 */}
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/80">
                    <button
                      type="button"
                      onClick={(e) => handleSelectWorryFreeTax('small', e)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        worryFreeTax === 'small'
                          ? 'bg-white text-[#1D6C5E] shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      小规模
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleSelectWorryFreeTax('general', e)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        worryFreeTax === 'general'
                          ? 'bg-white text-[#1D6C5E] shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      一般纳税人
                    </button>
                  </div>
                </div>

                <p className="text-xs text-slate-500 mt-1 mb-3">
                  {worryFreeTax === 'general'
                    ? '适合有增值税专票开具、进项抵扣与全盘财务核算需求的企业'
                    : '适合正常开展业务、需全年代理记账报税及开户协助的小规模企业'}
                </p>

                <div className="py-2.5 my-2 border-y border-slate-100 flex items-baseline justify-between tabular-nums">
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-xs font-bold text-slate-400">¥</span>
                    <span
                      className={`text-2xl font-black ${
                        packageFamily === 'worry_free' ? 'text-[#36B39E]' : 'text-slate-800'
                      }`}
                    >
                      {worryFreeTax === 'general' ? '3,000' : '2,500'}
                    </span>
                    <span className="text-xs text-slate-400 ml-0.5">/年</span>
                    <span className="text-xs text-slate-400 line-through ml-2">
                      {worryFreeTax === 'general' ? '¥5,800' : '¥4,800'}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#1D6C5E]">
                    省 ¥{worryFreeTax === 'general' ? '2,800' : '2,300'}
                  </span>
                </div>

                <ul className="space-y-2 text-xs text-slate-600 my-3.5">
                  <li className="flex items-start gap-2 text-[#1D6C5E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>银行对公账户开通（免除）</span>
                  </li>
                  <li className="flex items-start gap-2 text-[#1D6C5E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>电子税务局开户（免除）</span>
                  </li>
                  <li className="flex items-start gap-2 text-[#1D6C5E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>办理社保公积金开户（免除）</span>
                  </li>
                  <li className="flex items-start gap-2 text-[#1D6C5E]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>社保公积金服务（免除）</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                    <span>
                      全年财务代记账服务（{worryFreeTax === 'general' ? '一般纳税人' : '小规模纳税人'} 12个月）
                    </span>
                  </li>
                </ul>
              </div>

              <div className="pt-3 mt-1 border-t border-slate-100">
                <button
                  type="button"
                  className={`w-full py-2 rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    packageFamily === 'worry_free'
                      ? 'bg-[#36B39E] text-white'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  {packageFamily === 'worry_free' ? (
                    <>
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                      <span>已选全年无忧托管（{worryFreeTax === 'general' ? '一般纳税人' : '小规模'}）</span>
                    </>
                  ) : (
                    <span>选择全年无忧托管</span>
                  )}
                </button>
              </div>
            </div>
          </div>

          {custodyInfo.taxpayerType === '尚未确认' && packageFamily === 'worry_free' && (
            <div className="mt-3.5 text-[11px] text-slate-500">
              * 您在第 1 步选择税务类型为“尚未确认”，当前默认按小规模纳税人计费；后续税务报道或官方核验确认为一般纳税人时，可按差价平滑升级。
            </div>
          )}
        </div>

        {/* ==================== 03 服务项目与自选增值服务清单（仅保留价格清单） ==================== */}
        <div className="rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/80 bg-white">
          <div className="flex items-center justify-between pb-3.5 mb-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] flex items-center justify-center text-[#36B39E]">
                <Receipt className="w-4 h-4" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-800">
                <span className="text-[#2AA894] mr-1">03 ·</span>服务项目与自选增值服务清单
              </h2>
            </div>
            <div className="flex items-center gap-1 text-xs text-[#1D6C5E] font-medium">
              <Clock className="w-3.5 h-3.5 text-[#2AA894]" />
              <span>承接时效：1 个工作日内启动</span>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs rounded-xl border border-slate-100 px-3 bg-white">
            {/* Base items */}
            {basePackageItems.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-5 h-5 rounded-md bg-[#E6F7F2] text-[#2AA894] flex items-center justify-center shrink-0 select-none">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-slate-800">{item.name}</span>
                      {item.tag && item.tag !== '已含' && item.tag !== '免除' && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded ${
                            item.price === 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                              : 'bg-blue-50 text-blue-700 border border-blue-200/60'
                          }`}
                        >
                          {item.tag}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">{item.desc}</p>
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="flex items-baseline gap-1.5 justify-end">
                    <span
                      className={`font-bold ${
                        item.price === 0 ? 'text-[#2AA894] font-semibold text-xs' : 'text-slate-800'
                      }`}
                    >
                      {item.price === 0 ? '免除' : `¥${formatMoney(item.price)}`}
                    </span>
                    {item.originalPrice > item.price && (
                      <span className="text-[11px] text-slate-400 line-through">
                        ¥{formatMoney(item.originalPrice)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {/* Optional assist services when 零申报托管套餐 is chosen */}
            {packageFamily === 'zero' &&
              CUSTODY_ASSIST_ADDONS.map((addon) => {
                const isSelected = selectedAddons.includes(addon.id);
                const isRequestedInStep1 = autoNeededAddons.includes(addon.id);

                return (
                  <div
                    key={addon.id}
                    onClick={() => handleToggleAddon(addon.id)}
                    className="py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50/70 transition-colors select-none group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-all ${
                          isSelected
                            ? 'bg-[#36B39E] border border-[#36B39E] text-white'
                            : 'border border-slate-300 bg-white group-hover:border-[#36B39E]'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-medium ${isSelected ? 'text-slate-800' : 'text-slate-700'}`}>
                            {addon.name}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {isRequestedInStep1
                              ? isSelected
                                ? '· 依据现状确认已自动勾选'
                                : '· 现状标记需协助'
                              : isSelected
                              ? '· 已加选'
                              : '· 可选加购'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">{addon.desc}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="flex items-baseline gap-1 justify-end">
                        <span className={`font-bold ${isSelected ? 'text-slate-800' : 'text-slate-500'}`}>
                          ¥{addon.price}
                        </span>
                        <span className="text-[11px] text-slate-400">/{addon.unit}</span>
                        {addon.originalPrice && addon.originalPrice > addon.price && (
                          <span className="text-[11px] text-slate-400 line-through ml-0.5">
                            ¥{formatMoney(addon.originalPrice)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Floating Bottom Bar */}
      <div className="fixed left-0 right-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 py-3 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-full border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>返回修改信息</span>
            </button>

            {onDiscardCurrentService && (
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(true)}
                className="px-3 py-2 rounded-full border border-rose-200/80 bg-rose-50/60 hover:bg-rose-100 text-rose-600 text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
                title="未支付前可作废此服务"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">作废此服务</span>
              </button>
            )}
          </div>

          <button
            type="button"
            id="btn-confirm-custody-proposal"
            onClick={() => {
              onUpdatePlan(activePlan);
              onProceed();
            }}
            className="px-6 py-2.5 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer tabular-nums"
          >
            <span>确认套餐，进入托管清单（¥ {formatMoney(activePlan.finalPrice)}）</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Discard Confirmation Modal */}
      {showDiscardConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 mx-auto">
              <Trash2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 text-center mb-2">
              确认作废当前企业托管服务？
            </h3>
            <p className="text-xs text-slate-500 text-center leading-relaxed mb-6">
              作废后，当前未支付的托管方案与信息登记将被清除。
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(false)}
                className="py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                再想想
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDiscardConfirm(false);
                  if (onDiscardCurrentService) onDiscardCurrentService();
                }}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                确认作废
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
