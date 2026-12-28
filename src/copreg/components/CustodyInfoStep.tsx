/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  CustodyInfoData,
  AssistStatus3,
  AssistStatus4,
  CustodyTaxType
} from '../types';
import { DEMO_CUSTODY_INFO, INITIAL_CUSTODY_INFO } from '../custodyPlan';
import {
  Check,
  ArrowRight,
  RotateCcw,
  Sparkles,
  AlertCircle,
  Info,
  Trash2
} from 'lucide-react';

interface CustodyInfoStepProps {
  custodyInfo: CustodyInfoData;
  onChange: (next: CustodyInfoData) => void;
  onSubmit: () => void;
  onDiscardCurrentService?: () => void;
}

const OPTIONS_3: AssistStatus3[] = ['已完成', '未完成，需协助办理', '未完成，自行办理'];
const OPTIONS_4: AssistStatus4[] = ['已完成', '未完成，需协助办理', '未完成，自行办理', '暂不需要'];
const TAX_TYPE_OPTIONS: CustodyTaxType[] = ['小规模纳税人', '一般纳税人', '尚未确认'];

export const CustodyInfoStep: React.FC<CustodyInfoStepProps> = ({
  custodyInfo,
  onChange,
  onSubmit,
  onDiscardCurrentService
}) => {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  const update = (partial: Partial<CustodyInfoData>) => {
    const next = { ...custodyInfo, ...partial };
    onChange(next);
    // Clear corresponding field errors on edit
    const nextErrors = { ...errors };
    Object.keys(partial).forEach((k) => {
      delete nextErrors[k];
    });
    setErrors(nextErrors);
  };

  const isClientInfoDone = Boolean(
    (custodyInfo.companyName || '').trim() &&
    (custodyInfo.contactName || '').trim() &&
    (custodyInfo.contactPhone || '').trim() &&
    (custodyInfo.contactEmail || '').trim() &&
    (custodyInfo.contactAddress || '').trim() &&
    (custodyInfo.legalRepName || '').trim() &&
    (custodyInfo.legalRepIdCard || '').trim() &&
    (custodyInfo.legalRepPhone || '').trim()
  );

  const isStatusConfirmDone = Boolean(
    custodyInfo.bankAccountStatus &&
    custodyInfo.taxRegistrationStatus &&
    custodyInfo.taxpayerType &&
    custodyInfo.socialSecurityStatus &&
    custodyInfo.housingFundStatus
  );

  const assistNeededCount = [
    custodyInfo.bankAccountStatus === '未完成，需协助办理',
    custodyInfo.taxRegistrationStatus === '未完成，需协助办理',
    custodyInfo.socialSecurityStatus === '未完成，需协助办理',
    custodyInfo.housingFundStatus === '未完成，需协助办理'
  ].filter(Boolean).length;

  const validateAndSubmit = () => {
    const nextErrors: Record<string, string> = {};

    if (!(custodyInfo.companyName || '').trim()) {
      nextErrors.companyName = '请填写委托方（企业名称）';
    }
    if (!(custodyInfo.contactName || '').trim()) {
      nextErrors.contactName = '请填写联系人姓名';
    }
    if (!(custodyInfo.contactPhone || '').trim()) {
      nextErrors.contactPhone = '请填写联系电话';
    } else if (!/^[0-9+\-\s]{7,20}$/.test(custodyInfo.contactPhone.trim())) {
      nextErrors.contactPhone = '请输入有效的联系电话';
    }
    if (!(custodyInfo.contactEmail || '').trim()) {
      nextErrors.contactEmail = '请填写联系邮箱（用于接收报表与回执）';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(custodyInfo.contactEmail.trim())) {
      nextErrors.contactEmail = '请输入有效的电子邮箱格式';
    }
    if (!(custodyInfo.contactAddress || '').trim()) {
      nextErrors.contactAddress = '请填写联系地址';
    }
    if (!(custodyInfo.legalRepName || '').trim()) {
      nextErrors.legalRepName = '请填写法人姓名';
    }
    if (!(custodyInfo.legalRepIdCard || '').trim()) {
      nextErrors.legalRepIdCard = '请填写法人身份证号';
    } else if (!/^[0-9A-Za-z]{15,18}$/.test(custodyInfo.legalRepIdCard.trim())) {
      nextErrors.legalRepIdCard = '请输入有效的 15~18 位身份证号码';
    }
    if (!(custodyInfo.legalRepPhone || '').trim()) {
      nextErrors.legalRepPhone = '请填写法人手机号';
    } else if (!/^[0-9+\-\s]{7,20}$/.test(custodyInfo.legalRepPhone.trim())) {
      nextErrors.legalRepPhone = '请输入有效的手机号码';
    }

    if (!custodyInfo.bankAccountStatus) {
      nextErrors.bankAccountStatus = '请确认银行基本户开户状态';
    }
    if (!custodyInfo.taxRegistrationStatus) {
      nextErrors.taxRegistrationStatus = '请确认税务报道状态';
    }
    if (!custodyInfo.taxpayerType) {
      nextErrors.taxpayerType = '请确认税务类型';
    }
    if (!custodyInfo.socialSecurityStatus) {
      nextErrors.socialSecurityStatus = '请确认社保单位开户状态';
    }
    if (!custodyInfo.housingFundStatus) {
      nextErrors.housingFundStatus = '请确认公积金单位开户状态';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      showToast(`尚有 ${Object.keys(nextErrors).length} 项必填信息待完善`);
      const firstKey = Object.keys(nextErrors)[0];
      const targetId = [
        'companyName',
        'contactName',
        'contactPhone',
        'contactEmail',
        'contactAddress',
        'legalRepName',
        'legalRepIdCard',
        'legalRepPhone'
      ].includes(firstKey)
        ? 'sec-custody-client'
        : 'sec-custody-status';
      document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    onSubmit();
  };

  const handleFillDemo = () => {
    onChange({ ...DEMO_CUSTODY_INFO });
    setErrors({});
    showToast('已填入企业托管示例信息');
  };

  const handleReset = () => {
    onChange({ ...INITIAL_CUSTODY_INFO });
    setErrors({});
    showToast('已清空当前表单内容');
  };

  return (
    <div className="pb-32">
      {/* Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 bg-[#0F172A] text-white text-xs font-semibold px-5 py-2.5 rounded-full shadow-xl flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200">
          <AlertCircle className="w-4 h-4 text-[#36B39E]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-4">
        {/* Top Step Heading */}
        <section className="mb-6">
          <div className="text-xs font-medium text-[#1D6C5E] mb-2 select-none">
            企业托管 · 第 1 步 / 共 3 步
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight mb-1.5 text-slate-900">
            <span className="text-[#2AA894]">第 1 步：</span>
            <span className="text-[#1D6C5E]">委托方信息与企业状态确认</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl leading-relaxed">
            适用于已取得营业执照的企业，无需重复工商注册。请填写委托联系信息并勾选当前开户与税务状态，便于精准承接后续托管服务。
          </p>
        </section>

        {/* ==================== 01 委托方信息 ==================== */}
        <div
          id="sec-custody-client"
          className={`rounded-2xl p-5 sm:p-6 mb-5 border transition-all duration-300 relative overflow-hidden ${
            isClientInfoDone
              ? 'border-[#2AA894]/30 bg-gradient-to-br from-[#F7FCFA] via-white to-white shadow-[0_4px_16px_-4px_rgba(42,168,148,0.08)]'
              : 'border-slate-200/80 bg-white hover:border-slate-300'
          }`}
        >
          {/* 左侧轻盈亮条 */}
          {isClientInfoDone && (
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[#4ED1BC] to-[#2AA894] opacity-90 shadow-[0_0_6px_rgba(78,209,188,0.3)] z-10" />
          )}
          {/* 右上角柔和微光背景 */}
          {isClientInfoDone && (
            <div className="absolute -top-12 -right-12 w-28 h-28 bg-[#E6F7F2]/35 rounded-full blur-2xl pointer-events-none" />
          )}

          <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 relative z-10">
            <div>
              <div className="text-xs font-semibold text-[#1D6C5E] mb-0.5">01 · 委托方信息</div>
              <h2 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                委托方基础联系资料
              </h2>
            </div>

            {isClientInfoDone ? (
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F7F2] text-[#1D6C5E] border border-[#36B39E]/30 shadow-xs select-none">
                <Check className="w-3 h-3 text-[#2AA894] stroke-[3]" />
                <span>已完善</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-medium">必填项 *</span>
            )}
          </div>

          <div className="space-y-4 relative z-10">
            {/* 委托方（企业名称） */}
            <div>
              <label htmlFor="custody-company-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                委托方（企业名称）<span className="text-rose-500 ml-0.5">*</span>
              </label>
              <div className="relative">
                <input
                  id="custody-company-name"
                  type="text"
                  value={custodyInfo.companyName}
                  onChange={(e) => update({ companyName: e.target.value })}
                  placeholder="请输入营业执照上的企业全称"
                  className={`w-full px-3.5 py-2.5 pr-20 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white ${
                    errors.companyName
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                  }`}
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 select-none">
                  （盖章）
                </span>
              </div>
              {errors.companyName && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.companyName}</p>
              )}
            </div>

            {/* 联系人姓名 + 联系电话 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="custody-contact-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  联系人姓名 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="custody-contact-name"
                  type="text"
                  value={custodyInfo.contactName}
                  onChange={(e) => update({ contactName: e.target.value })}
                  placeholder="请输入对接联系人姓名"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white ${
                    errors.contactName
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                  }`}
                />
                {errors.contactName && (
                  <p className="text-xs text-rose-500 mt-1 font-medium">{errors.contactName}</p>
                )}
              </div>

              <div>
                <label htmlFor="custody-contact-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  联系电话 <span className="text-rose-500">*</span>
                </label>
                <input
                  id="custody-contact-phone"
                  type="tel"
                  value={custodyInfo.contactPhone}
                  onChange={(e) => update({ contactPhone: e.target.value })}
                  placeholder="请输入手机号码或联系电话"
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white tabular-nums ${
                    errors.contactPhone
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                      : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                  }`}
                />
                {errors.contactPhone && (
                  <p className="text-xs text-rose-500 mt-1 font-medium">{errors.contactPhone}</p>
                )}
              </div>
            </div>

            {/* 联系邮箱（接收报表/回执） */}
            <div>
              <label htmlFor="custody-contact-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                联系邮箱（接收报表/回执）<span className="text-rose-500 ml-0.5">*</span>
              </label>
              <input
                id="custody-contact-email"
                type="email"
                value={custodyInfo.contactEmail}
                onChange={(e) => update({ contactEmail: e.target.value })}
                placeholder="例如：finance@company.com（用于按期接收财务报表与纳税申报回执）"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white ${
                  errors.contactEmail
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                }`}
              />
              {errors.contactEmail && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.contactEmail}</p>
              )}
            </div>

            {/* 联系地址 */}
            <div>
              <label htmlFor="custody-contact-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                联系地址 <span className="text-rose-500">*</span>
              </label>
              <input
                id="custody-contact-address"
                type="text"
                value={custodyInfo.contactAddress}
                onChange={(e) => update({ contactAddress: e.target.value })}
                placeholder="请输入日常联系或纸质凭证/资料寄送地址"
                className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white ${
                  errors.contactAddress
                    ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                }`}
              />
              {errors.contactAddress && (
                <p className="text-xs text-rose-500 mt-1 font-medium">{errors.contactAddress}</p>
              )}
            </div>

            {/* 法定代表人信息：法人姓名、身份证、手机号 */}
            <div className="pt-4 border-t border-slate-100 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">法定代表人信息</span>
                {(custodyInfo.contactName || custodyInfo.contactPhone) && (
                  <button
                    type="button"
                    onClick={() => {
                      update({
                        legalRepName: custodyInfo.contactName || custodyInfo.legalRepName || '',
                        legalRepPhone: custodyInfo.contactPhone || custodyInfo.legalRepPhone || ''
                      });
                      showToast('已同步联系人姓名与手机号至法人信息');
                    }}
                    className="text-[11px] font-semibold text-[#1D6C5E] hover:underline cursor-pointer"
                  >
                    同联系人信息
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="custody-legal-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    法人姓名 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="custody-legal-name"
                    type="text"
                    value={custodyInfo.legalRepName || ''}
                    onChange={(e) => update({ legalRepName: e.target.value })}
                    placeholder="请输入法定代表人姓名"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white ${
                      errors.legalRepName
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                        : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                    }`}
                  />
                  {errors.legalRepName && (
                    <p className="text-xs text-rose-500 mt-1 font-medium">{errors.legalRepName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="custody-legal-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    法人手机号 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="custody-legal-phone"
                    type="tel"
                    value={custodyInfo.legalRepPhone || ''}
                    onChange={(e) => update({ legalRepPhone: e.target.value })}
                    placeholder="请输入法定代表人实名手机号"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white tabular-nums ${
                      errors.legalRepPhone
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                        : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                    }`}
                  />
                  {errors.legalRepPhone && (
                    <p className="text-xs text-rose-500 mt-1 font-medium">{errors.legalRepPhone}</p>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="custody-legal-idcard" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    法人身份证号 <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="custody-legal-idcard"
                    type="text"
                    value={custodyInfo.legalRepIdCard || ''}
                    onChange={(e) => update({ legalRepIdCard: e.target.value })}
                    placeholder="请输入法定代表人 18 位身份证号码"
                    className={`w-full px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition-colors bg-white font-mono tabular-nums ${
                      errors.legalRepIdCard
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                        : 'border-slate-200 focus:border-[#36B39E] focus:ring-2 focus:ring-[#E6F7F2]'
                    }`}
                  />
                  {errors.legalRepIdCard && (
                    <p className="text-xs text-rose-500 mt-1 font-medium">{errors.legalRepIdCard}</p>
                  )}
                </div>
              </div>
            </div>

            {/* 官方渠道核验备注 */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
              <Info className="w-4 h-4 text-[#2AA894] shrink-0 mt-0.5" />
              <span>
                <strong className="text-slate-800">备注：</strong>
                营业执照信息、注册地址、法定代表人信息等，以官方渠道核验结果为准。
              </span>
            </div>
          </div>
        </div>

        {/* ==================== 02 企业状态及协助事项确认 ==================== */}
        <div
          id="sec-custody-status"
          className={`rounded-2xl p-5 sm:p-6 mb-5 border transition-all duration-300 relative overflow-hidden ${
            isStatusConfirmDone
              ? 'border-[#2AA894]/30 bg-gradient-to-br from-[#F7FCFA] via-white to-white shadow-[0_4px_16px_-4px_rgba(42,168,148,0.08)]'
              : 'border-slate-200/80 bg-white hover:border-slate-300'
          }`}
        >
          {/* 左侧轻盈亮条 */}
          {isStatusConfirmDone && (
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[#4ED1BC] to-[#2AA894] opacity-90 shadow-[0_0_6px_rgba(78,209,188,0.3)] z-10" />
          )}
          {/* 右上角柔和微光背景 */}
          {isStatusConfirmDone && (
            <div className="absolute -top-12 -right-12 w-28 h-28 bg-[#E6F7F2]/35 rounded-full blur-2xl pointer-events-none" />
          )}

          <div className="flex items-start justify-between gap-4 mb-4 pb-3 border-b border-slate-100 relative z-10">
            <div>
              <div className="text-xs font-semibold text-[#1D6C5E] mb-0.5">02 · 企业状态及协助事项确认</div>
              <h2 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
                企业当前状态与服务承接范围确认
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                为便于确认后续服务承接范围，委托方确认企业当前状态如下：
              </p>
            </div>

            {isStatusConfirmDone ? (
              <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F7F2] text-[#1D6C5E] border border-[#36B39E]/30 shadow-xs select-none shrink-0">
                <Check className="w-3 h-3 text-[#2AA894] stroke-[3]" />
                <span>已完善</span>
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-medium shrink-0">请逐项确认 *</span>
            )}
          </div>

          <div className="divide-y divide-slate-100 relative z-10">
            {/* 1. 银行基本户开户 */}
            <div className="py-4 first:pt-1">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs sm:text-sm font-bold text-slate-800">
                  1. 银行基本户开户 <span className="text-rose-500">*</span>
                </span>
                {custodyInfo.bankAccountStatus === '未完成，需协助办理' && (
                  <span className="text-[11px] font-medium text-[#1D6C5E]">将纳入后续协助事项</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {OPTIONS_3.map((opt) => {
                  const selected = custodyInfo.bankAccountStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update({ bankAccountStatus: opt })}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                        selected
                          ? 'border-[#36B39E] bg-[#E6F7F2] text-[#1D6C5E] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#36B39E] border-[#36B39E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {errors.bankAccountStatus && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errors.bankAccountStatus}</p>
              )}
            </div>

            {/* 2. 税务报道 */}
            <div className="py-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs sm:text-sm font-bold text-slate-800">
                  2. 税务报道 <span className="text-rose-500">*</span>
                </span>
                {custodyInfo.taxRegistrationStatus === '未完成，需协助办理' && (
                  <span className="text-[11px] font-medium text-[#1D6C5E]">将纳入后续协助事项</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {OPTIONS_3.map((opt) => {
                  const selected = custodyInfo.taxRegistrationStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update({ taxRegistrationStatus: opt })}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                        selected
                          ? 'border-[#36B39E] bg-[#E6F7F2] text-[#1D6C5E] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#36B39E] border-[#36B39E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {errors.taxRegistrationStatus && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errors.taxRegistrationStatus}</p>
              )}
            </div>

            {/* 3. 税务类型 */}
            <div className="py-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs sm:text-sm font-bold text-slate-800">
                  3. 税务类型 <span className="text-rose-500">*</span>
                </span>
                {custodyInfo.taxpayerType === '尚未确认' && (
                  <span className="text-[11px] text-slate-500">专员将在税务报道及核验时为您确认</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {TAX_TYPE_OPTIONS.map((opt) => {
                  const selected = custodyInfo.taxpayerType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update({ taxpayerType: opt })}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                        selected
                          ? 'border-[#36B39E] bg-[#E6F7F2] text-[#1D6C5E] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#36B39E] border-[#36B39E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {errors.taxpayerType && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errors.taxpayerType}</p>
              )}
            </div>

            {/* 4. 社保单位开户 */}
            <div className="py-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs sm:text-sm font-bold text-slate-800">
                  4. 社保单位开户 <span className="text-rose-500">*</span>
                </span>
                {custodyInfo.socialSecurityStatus === '未完成，需协助办理' && (
                  <span className="text-[11px] font-medium text-[#1D6C5E]">将纳入后续协助事项</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {OPTIONS_4.map((opt) => {
                  const selected = custodyInfo.socialSecurityStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update({ socialSecurityStatus: opt })}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                        selected
                          ? 'border-[#36B39E] bg-[#E6F7F2] text-[#1D6C5E] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#36B39E] border-[#36B39E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {errors.socialSecurityStatus && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errors.socialSecurityStatus}</p>
              )}
            </div>

            {/* 5. 公积金单位开户 */}
            <div className="py-4 last:pb-1">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <span className="text-xs sm:text-sm font-bold text-slate-800">
                  5. 公积金单位开户 <span className="text-rose-500">*</span>
                </span>
                {custodyInfo.housingFundStatus === '未完成，需协助办理' && (
                  <span className="text-[11px] font-medium text-[#1D6C5E]">将纳入后续协助事项</span>
                )}
              </div>
              <div className="flex flex-wrap gap-2.5">
                {OPTIONS_4.map((opt) => {
                  const selected = custodyInfo.housingFundStatus === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => update({ housingFundStatus: opt })}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition-all cursor-pointer flex items-center gap-2 ${
                        selected
                          ? 'border-[#36B39E] bg-[#E6F7F2] text-[#1D6C5E] font-semibold shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                          selected
                            ? 'bg-[#36B39E] border-[#36B39E] text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {selected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {errors.housingFundStatus && (
                <p className="text-xs text-rose-500 mt-1.5 font-medium">{errors.housingFundStatus}</p>
              )}
            </div>
          </div>

          {assistNeededCount > 0 && (
            <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-[#1D6C5E] flex items-center justify-between relative z-10">
              <span>已识别 <strong>{assistNeededCount}</strong> 项需班步协助办理事项，将在下一步套餐报价中自动匹配。</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Sticky Action Bar */}
      <div className="fixed left-0 right-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 py-3 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFillDemo}
              className="px-3.5 py-2 rounded-full border border-[#2AA894]/30 bg-[#E6F7F2]/60 hover:bg-[#E6F7F2] text-[#1D6C5E] text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2AA894]" />
              <span>填入示例</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-3.5 py-2 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">清空重置</span>
            </button>
            {onDiscardCurrentService && (
              <button
                type="button"
                onClick={() => setShowDiscardConfirm(true)}
                className="px-3 py-2 rounded-full border border-rose-200/80 bg-rose-50/60 hover:bg-rose-100 text-rose-600 text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer"
                title="未支付前可作废此服务"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden md:inline">作废服务</span>
              </button>
            )}
          </div>

          <button
            type="button"
            id="btn-custody-next-proposal"
            onClick={validateAndSubmit}
            className="px-6 py-2.5 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <span>生成托管方案与报价</span>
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
              作废后，当前未支付的托管登记信息将被清除，您可以随时重新新增企业服务。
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
