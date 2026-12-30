/**
 * 服务类型选择弹窗：「新注册企业 / 企业托管」两张卡片。
 *
 * 2026-12-30 从 TopNavbar 的「新增企业」弹窗抽出来共用（版式与文案逐字照设计稿 TopNavbar）：
 * - 顶栏「新增企业」（2026-12-25 用户要求对齐设计稿）：可关闭 —— 传 `onClose`（X 按钮 + 点遮罩关）；
 * - 首次进入的初始化确认（本地没有主体列表时，确定第一个主体是什么类型，2026-12-30 用户要求）：
 *   **必须选一个** —— 不传 `onClose`，没有 X 按钮、点遮罩也不关。临时主体只在内存里、确认前不落盘，
 *   用户没选就关页面的话，下次进来还是「本地无数据」，弹框会再弹。
 */
import React from 'react';
import { ArrowRight, Building2, ShieldCheck, X } from 'lucide-react';
import type { EnterpriseServiceType } from '../types';

interface ServiceTypeChoiceModalProps {
  /** 点了哪张卡：'registration' = 新注册企业，'custody' = 企业托管 */
  onSelect: (serviceType: EnterpriseServiceType) => void;
  /** 传了才可关闭（X 按钮 + 点遮罩）；不传 = 必须选一个（初始化确认场景） */
  onClose?: () => void;
}

export const ServiceTypeChoiceModal: React.FC<ServiceTypeChoiceModalProps> = ({ onSelect, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose ?? undefined}
    >
      <div
        id="service-type-choice-modal"
        className="bg-white rounded-2xl max-w-xl w-full p-6 border border-slate-200/90 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 mb-5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              选择新增企业服务类型
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              请根据企业当前是否已取得营业执照，选择对应的业务办理流程。
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 transition-colors cursor-pointer shrink-0"
              aria-label="关闭弹窗"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Option 1: 新注册企业 */}
          <button
            type="button"
            id="btn-choose-new-registration"
            onClick={() => onSelect('registration')}
            className="group text-left p-5 rounded-2xl border border-slate-200 hover:border-[#2AA894] bg-white hover:bg-[#F7FCFA] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#E6F7F2] text-[#1D6C5E] flex items-center justify-center mb-3.5 group-hover:bg-[#2AA894] group-hover:text-white transition-colors">
                <Building2 className="w-5 h-5" />
              </div>
              <div className="text-xs text-slate-400 font-medium mb-1">
                尚未设立 · 从零开办
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                新注册企业
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                适用于拟新设立公司，含需求评估、工商核名网申、营业执照及芯片五章领办，并可一站式搭配财税开户服务。
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[#1D6C5E]">
              <span>进入新企业设立</span>
              <ArrowRight className="w-4 h-4 text-[#2AA894] group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* Option 2: 企业托管 */}
          <button
            type="button"
            id="btn-choose-custody"
            onClick={() => onSelect('custody')}
            className="group text-left p-5 rounded-2xl border border-[#2AA894]/40 hover:border-[#2AA894] bg-[#F8FCFB] hover:bg-[#F0FAF7] transition-all cursor-pointer flex flex-col justify-between gap-4"
          >
            <div>
              <div className="w-10 h-10 rounded-xl bg-[#2AA894] text-white flex items-center justify-center mb-3.5 shadow-xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div className="text-xs text-[#1D6C5E] font-medium mb-1">
                已有营业执照 · 不含公司注册
              </div>
              <h3 className="text-base font-bold text-slate-900 mb-2">
                企业托管
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                去除工商注册流程，直接确认委托方信息与企业现状，提供零申报与全年无忧托管套餐，并可协助开立银行/税务/社保公积金账户。
              </p>
            </div>

            <div className="pt-3 border-t border-[#2AA894]/15 flex items-center justify-between text-xs font-semibold text-[#1D6C5E]">
              <span>进入企业托管登记</span>
              <ArrowRight className="w-4 h-4 text-[#2AA894] group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
};