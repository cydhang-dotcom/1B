/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { RegistrationPlan, PaymentOrder, EnterpriseServiceType, CustodyInfoData, CustodyLicenseFile, CustodyLicenseOcr, CustodySignState } from '../types';
import type { CustodySignFlow } from '../custodyApi';
import {
  FileText,
  CheckCircle2,
  ShieldCheck,
  Lock,
  CreditCard,
  QrCode,
  Download,
  Printer,
  ArrowRight,
  ArrowLeft,
  Building2,
  Award,
  Check,
  Receipt,
  ExternalLink,
  MessageSquare,
  Clock,
  HelpCircle,
  X,
  AlertCircle,
  Sparkles,
  ChevronRight,
  FileEdit,
  Trash2,
  Info,
  Copy,
  Landmark,
  PenTool,
  Upload,
  FileCheck2,
  Image as ImageIcon
} from 'lucide-react';

import { registrationStorageKey } from '../registration/defaultData';
import { agentCardOf } from '../registration/contactInfo';
import { useRegistrationContact } from '../registration/useRegistrationContact';
import { fillDetailsOpenUrl } from '../stepRoute';
import { PayQrCode } from '../../payment/PayQrCode';
import { useWechatNativePay } from '../../payment/useWechatNativePay';
import { useCustomerServiceQr } from '../../hooks/useCustomerServiceQr';

interface AgreementAndPaymentStepProps {
  /** 当前主体 id：申报表存档按主体各一份，读「是否已提交」要用它 */
  appId: string;
  plan: RegistrationPlan;
  order: PaymentOrder;
  onUpdateOrder?: (order: PaymentOrder | ((prev: PaymentOrder) => PaymentOrder)) => void;
  /**
   * 查单确认已支付：把**这份付过款的订单**交回 App。
   *
   * 必须把订单带上：App 除了解锁服务群，还要把「已支付」写回**主体记录里的订单摘要**
   * —— 顶栏下拉的状态徽标 / 「作废服务」入口、以及支付成功页新开填报页的深链放行条件
   * （`allowsFillDetailsIntent`）读的都是那份摘要，光改运行时那份 `order` 它们都看不到
   * （2026-10 修：付完款顶栏仍显示「待支付」）。
   */
  onPaymentSuccess?: (paidOrder: PaymentOrder) => void;
  onBack: () => void;
  /** 申报资料是否已提交，决定清单里第一项的完成态与「查看/修改申报资料」入口 */
  isDetailsSubmitted?: boolean;
  /**
   * 这一页该显示「支付成功」还是「待支付」：由 App 按 `showsPaidView(orderPaid, detailsSubmitted)`
   * 算好传进来（申报资料已提交 ⇒ 必然付过款，刷新时不必等查单）。不传就只看订单状态
   */
  paidView?: boolean;
  /**
   * 进入第 5 步「企业注册申报资料填报」：清单里第一项（申报资料填报）的入口，
   * 提交后回来看/改也是它。**现在这两个按钮改在新标签页打开**（见
   * `openFillDetailsInNewTab`），这个回调只剩「弹窗被拦时退回同页跳转」这一条用途；
   * 第 4 步服务群那边的入口仍是同页跳转。
   * **支付成功后不再往第 4 步服务群引流** —— 付款后该做的是填申报资料（与 copreg 主线一致），
   * 服务群仍在导航里可直达，只是不再是这一页的主按钮。
   */
  onProceedToFillDetails?: () => void;
  /** 第 1 步诊断接口返回的委托单号：下单时的业务关联 id（busUnionId）。没有它下不了单 */
  busUnionId?: string;
  /**
   * **这一单的分享人**（`plan_record.shareUserUuid`，建单时存下的）：「微信扫码咨询」弹窗按它
   * 查专属客服码，开新标签页时也把它带过去（新标签页读的还是同一份本地凭据）。
   * 空串 = 这单没有分享人（自然流量 / 老单没存过）→ 弹窗显示通用客服码。
   */
  shareUserUuid?: string;
  /**
   * ===== 企业托管线 props（设计稿 :40-54 原样；本地 App.tsx 已接线）=====
   * 托管线单号由 App 从 custody_draft 带出、经 busUnionId 传入（规格 §2.1）：扫码下单/查单挂在它上；
   * 上传执照与法大大签约（接口文档 2026-12-29）认 scbUuid，签约动作仍由 App 内部持有；
   * scbUuid 另经 custodyScbUuid 传入只为 hero「订单编号」卡展示（托管查单不回传 orderNo）。
   */
  serviceType?: EnterpriseServiceType;
  /** 开户单编号 scbUuid（托管线展示用；注册线不传） */
  custodyScbUuid?: string;
  /** 托管登记信息（CustodyInfoStep 采集）；注册线为 null */
  custodyInfo?: CustodyInfoData | null;
  /**
   * 托管线「上传营业执照」步骤已上传的执照文件（设计稿 17765b3）：fileName/previewUrl 是本地展示，
   * fileUuid/ocr 是服务端上传 + OCR 识别后由 App 回填的（2026-12-29 起真上传）。
   */
  businessLicense?: CustodyLicenseFile;
  /**
   * 上传营业执照回调：本组件交真实 File + 本地拼好的 draft 信息，App 负责 multipart 真上传
   * （接口文档 §一）并把 fileUuid/ocr 写进主体记录；成功 resolve OCR 结果、供弹窗展示核对。
   * 抛错 = 上传/识别失败（弹窗保持打开、展示中文原因）。
   */
  onUploadBusinessLicense?: (file: File, draft: CustodyLicenseFile) => Promise<CustodyLicenseOcr>;
  /** 法大大签约状态快照（App 按主体记录传入；注册线 / 没发起过为 undefined） */
  custodySign?: CustodySignState;
  /** 《企业服务委托单》是否已电子签署（App 按主体记录传入） */
  isAgreementSigned?: boolean;
  /** 签署时间（展示用） */
  agreementSignedAt?: string;
  /**
   * 确认签署《企业服务委托单》回调（协议 modal footer 托管分支用）；**异步**：走法大大 init 接口
   * （幂等），resolve 前端动作（auth/sign/signed/party-b/failed）；auth/sign 由 App 同页跳转 H5；
   * 失败抛错、由调用方 catch 后保持弹窗打开。
   */
  onSignAgreement?: () => Promise<CustodySignFlow>;
  /** 查询签约状态回调（挂载 / 窗口聚焦 / 乙方盖章中轮询 / 手动刷新用）；未发起过 resolve null；失败抛错 */
  onRefreshSignStatus?: () => Promise<CustodySignFlow | null>;
  /** 编辑托管登记信息回调（信息卡「修改信息」/清单「查看/修改托管登记」入口） */
  onEditCustodyInfo?: () => void;
  /**
   * 作废当前服务回调。设计稿 props 里有（:54），本地 App 暂未传 →
   * 作废按钮/确认 modal 照设计稿移植，但守卫（onDiscardCurrentService 存在）使本地不可达。
   */
  onDiscardCurrentService?: () => void;
}

export const AgreementAndPaymentStep: React.FC<AgreementAndPaymentStepProps> = ({
  appId,
  plan,
  order,
  onUpdateOrder,
  onPaymentSuccess,
  onBack,
  isDetailsSubmitted,
  paidView,
  onProceedToFillDetails,
  busUnionId,
  shareUserUuid,
  serviceType = 'registration',
  custodyInfo,
  businessLicense,
  onUploadBusinessLicense,
  custodySign,
  custodyScbUuid,
  isAgreementSigned = false,
  agreementSignedAt,
  onSignAgreement,
  onRefreshSignStatus,
  onEditCustodyInfo,
  onDiscardCurrentService
}) => {
  const isCustody = serviceType === 'custody';
  const isZeroCustody = plan?.selectedTier === 'custody_zero';
  const isPaid = paidView ?? order?.status === 'paid';
  // 营业执照上传状态（设计稿 17765b3）：托管线付款后先传执照（第 2 步）再签协议（第 3 步），
  // 三项齐了官方核验建档才启动
  const hasLicense = Boolean(businessLicense);
  const allCustodyPrereqsDone = isPaid && hasLicense && isAgreementSigned;
  // 法大大签约进度（托管线）：'0' 未发起 | '10' 待实名/待签署 | '20' 乙方自动签中 | '30' 已完成 | '40' 失败 | '50' 作废
  const signStatus = custodySign?.status ?? '0';

  /**
   * 「申报资料填报」/「查看/修改申报资料」→ **在新标签页打开**填报页。
   *
   * 为什么不直接在同页跳：填报要填很久，用户经常要对着方案 / 协议 / 材料来回看，
   * 开新标签页能把支付成功页留在原地。
   *
   * 新标签页只会按本地证据落点（地址栏不指挥页面），所以地址里带一个显式意图
   * `?open=fill-details`；付过款才会被认（见 stepRoute.ts 的 openIntentOf）。
   * 分享人（这一单的）也跟着地址过去：地址栏里那份**不是**客服码的依据（那是 `plan_record`），
   * 带上它是为了让新标签页仍持有同一条链接的上下文 —— 在那边（或绕回来）再建新单时，
   * 归属还认得出是谁带来的。
   * 万一被浏览器拦了弹窗（返回 null），退回原来的同页跳转，别让按钮变成没反应。
   */
  const openFillDetailsInNewTab = () => {
    const url = fillDetailsOpenUrl(window.location.origin, window.location.pathname, shareUserUuid);
    // ⚠️ **不能带 `noopener`**：带它时 `window.open` 一律返回 null，就分不清「开成功」和
    // 「被弹窗拦截」了 —— 于是每次都走下面的兜底、把原网页也跳走（踩过）。
    // 新窗口与本站同源，开成功后再手动断开 opener 即可。
    const opened = window.open(url, '_blank');
    if (opened) {
      try {
        opened.opener = null;
      } catch {
        /* 拿不到引用（个别浏览器）就算了，同源页面风险可忽略 */
      }
      return;
    }
    // 真被拦（返回 null）才退回同页跳转，别让按钮变成没反应
    if (onProceedToFillDetails) onProceedToFillDetails();
  };

  // 填报状态以持久化的那份申报存档为准：App 的 state 只在本次会话里有效，
  // 刷新后它从 localStorage 恢复，这里再兜一层，保证清单不会退回「待填报」。
  // 多主体：读的是**当前主体**那份申报表（键里带 appId）
  const [localSubmitted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(registrationStorageKey(appId));
      if (!saved) return false;
      const parsed = JSON.parse(saved) as { status?: string };
      return parsed.status === 'submitted';
    } catch {
      return false;
    }
  });

  const effectiveSubmitted = Boolean(isDetailsSubmitted || localSubmitted);

  /**
   * 头部卡片的「经办人姓名 / 经办联系电话」：**申报资料里填了联系人就取联系人的**，
   * 没填才退回订单上查单带回来的手机号 / 破折号（姓名一直没采集过，所以以前那格总是破折号）。
   * 填报页是新标签页开的，那边一保存草稿这里就通过 storage 事件跟着更新，见 useRegistrationContact。
   */
  const contact = useRegistrationContact(appId, effectiveSubmitted);
  const agentCard = agentCardOf(contact, order || {});

  const formatMoney = (val?: number | null) => {
    if (val === undefined || val === null || isNaN(val)) return '0';
    return val.toLocaleString();
  };

  const finalPrice = plan?.finalPrice ?? order?.amount ?? 0;
  const totalOriginal = plan?.totalOriginal ?? 8180;
  const totalDiscount = plan?.totalDiscount ?? (totalOriginal - finalPrice);
  const items = plan?.items || [];

  // Agreement confirmation state
  const [hasAgreed, setHasAgreed] = useState(true);
  const [showAgreementModal, setShowAgreementModal] = useState(false);
  const [showServiceContentModal, setShowServiceContentModal] = useState(false);
  const [showWecomModal, setShowWecomModal] = useState(false);

  // 「微信扫码咨询」弹窗里的专属顾问企微码：点开才去查，查到专属码用它，查不到用通用兜底图。
  // 查的是**这一单的**分享人（props 从 plan_record 来），不是地址栏 —— 见 useCustomerServiceQr 的注释
  const wecomQr = useCustomerServiceQr(showWecomModal, shareUserUuid);

  // Payment method
  // 支付方式：目前只有微信（支付方式选择区里支付宝那一项先注释掉了），所以 'alipay'
  // 这一支暂时选不到；收银台与实付金额那几处三元判断都保留着它，接入支付宝时不用改。
  const [payMethod, setPayMethod] = useState<'wechat' | 'alipay'>(
    order.paymentMethod === 'alipay' ? 'alipay' : 'wechat'
  );

  // Cashier modal (直接支付)
  const [showPayModal, setShowPayModal] = useState(false);

  // ===== 企业托管线 state 与 handlers（设计稿原样 + 本地契约适配）=====
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Custody inline payment & signing states
  const [custodyPayTab, setCustodyPayTab] = useState<'scan' | 'bank'>(
    order.paymentMethod === 'bank' ? 'bank' : 'scan'
  );
  // 扫码渠道只留微信（2026-12-28 用户拍板）：真实接口是微信 Native（规格 §2.3，codeUrl 是
  // weixin:// 协议），支付宝出不了码；设计稿的微信/支付宝切换器随之移除（注册线支付宝同样未开放）
  const [isProcessingCustodyPay, setIsProcessingCustodyPay] = useState(false);
  const [showCustodyPayModal, setShowCustodyPayModal] = useState(false);
  const [signConfirmChecked, setSignConfirmChecked] = useState(true);

  // ===== 上传营业执照弹窗 state（设计稿 17765b3，托管第 2 步）=====
  const [showLicenseModal, setShowLicenseModal] = useState(false);
  const [draftLicense, setDraftLicense] = useState<CustodyLicenseFile | null>(null);
  const [localLicensePreviewUrl, setLocalLicensePreviewUrl] = useState<string | null>(null);
  const [isDraggingLicense, setIsDraggingLicense] = useState(false);
  const licenseInputRef = useRef<HTMLInputElement>(null);
  /** 待上传的真实文件（接口只收 jpg/png ≤10MB，multipart 要原始 File） */
  const [licenseFile, setLicenseFile] = useState<File | null>(null);
  /** 上传在途：确认按钮与 dropzone 交互禁用 */
  const [isUploadingLicense, setIsUploadingLicense] = useState(false);
  /** OCR 识别结果：上传成功后在弹窗内展示、供用户核对；重新打开弹窗时从主体记录回填 */
  const [licenseOcr, setLicenseOcr] = useState<CustodyLicenseOcr | null>(null);
  /** 本次弹窗会话是否真上传过（「完成」按钮只在上传过时 toast，纯查看时静默关闭） */
  const licenseUploadedInSessionRef = useRef(false);

  const openCustodyPayModal = (tab: 'scan' | 'bank') => {
    setCustodyPayTab(tab);
    setShowCustodyPayModal(true);
    // 扫码接真实微信 Native 收银台（规格 §2.3）：开弹窗即出码由用户点击触发（StrictMode 下
    // 不会像 mount 自动下单那样出两个订单）；已有单（相位不是 idle）就沿用现码，不重复下单
    if (tab === 'scan' && pay.phase === 'idle') {
      startCustodyScanPay();
    }
  };

  // ===== 上传营业执照 handlers（设计稿 17765b3；2026-12-29 起真上传 + 服务端 OCR，接口文档 §一）=====
  const openLicenseModal = () => {
    setDraftLicense(businessLicense || null);
    setLocalLicensePreviewUrl(businessLicense?.previewUrl || null);
    setLicenseFile(null);
    setLicenseOcr(businessLicense?.ocr ?? null);
    licenseUploadedInSessionRef.current = false;
    setIsUploadingLicense(false);
    setShowLicenseModal(true);
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const handleLicenseFileSelect = (file: File) => {
    // 接口文档 §一：仅支持 jpg/jpeg/png、不超过 10MB（PDF/WEBP 服务端不收）
    const isValidType = /^image\/(jpeg|png)$/i.test(file.type) || /\.(jpe?g|png)$/i.test(file.name);
    if (!isValidType) {
      showToast('仅支持上传 JPG、PNG 格式的营业执照图片');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('营业执照图片大小不能超过 10MB，请压缩后重新上传');
      return;
    }

    const now = new Date().toLocaleString('zh-CN', { hour12: false });
    const baseFile: CustodyLicenseFile = {
      fileName: file.name,
      fileSize: formatFileSize(file.size),
      uploadedAt: now
    };

    // 现在全是图片：本地预览 + 留真实 File 待上传；选了新文件就清掉上一次的识别结果
    setLicenseFile(file);
    setLicenseOcr(null);
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : undefined;
      setLocalLicensePreviewUrl(result || null);
      // 只有紧凑的 dataURL 才落盘：主体列表是一个 localStorage 键，整张大图会挤爆配额
      setDraftLicense({
        ...baseFile,
        previewUrl: result && result.length <= 360000 ? result : undefined
      });
    };
    reader.readAsDataURL(file);
  };

  /** 确认上传：multipart 真上传 + 服务端 OCR；成功后识别结果展示在弹窗内供核对，「完成」再关 */
  const handleConfirmLicenseUpload = async () => {
    if (isUploadingLicense) return;
    if (!draftLicense || !licenseFile) {
      showToast('请先选择营业执照图片');
      return;
    }
    if (!onUploadBusinessLicense) return;
    setIsUploadingLicense(true);
    try {
      const ocr = await onUploadBusinessLicense(licenseFile, draftLicense);
      setLicenseOcr(ocr);
      licenseUploadedInSessionRef.current = true;
    } catch (err) {
      // 上传/识别失败（OCR 不清晰、信用代码校验位不过等）：弹窗保持打开，展示接口给的中文原因
      showToast(err instanceof Error ? err.message : '营业执照上传失败，请稍后重试');
    } finally {
      setIsUploadingLicense(false);
    }
  };

  /** 弹窗「完成」：本次真上传过才 toast 引导下一步，纯查看已有执照时静默关闭 */
  const handleLicenseModalDone = () => {
    setShowLicenseModal(false);
    if (!licenseUploadedInSessionRef.current) return;
    showToast(
      isPaid
        ? isAgreementSigned
          ? '营业执照已更新！官方渠道核验与托管建档已启动'
          : '营业执照上传成功！请继续完成第 3 步《企业服务委托单》签署'
        : '营业执照已上传！请完成第 1 步付款后继续签署服务协议'
    );
  };

  /**
   * 协议弹窗「确认并签署 / 重新发起签署」点击：走法大大 init（幂等）。
   * auth/sign：App 已同页跳转一次性 H5，关弹窗即可；signed/party-b：关弹窗 + toast；
   * 失败：弹窗保持打开、展示中文原因（不标已签 —— 服务端没记录就是没记录）。
   */
  const handleCustodySignClick = async () => {
    // 40/50 重新发起：用户之前已确认过协议内容，不再要求勾选
    if (signStatus !== '40' && signStatus !== '50' && !signConfirmChecked) {
      showToast('请先勾选确认同意《企业服务委托单》内容');
      return;
    }
    if (!onSignAgreement) return;
    try {
      const flow = await onSignAgreement();
      if (flow.action === 'auth' || flow.action === 'sign') {
        // App 已新窗口打开法大大一次性 H5（被拦则退回同页跳转）；关弹窗避免残留 UI
        setShowAgreementModal(false);
        return;
      }
      if (flow.action === 'signed') {
        setHasAgreed(true);
        setShowAgreementModal(false);
        showToast(
          isPaid && hasLicense
            ? '《企业服务委托单》签署成功！官方渠道核验与托管建档已启动'
            : !isPaid
            ? '《企业服务委托单》已签署！请完成第 1 步付款及第 2 步上传营业执照'
            : '《企业服务委托单》已签署！请完成第 2 步上传营业执照以启动核验建档'
        );
        return;
      }
      if (flow.action === 'party-b') {
        setShowAgreementModal(false);
        showToast('甲方签署已完成，乙方正在自动盖章，请稍后查看签署结果');
        return;
      }
      // failed：init 幂等会自动重发、不该返回该态；防御性保持弹窗打开
      showToast('签署服务暂未就绪，请稍后重试');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '签署失败，请稍后重试');
    }
  };

  // Bank transfer account details for custody
  const BANK_RECEIVER = {
    accountName: '班步企业管理服务有限公司',
    accountNo: '7559 6281 4310 908',
    bankName: '招商银行股份有限公司深圳高新园支行',
    bankCode: '308584001053'
  };
  const transferRemark = `${custodyInfo?.companyName?.trim() || '委托企业全称'} ${order.orderNo}`;

  const handleCopyText = (text: string, successMsg: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(successMsg),
        () => showToast(successMsg)
      );
    } else {
      showToast(successMsg);
    }
  };

  /**
   * 银行对公转账登记（2026-12-28 用户拍板：保留页签、确认后**不标已支付**）。
   * 规格只定义了微信扫码接口族（§2.3/§2.4），对公转账没有核账接口 —— 所以这里如实
   * 「登记、等财务核账」：订单保持 pending（只记支付方式）、不发 onPaymentSuccess，
   * 服务要等财务核账到账才启动；签署不受影响（签署本来就不依赖已支付）。
   * 扫码分支（假「确认已完成支付」）随真实收银台接入一并移除。
   * 执照上传不要求已支付（设计稿允许先传执照后付款），故 toast 里引导可先上传。
   */
  const handleCustodyBankTransfer = () => {
    setIsProcessingCustodyPay(true);
    setTimeout(() => {
      setIsProcessingCustodyPay(false);
      setShowCustodyPayModal(false);

      // 只登记支付方式：status 维持原样（pending），财务核账后由服务端/查单置为已支付
      if (onUpdateOrder) {
        onUpdateOrder({ ...order, paymentMethod: 'bank' });
      }

      showToast('已登记银行对公转账信息，财务核账到账后服务即启动；可先上传营业执照，《企业服务委托单》可继续签署');
    }, 650);
  };

  const custodyPayMethodLabel =
    order?.paymentMethod === 'bank'
      ? '银行对公转账'
      : order?.paymentMethod === 'alipay'
      ? '支付宝扫码'
      : '微信扫码';

  /**
   * 微信 Native 收银台：下单出码 + 轮询查单，只有服务端说已支付才算成功。
   *
   * 这里**没有任何「演示完成支付」的按钮**：不付款就标成已支付是假的终态，
   * 接了真实接口之后不能再留。下单也不会自动触发（见 hook 注释：StrictMode 下会出两个订单），
   * 只能由「立即支付」这一次点击发起。
   */
  const pay = useWechatNativePay();

  // Toast message
  const [toast, setToast] = useState<string | null>(null);
  /**
   * 提示。上一条的定时器要清掉：连着两条提示时，前一条的定时器会提前把后一条清掉，
   * 用户就看不到真正要紧的那句（填报页踩过，这里同款修法）。
   */
  const toastTimerRef = useRef<number | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  };
  useEffect(
    () => () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    },
    []
  );

  // ===== 法大大签约状态查询（托管线，接口文档 §三）=====
  /**
   * 回调经 ref 取最新：App 传的是内联函数，effect 直接依赖它每次渲染都会重跑
   * （监听器反复卸载重挂）。静默查询：自动场景（挂载/聚焦/轮询）失败不 toast，
   * 手动刷新（弹窗里「刷新状态」）失败才展示原因。
   */
  const refreshSignStatusRef = useRef(onRefreshSignStatus);
  refreshSignStatusRef.current = onRefreshSignStatus;
  const silentRefreshSignStatus = async (manual = false) => {
    const fn = refreshSignStatusRef.current;
    if (!fn) return;
    try {
      await fn();
      if (manual) showToast('签约状态已更新');
    } catch (err) {
      if (manual) showToast(err instanceof Error ? err.message : '签约状态查询失败，请稍后重试');
    }
  };

  // 挂载查一次 + 窗口聚焦查一次（法大大实名/签署 H5 回跳后恢复状态）；未支付或已签署不查
  useEffect(() => {
    if (!isCustody || !isPaid || isAgreementSigned) return;
    void silentRefreshSignStatus();
    const onFocus = () => {
      void silentRefreshSignStatus();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
    // silentRefreshSignStatus 经 ref 读最新回调，不进依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCustody, isPaid, isAgreementSigned]);

  // 乙方自动签中（'20'）每 5 秒轮询；签完（isAgreementSigned 翻真）后 effect 清理自动停
  useEffect(() => {
    if (!isCustody || isAgreementSigned || custodySign?.status !== '20') return;
    const timer = window.setInterval(() => {
      void silentRefreshSignStatus();
    }, 5000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCustody, isAgreementSigned, custodySign?.status]);

  /**
   * 托管扫码支付：真实微信 Native 下单（规格 §2.3，报文带 serviceType='custody' 供服务端
   * 走托管价目复核与服务群分流）。三道闸同注册线 handleStartPayment：接口已开通 / 有单号 /
   * 只由用户点击触发。pay.create 与 pay.restart 是同一个函数：已有单时再调 = 重新出码。
   */
  const startCustodyScanPay = () => {
    if (!pay.configured) {
      // 路径没配就别开一个只有空气的收银台
      showToast('在线支付尚未开通，请联系专属顾问完成付款');
      return;
    }
    if (!busUnionId) {
      // 没有单号下不了单：托管单号在第 1 步建单时由 custody-create 给出（规格 §2.1）
      showToast('缺少委托单号，请返回第 1 步重新生成方案');
      return;
    }
    void pay.create({ payAmount: plan.finalPrice, busUnionId, serviceType: 'custody' });
  };

  // Triggered when user clicks "立即支付"
  const handleStartPayment = () => {
    if (!hasAgreed) {
      showToast(isCustody ? '请先勾选同意《企业服务委托协议》' : '请先勾选同意《委托代理服务协议》');
      return;
    }
    if (!pay.configured) {
      // 路径没配就别开一个只有空气的收银台
      showToast('在线支付尚未开通，请联系专属顾问完成付款');
      return;
    }
    if (!busUnionId) {
      // 没有单号下不了单：服务端要靠它认这笔委托单（单号在第 1 步生成方案时由服务端给出）
      showToast('缺少委托单号，请返回第 1 步重新生成方案');
      return;
    }

    setShowPayModal(true);
    // 一次点击只发一次：hook 的 creating 相位会把按钮挡住，服务端没有去重键
    void pay.create({ payAmount: plan.finalPrice, busUnionId });
  };

  /**
   * 查单确认已支付（`phase === 'paid'`）才落订单与后续解锁。
   * 订单号 / 支付时间取查单返回的值；服务端没给就留空，前端不自己编。
   *
   * 两个回调**都要发**：`onUpdateOrder` 只改本页的运行时订单，`onPaymentSuccess` 让 App 把
   * 这份订单写进主体记录里的摘要 —— 顶栏（多主体下拉的状态徽标 / 「作废服务」入口）与
   * 支付成功页新开填报页的深链放行条件读的都是那份摘要。少发后者就是 2026-10 修的那个 bug。
   */
  useEffect(() => {
    if (pay.phase !== 'paid' || order.status === 'paid') return;

    const updatedOrder: PaymentOrder = {
      ...order,
      orderNo: pay.paidOrder?.orderNo || order.orderNo,
      status: 'paid',
      paidAt: pay.paidOrder?.payTime || new Date().toLocaleString('zh-CN', { hour12: false }),
      // 手机号只有服务端知道（本地不落）：查单带回 mobile 才补得上
      contactPhone: pay.paidOrder?.mobile || order.contactPhone,
      paymentMethod: payMethod,
      amount: plan.finalPrice
    };

    if (onUpdateOrder) onUpdateOrder(updatedOrder);
    // 带上这份订单：App 要把它写进主体记录的订单摘要（顶栏徽标 / 深链放行都读那份）
    if (onPaymentSuccess) onPaymentSuccess(updatedOrder);
    setShowPayModal(false);
    // 托管收银台是同一个 pay 实例：托管支付弹窗开着时一并收掉
    setShowCustodyPayModal(false);

    showToast(
      isCustody
        ? '扫码支付成功！可开具企业发票用于公司报销，请继续上传营业执照'
        : '支付成功！委托代办已生效，已生成专属服务清单与企微顾问'
    );
  }, [pay.phase, pay.paidOrder, order, payMethod, plan.finalPrice]);

  /**
   * 支付成功页「服务进度状态与办理清单」里的事项。
   *
   * **只有第 1 项**（申报资料填报与合规初审）：它才是这个页面真有功能的一件事（唯一的入口就是它，
   * 提交后状态与按钮都跟着它变）。原来还排着 2~7 项（市监送审 / 刻章 / 银行开户 / 税种核定 /
   * 记账托管 / 社保公积金），**那些功能目前都没有**，列在这里等于承诺了做不到的事 ——
   * 2026-10-08 按用户要求删掉，只留这一项。
   */
  // 适配：本地注册线清单有意只有 1 项（上方注释，2026-10-08 用户删减 2~7 项），不能换成设计稿 :373-436 的
  // registrationChecklistItems（7 项）；仅把变量改名为 registrationChecklistItems 以承接设计稿 :438 的三元，数组内容一字不动。
  const registrationChecklistItems = [
    {
      title: '企业注册申报资料在线填报与合规初审',
      desc: effectiveSubmitted
        ? '已成功提交企业名称排查、股东股权架构、主要管理人员实名信息及经营场所证明。专属顾问正在进行合规初核，预计 2 小时内完成并对接网申审批系统。'
        : '在线登记企业备选字号、股东股权架构、主要人员实名信息及经营场所证明。专属顾问在您提交后 2 小时内完成合规审核并推进后续各项审批。',
      status: effectiveSubmitted ? 'completed' : 'in_progress',
      statusLabel: effectiveSubmitted ? '已完成填报 · 专员初审中' : '进行中 · 待填报',
      dept: effectiveSubmitted ? '已提交 · 企服专员初核中' : '独立专项填报模块 / 经办人在线录入',
      time: effectiveSubmitted ? '已提交（正在初核）' : '核心前置任务（约 10~15 分钟）',
      isPrereq: !effectiveSubmitted
    },
  ];

  // Checklist items for enterprise custody:
  // 1. 支付企业托管服务费用 -> 2. 上传营业执照 -> 3. 签署《企业服务委托单》服务协议 -> 4. 官方渠道核验企业资质与托管建档 -> 5~8 后续承接
  const custodyChecklistItems: Array<{
    stepKey?: 'custody_pay' | 'custody_license' | 'custody_sign' | 'custody_verify';
    title: string;
    desc: string;
    status: string;
    statusLabel: string;
    dept: string;
    time: string;
    isPrereq: boolean;
  }> = [
    {
      stepKey: 'custody_pay',
      title: `支付企业托管服务费用（¥${formatMoney(finalPrice)}）`,
      desc: isPaid
        ? order.paymentMethod === 'bank'
          ? `已选择银行对公转账并提交核账（备注：${transferRemark}），财务确认到账后自动同步付款回执至联系邮箱。`
          : `已完成${custodyPayMethodLabel}支付（实付 ¥${formatMoney(order?.amount ?? finalPrice)}），支持开具企业抬头增值税发票及付款凭证用于公司报销。`
        : '支持微信/支付宝扫码支付（个人垫付后可凭发票向公司报销）或银行对公转账，请任选一种方式完成付款。',
      status: isPaid ? 'completed' : 'in_progress',
      statusLabel: isPaid
        ? order.paymentMethod === 'bank'
          ? '已转账 · 财务核账中'
          : '已完成支付'
        : '进行中 · 待支付',
      dept: isPaid
        ? order.paymentMethod === 'bank'
          ? '银行对公转账'
          : `${custodyPayMethodLabel} · 支持公司报销`
        : '扫码支付 / 银行对公转账',
      time: isPaid ? order.paidAt || '已完成' : '请先选择支付方式',
      isPrereq: !isPaid
    },
    {
      stepKey: 'custody_license',
      title: '上传营业执照',
      desc: hasLicense
        ? `已上传营业执照【${businessLicense?.fileName}】（${businessLicense?.fileSize}）${businessLicense?.ocr?.companyName ? `，识别企业名称：${businessLicense.ocr.companyName}` : ''}，将用于官方渠道核验企业资质及建立标准托管档案。`
        : '请上传企业最新版营业执照正本或副本高清照片（支持 JPG、PNG 格式、10MB 以内），上传后系统自动识别工商注册信息，用于核验主体信息及托管建档。',
      status: hasLicense ? 'completed' : isPaid ? 'in_progress' : 'waiting',
      statusLabel: hasLicense
        ? businessLicense?.ocr
        ? '已上传 · 已识别'
        : '已上传'
        : isPaid
        ? '进行中 · 待上传'
        : '待支付后上传',
      dept: '证照原件照片（JPG/PNG）',
      time: hasLicense ? businessLicense?.uploadedAt || '已上传' : isPaid ? '预计 1 分钟' : '支付后上传',
      isPrereq: isPaid && !hasLicense
    },
    {
      stepKey: 'custody_sign',
      title: '签署《企业服务委托单》服务协议',
      desc: isAgreementSigned
        ? `已完成《企业服务委托单》电子签署，明确委托方信息、服务范围、资料授权及企业现状确认，具有同等法律效力。`
        : signStatus === '20'
        ? '甲方签署已完成，乙方（上海班步企程科技有限公司）正在自动盖章，一般几分钟内完成，可稍后回来查看结果。'
        : signStatus === '40' || signStatus === '50'
        ? '上次签署未完成（拒签/撤销/签章失败或已作废），点击右侧「签署服务协议」可重新发起。'
        : '确认《企业服务委托单》中的委托方信息、托管服务内容、标准价格、企业现状及双方责任条款并完成在线签署。',
      status: isAgreementSigned ? 'completed' : isPaid && hasLicense ? 'in_progress' : 'waiting',
      statusLabel: isAgreementSigned
        ? '已签署生效'
        : signStatus === '20'
        ? '乙方盖章中'
        : signStatus === '40' || signStatus === '50'
        ? '未完成 · 可重新发起'
        : isPaid && hasLicense
        ? '进行中 · 待签署'
        : isPaid
        ? '上传执照后签署'
        : '待支付与传执照后签署',
      dept: '电子委托协议',
      time: isAgreementSigned
        ? agreementSignedAt || '已签署'
        : isPaid && hasLicense
        ? '预计 1 分钟'
        : '上传执照后签署',
      isPrereq: isPaid && hasLicense && !isAgreementSigned
    },
    {
      stepKey: 'custody_verify',
      title: '官方渠道核验企业资质与托管建档',
      desc: allCustodyPrereqsDone
        ? `专属会计师正在通过官方渠道核验【${custodyInfo?.companyName || '委托企业'}】营业执照信息、注册地址及法定代表人信息，核验完成后立即建立标准托管档案（无需重复填报设立资料）。`
        : `【前置条件：完成支付、上传营业执照并签署服务协议后启动】由专属会计师通过官方渠道核验【${custodyInfo?.companyName || '委托企业'}】营业执照、注册地址及法定代表人信息并建立标准托管档案。`,
      status: allCustodyPrereqsDone ? 'in_progress' : 'waiting',
      statusLabel: allCustodyPrereqsDone ? '进行中 · 官方核验建档' : '完成前三步后启动',
      dept: '专属财税团队',
      time: allCustodyPrereqsDone ? '预计 2 小时内完成' : '签约后 2 小时内',
      isPrereq: allCustodyPrereqsDone
    },
    {
      title: '银行基本户开户状态确认与协助',
      desc:
        custodyInfo?.bankAccountStatus === '已完成'
          ? '委托方确认银行基本户已开立，后续由会计师直接对接对公账户回单与银企对账。'
          : custodyInfo?.bankAccountStatus === '未完成，需协助办理'
          ? '委托方确认需协助办理，专属顾问将对接合作商业银行绿色通道预约开立基本户。'
          : '委托方确认自行办理基本户开户，开立完成后将基本户信息表同步给专属会计师即可。',
      status: custodyInfo?.bankAccountStatus === '已完成' ? 'completed' : 'waiting',
      statusLabel:
        custodyInfo?.bankAccountStatus === '已完成'
          ? '已完成 · 无需协助'
          : custodyInfo?.bankAccountStatus === '未完成，需协助办理'
          ? '待协助办理'
          : '自行办理中',
      dept: '合作商业银行 / 客户对接',
      time: custodyInfo?.bankAccountStatus === '已完成' ? '已就绪' : '核验后次日对接',
      isPrereq: false
    },
    {
      title: `电子税务局报道与税种核定（税务类型：${custodyInfo?.taxpayerType || '待核定'}）`,
      desc:
        custodyInfo?.taxRegistrationStatus === '已完成'
          ? '委托方确认已完成税务报道，专属会计师将协助完成电子税务局办税员实名授权绑定并复核核定税种。'
          : custodyInfo?.taxRegistrationStatus === '未完成，需协助办理'
          ? '委托方确认需协助办理税务报道，专员将协同完成新电局实名登记、税种核定及数电发票额度确认。'
          : '委托方确认自行办理税务报道，完成后联系会计师绑定办税权限即可开展申报。',
      status: custodyInfo?.taxRegistrationStatus === '已完成' ? 'completed' : 'waiting',
      statusLabel:
        custodyInfo?.taxRegistrationStatus === '已完成'
          ? '已完成 · 待绑定办税员'
          : custodyInfo?.taxRegistrationStatus === '未完成，需协助办理'
          ? '待协助办理'
          : '自行办理中',
      dept: '国家税务总局电子税局',
      time: custodyInfo?.taxRegistrationStatus === '已完成' ? '已就绪' : '预计 1 工作日内',
      isPrereq: false
    },
    {
      title: '社保与住房公积金单位开户状态确认',
      desc: `社保单位开户：${custodyInfo?.socialSecurityStatus || '待确认'}；公积金单位开户：${custodyInfo?.housingFundStatus || '待确认'}。对标记需协助的项目由专员协助开立单位独立专户。`,
      status:
        (custodyInfo?.socialSecurityStatus === '已完成' || custodyInfo?.socialSecurityStatus === '暂不需要') &&
        (custodyInfo?.housingFundStatus === '已完成' || custodyInfo?.housingFundStatus === '暂不需要')
          ? 'completed'
          : 'waiting',
      statusLabel:
        custodyInfo?.socialSecurityStatus === '未完成，需协助办理' || custodyInfo?.housingFundStatus === '未完成，需协助办理'
          ? '待协助开户'
          : (custodyInfo?.socialSecurityStatus === '已完成' || custodyInfo?.socialSecurityStatus === '暂不需要') &&
            (custodyInfo?.housingFundStatus === '已完成' || custodyInfo?.housingFundStatus === '暂不需要')
          ? '已确认 · 无需开户'
          : '自行办理中',
      dept: '人社局 / 公积金中心',
      time: '按需办理',
      isPrereq: false
    },
    {
      title: isZeroCustody ? '全年零申报托管与回执邮箱推送' : '初始建账 / 账务交接与全年记账报税托管',
      desc: isZeroCustody
        ? `按月/季代办增值税、附加税、企业所得税及个税零申报，含年度汇算清缴与工商年报指导；每期官方申报回执自动发送至 ${custodyInfo?.contactEmail || '预留联系邮箱'}。`
        : `持证会计师完成初始建账或老账交接，按月凭证装订、全税种申报及年度汇算清缴与年报公示；月度财务报表与申报回执自动发送至 ${custodyInfo?.contactEmail || '预留联系邮箱'}。`,
      status: 'planned',
      statusLabel: '全年 12 个月托管',
      dept: '专属财税团队',
      time: '按月/季交付',
      isPrereq: false
    }
  ];

  const checklistItems = isCustody ? custodyChecklistItems : registrationChecklistItems;

  // 适配：设计稿把这些辅助函数放在协议 modal 的 IIFE 里（:1568-1591）；本地注册 modal 不做 IIFE 改造（规则1），
  // 故原样提升到组件顶层，供托管九节内容引用。
  const nowDate = new Date();
  const yearStr = nowDate.getFullYear();
  const monthStr = String(nowDate.getMonth() + 1).padStart(2, '0');
  const dayStr = String(nowDate.getDate()).padStart(2, '0');
  const startMonthStr = `${yearStr}年${monthStr}月`;
  const resolvedTaxType =
    plan.selectedTier === 'custody_worry_free_general'
      ? '一般纳税人'
      : plan.selectedTier === 'custody_worry_free_small'
      ? '小规模纳税人'
      : custodyInfo?.taxpayerType || '小规模纳税人';

  const renderCheckOpt = (label: string, checked: boolean) => (
    <span
      key={label}
      className={`inline-flex items-center gap-1 mr-3 ${
        checked ? 'text-[#1D6C5E] font-semibold' : 'text-slate-400'
      }`}
    >
      <span className="text-[11px] leading-none">{checked ? '■' : '□'}</span>
      <span>{label}</span>
    </span>
  );

  return (
    <div className="pb-32">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[80] bg-[#0F172A] text-white text-xs font-semibold px-5 py-2.5 rounded-full shadow-xl flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#36B39E]" />
          <span>{toast}</span>
        </div>
      )}

      <div className="relative overflow-hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-4 relative z-10">

          {/* ========================================================= */}
          {/* ==================== STATE 1: UNPAID ==================== */}
          {/* ========================================================= */}
          {/* 适配：设计稿 :456 外层条件为 !isPaid && !isCustody —— 托管未支付时走 STATE2 hero 面板；
              STATE1 内的 isCustody 分支是设计稿原样的死分支，照抄保留（规则2）。 */}
          {!isPaid && !isCustody ? (
            <div>
              {/* Top Step Heading - states current step clearly */}
              <section className="mb-6">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#E6F7F2] text-[#2AA894] mb-2 select-none">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#36B39E]"></span>
                  <span>{isCustody ? '企业托管 · 第 3 步 / 共 3 步' : '第 3 步 · 协议确认与支付'}</span>
                </div>

                <h1 className="text-xl sm:text-2xl font-bold tracking-tight mb-1.5">
                  <span className="text-[#2AA894]">第 3 步：</span><span className="text-[#1D6C5E]">{isCustody ? '确认企业托管协议并完成支付' : '确认委托协议并完成支付'}</span>
                </h1>

                <p className="text-xs text-slate-500 max-w-2xl leading-relaxed">
                  {isCustody
                    ? '请核对委托方信息、托管服务方案与费用明细，确认协议并在线支付后即刻启动企业托管承接。'
                    : '请核对您的企业设立委托方案与费用明细，完成短信实名验证并在线支付，即可启动代办流程。'}
                </p>
              </section>
              {/* Custody Client Summary Strip before order table */}
              {isCustody && custodyInfo && (
                <div className="rounded-2xl p-4 sm:p-5 mb-5 border border-slate-200/80 bg-white">
                  <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#2AA894]" />
                      <span>委托方签约信息核对</span>
                    </span>
                    {onEditCustodyInfo && (
                      <button
                        type="button"
                        onClick={onEditCustodyInfo}
                        className="text-xs text-[#1D6C5E] hover:underline font-medium cursor-pointer"
                      >
                        修改信息
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    <div className="sm:col-span-2 flex items-start gap-2">
                      <span className="text-slate-400 w-28 shrink-0">委托方（企业名称）</span>
                      <span className="font-semibold text-slate-800">{custodyInfo.companyName}（盖章）</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-slate-400 w-28 shrink-0">联系人 / 电话</span>
                      <span className="font-medium text-slate-800 tabular-nums">
                        {custodyInfo.contactName} · {custodyInfo.contactPhone}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="text-slate-400 w-28 shrink-0">接收报表/回执邮箱</span>
                      <span className="font-medium text-slate-800 break-all">{custodyInfo.contactEmail}</span>
                    </div>
                    <div className="sm:col-span-2 flex items-start gap-2">
                      <span className="text-slate-400 w-28 shrink-0">联系地址</span>
                      <span className="font-medium text-slate-800">{custodyInfo.contactAddress}</span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5 text-[#2AA894] shrink-0" />
                    <span>备注：营业执照信息、注册地址、法定代表人信息等，以官方渠道核验结果为准。</span>
                  </div>
                </div>
              )}

              {/* Section 1: Order Summary & Itemized Table */}
              <div className="rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/80 bg-white">
                <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] flex items-center justify-center text-[#36B39E]">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-800">{isCustody ? '企业托管方案与费用明细' : '委托代办方案与费用明细'}</h2>
                      <span className="text-[11px] text-slate-400">订单号：{order.orderNo || '支付后生成'}</span>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#2AA894] bg-[#E6F7F2] px-2.5 py-0.5 rounded-full">
                    {plan.tierName || (plan.selectedTier === 'standard' ? '企业注册服务' : plan.selectedTier === 'bundle_general' ? '全年无忧服务（一般纳税人）' : '全年无忧服务（小规模）')}
                  </span>
                </div>

                {/* Items Table */}
                <div className="border border-slate-200/80 rounded-xl overflow-hidden mb-4">
                  <div className="bg-slate-50/80 px-3.5 py-2 grid grid-cols-12 text-xs font-medium text-slate-500 border-b border-slate-200/80">
                    <span className="col-span-6">服务项目及交付标准</span>
                    <span className="col-span-3 text-right">参考原价</span>
                    <span className="col-span-3 text-right">结算金额</span>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs text-slate-700">
                    {items.map((item, idx) => {
                      const orig = item?.originalPrice ?? item?.price ?? 0;
                      const current = item?.price ?? 0;
                      const isFreeItem = item?.isFree || item?.isGift || current === 0;

                      return (
                        <div key={item.id || idx} className="px-3.5 py-2.5 grid grid-cols-12 items-center hover:bg-slate-50/50 transition-colors">
                          <div className="col-span-6 pr-2">
                            <div className="font-medium text-slate-800 flex items-center gap-1.5 flex-wrap">
                              <span>{item.name}</span>
                              {isFreeItem && (
                                <span className="text-[10px] text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200/60">
                                  政策全免
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 block mt-0.5 truncate">{item.desc}</span>
                          </div>
                          <div className="col-span-3 text-right text-slate-400 line-through">
                            ¥{formatMoney(orig)}
                          </div>
                          <div className="col-span-3 text-right font-medium text-slate-800">
                            {isFreeItem ? (
                              <span className="text-emerald-600 font-bold">¥0 (免收)</span>
                            ) : (
                              <span>¥{formatMoney(current)}</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Calculation Bar */}
                <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>服务原价合计：</span>
                    <span className="line-through">¥{formatMoney(totalOriginal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[#2AA894] font-medium">
                    <span>免收规费及套餐优惠：</span>
                    <span>-¥{formatMoney(totalDiscount)}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 flex items-center justify-between font-bold text-slate-800">
                    <span>最终应付金额：</span>
                    <span className="text-xl font-black text-[#36B39E]">¥{formatMoney(finalPrice)}</span>
                  </div>
                </div>
              </div>

              {/* Section 2: Minimal Service Agreement Confirmation */}
              <div className="rounded-xl p-3.5 sm:p-4 mb-5 border border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs text-slate-700 select-none">
                  <input
                    type="checkbox"
                    id="checkbox-agreement"
                    checked={hasAgreed}
                    onChange={(e) => setHasAgreed(e.target.checked)}
                    className="w-4 h-4 text-[#36B39E] border-slate-300 rounded focus:ring-[#36B39E] cursor-pointer shrink-0"
                  />
                  <label htmlFor="checkbox-agreement" className="cursor-pointer">
                    <span>我已阅读并同意</span>
                    <button
                      type="button"
                      onClick={() => setShowAgreementModal(true)}
                      className="text-[#36B39E] font-medium underline hover:text-[#2AA894] mx-1 cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <span>{isCustody ? '《企业服务委托协议（企业服务委托单）》' : '《委托代理服务协议》'}</span>
                      <ExternalLink className="w-3 h-3 inline" />
                    </button>
                  </label>
                </div>
              </div>

              {/* Section 3: Payment Method Selection */}
              <div className="rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/80 bg-white">
                <h2 className="text-sm font-bold text-slate-800 mb-3">选择支付方式</h2>

                {/* 没有委托单号就下不了单（服务端要靠它认这笔委托单）。
                    这件事写在页面上，而不是等用户点了「立即支付」才弹一句 toast ——
                    上一次正是「渲染点漏传 busUnionId」这种错误，只弹 toast 时很难发现。 */}
                {!isPaid && !busUnionId && (
                  <div className="mb-3 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-[11px] text-amber-900 leading-relaxed">
                    缺少委托单号，暂时无法在线支付：请返回第 1 步重新生成方案后再试。
                  </div>
                )}
                {/* 目前只有微信支付接入了（src/payment/），支付宝还没接，所以这里只列一项，
                    外层用单列。接入支付宝时：把下面那段注释掉的选项恢复，外层改回
                    grid-cols-1 sm:grid-cols-2 —— payMethod 的类型和收银台那几处三元判断
                    都还留着 'alipay' 分支，不用动。 */}
                <div className="grid grid-cols-1 gap-3">
                  {/* WeChat Pay */}
                  <div
                    onClick={() => setPayMethod('wechat')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex items-center justify-between ${
                      payMethod === 'wechat'
                        ? 'border-[#36B39E] bg-[#F8FCFB]'
                        : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold text-sm">
                        微
                      </div>
                      <div>
                        <span className="font-medium text-slate-800 block text-xs">微信支付</span>
                        <span className="text-[11px] text-slate-400">微信扫码 / 快捷支付</span>
                      </div>
                    </div>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      payMethod === 'wechat' ? 'border-[#36B39E] bg-[#36B39E] text-white' : 'border-slate-300'
                    }`}>
                      {payMethod === 'wechat' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>

                  {/* 支付宝：尚未接入，先隐藏（恢复时把这段取消注释即可）
                  <div
                    onClick={() => setPayMethod('alipay')}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-colors flex items-center justify-between ${
                      payMethod === 'alipay'
                        ? 'border-[#36B39E] bg-[#F8FCFB]'
                        : 'border-slate-200/80 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm">
                        支
                      </div>
                      <div>
                        <span className="font-medium text-slate-800 block text-xs">支付宝</span>
                        <span className="text-[11px] text-slate-400">支付宝扫码 / 花呗</span>
                      </div>
                    </div>
                    <div className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                      payMethod === 'alipay' ? 'border-[#36B39E] bg-[#36B39E] text-white' : 'border-slate-300'
                    }`}>
                      {payMethod === 'alipay' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>
                  */}
                </div>
              </div>

              {/* Bottom Sticky Action Bar */}
              <div className="fixed left-0 right-0 bottom-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/80 py-3 px-6">
                <div className="max-w-4xl mx-auto flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={onBack}
                    className="px-5 py-2 rounded-full border border-slate-200 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>返回修改方案</span>
                  </button>

                  <div className="flex items-center gap-3">
                    <div className="hidden sm:block text-right">
                      <span className="text-[11px] text-slate-400 block">应付总额</span>
                      <span className="text-base font-black text-[#36B39E]">¥{formatMoney(finalPrice)}</span>
                    </div>

                    <button
                      type="button"
                      id="btn-click-pay"
                      onClick={handleStartPayment}
                      className="px-6 py-2.5 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      <span>立即支付 ¥{formatMoney(finalPrice)}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* ======================================================= */
            /* ==================== STATE 2: PAID ==================== */
            /* ======================================================= */
            <div className="space-y-4">
              {/* ==================== BEAUTIFIED WELCOME HERO CARD ==================== */}
              <div className="relative overflow-hidden rounded-2xl p-6 sm:p-7 border border-emerald-200/90 bg-gradient-to-br from-[#F0FDF4]/90 via-white to-[#F0FDF9] shadow-sm">
                {/* Subtle decorative glow accents */}
                <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-100/35 rounded-full blur-3xl -mr-24 -mt-24 pointer-events-none" />
                <div className="absolute bottom-0 left-1/3 w-64 h-64 bg-[#E6F7F2]/40 rounded-full blur-2xl -mb-20 pointer-events-none" />

                <div className="relative z-10">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 pb-5 border-b border-emerald-100/80">
                    <div className="flex items-start sm:items-center gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#2AA894] to-[#36B39E] text-white flex items-center justify-center shadow-md shadow-emerald-600/20 ring-4 ring-emerald-100/90 shrink-0">
                        {isCustody && !allCustodyPrereqsDone ? (
                          <ShieldCheck className="w-5 h-5 stroke-[2.2]" />
                        ) : (
                          <Check className="w-5 h-5 stroke-[2.8]" />
                        )}
                      </div>
                      <div>
                        <div
                          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full mb-1.5 border ${
                            isCustody && !isPaid
                              ? 'text-amber-800 bg-amber-50/90 border-amber-200/80'
                              : isCustody && !allCustodyPrereqsDone
                              ? 'text-blue-800 bg-blue-50/90 border-blue-200/80'
                              : 'text-emerald-800 bg-emerald-100/80 border-emerald-200/60'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                              isCustody && !isPaid
                                ? 'bg-amber-500'
                                : isCustody && !allCustodyPrereqsDone
                                ? 'bg-blue-500'
                                : 'bg-emerald-500'
                            }`}
                          />
                          <span>
                            {isCustody
                              ? !isPaid
                                ? '套餐方案已确认 · 请按步骤完成支付、上传执照与协议签署'
                                : !hasLicense
                                ? '付款已确认 · 请完成第 2 步上传营业执照'
                                : !isAgreementSigned
                                ? signStatus === '20'
                                ? '甲方已签署 · 乙方自动盖章中'
                                : '营业执照已上传 · 请完成第 3 步服务协议签署'
                                : '支付、执照与签约完成 · 官方渠道核验建档中'
                              : '支付成功 · 委托代办已生效'}
                          </span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-800 tracking-tight">
                          {isCustody ? '欢迎使用“班步一企通”企业托管服务' : '欢迎使用“班步一企通”服务'}
                        </h1>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          <span className="text-xs text-slate-400 font-medium">{isCustody && !isPaid ? '已选方案：' : '已开通服务：'}</span>
                          <span className="text-xs font-bold text-[#1D6C5E] bg-white px-2.5 py-1 rounded-lg border border-[#2AA894]/30 shadow-2xs">
                            {plan.tierName || (plan.selectedTier === 'standard' ? '企业注册服务' : plan.selectedTier === 'bundle_general' ? '全年无忧服务（一般纳税人）' : '全年无忧服务（小规模）')}
                          </span>
                          {plan.selectedAddons && plan.selectedAddons.length > 0 && (
                            <span className="text-xs font-medium text-blue-700 bg-white px-2.5 py-1 rounded-lg border border-blue-200/80 shadow-2xs">
                              {/* 适配：设计稿 :803 用「协助办理服务」；本地注册线是「自选增值服务」（分叉），注册支保留本地文案 */}
                              {isCustody
                                ? `含 ${plan.selectedAddons.length} 项协助办理服务`
                                : `含 ${plan.selectedAddons.length} 项自选增值服务`}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => setShowServiceContentModal(true)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#2AA894] hover:text-[#1D6C5E] bg-white hover:bg-emerald-50/50 border border-[#36B39E]/35 px-3 py-1 rounded-lg cursor-pointer transition-all shadow-2xs"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#36B39E]" />
                            <span>服务内容详情</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                          {isCustody && !isPaid && (
                            <button
                              type="button"
                              onClick={onBack}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#1D6C5E] bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg cursor-pointer transition-all shadow-2xs"
                            >
                              <ArrowLeft className="w-3.5 h-3.5 text-slate-400" />
                              <span>修改套餐</span>
                            </button>
                          )}
                          {/* 适配：设计稿 :825 条件为 (!isCustody || isAgreementSigned)——注册线 hero 也渲染「查看委托协议」按钮；
                              本地注册线 hero 没有该按钮（规则1 不许给注册线新增元素），收窄为仅托管已签署时渲染。 */}
                          {isCustody && isAgreementSigned && (
                            <button
                              type="button"
                              onClick={() => setShowAgreementModal(true)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#1D6C5E] bg-white hover:bg-slate-50 border border-slate-200 px-3 py-1 rounded-lg cursor-pointer transition-all shadow-2xs"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 text-[#36B39E]" />
                              <span>{isCustody ? '查看已签委托单' : '查看委托协议'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-left sm:text-right shrink-0 bg-white/60 sm:bg-transparent p-3 sm:p-0 rounded-xl border border-emerald-100/60 sm:border-0 w-full sm:w-auto">
                      <span className="text-xs text-slate-400 block font-medium">
                        {/* 适配：设计稿 :841-849 托管 label 含 bank 支与「应付托管费用（待支付）」；注册支保留本地 JSX 原文（无 bank 支） */}
                        {isCustody
                          ? !isPaid
                            ? '应付托管费用（待支付）'
                            : `实付金额（${
                                order?.paymentMethod === 'bank'
                                  ? '银行对公转账'
                                  : order?.paymentMethod === 'alipay'
                                  ? '支付宝'
                                  : '微信支付'
                              }）`
                          : <>实付金额（{order?.paymentMethod === 'alipay' ? '支付宝' : '微信支付'}）</>}
                      </span>
                      <div className={isCustody ? 'flex items-baseline sm:justify-end gap-0.5 mt-0.5 tabular-nums' : 'flex items-baseline sm:justify-end gap-0.5 mt-0.5'}>
                        <span className="text-sm font-bold text-[#2AA894]">¥</span>
                        <span className="text-2xl sm:text-3xl font-black text-[#1D6C5E] tracking-tight">
                          {isCustody ? formatMoney(isPaid ? (order?.amount ?? finalPrice) : finalPrice) : formatMoney(order?.amount ?? finalPrice)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Metadata Cards Grid */}
                  <div className="pt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-white/80 backdrop-blur-xs rounded-xl p-2.5 border border-emerald-100/70 shadow-2xs">
                      <span className="text-[11px] text-slate-400 block font-medium">订单编号</span>
                      <span className="font-semibold text-slate-800 text-xs font-mono mt-0.5 block truncate">
                        {/* 托管线查单不回传 orderNo（2026-12-29 用户拍板改显开户单编号 scbUuid；旧存档无 scbUuid 回落 orderNo） */}
                        {isCustody ? custodyScbUuid || order.orderNo : order.orderNo}
                      </span>
                    </div>
                    <div className="bg-white/80 backdrop-blur-xs rounded-xl p-2.5 border border-emerald-100/70 shadow-2xs">
                      <span className="text-[11px] text-slate-400 block font-medium">{isCustody ? '委托联系人' : '经办人姓名'}</span>
                      {/* 适配：设计稿 :868-875 托管值取 custodyInfo?.contactName || order.contactName；本地注册线用 agentCard.name（分叉），注册支保留 */}
                      <span
                        className={isCustody ? 'font-semibold text-slate-800 text-xs mt-0.5 block truncate' : 'font-semibold text-slate-800 text-xs mt-0.5 block'}
                      >
                        {isCustody ? (custodyInfo?.contactName || order.contactName || '未填写') : agentCard.name}
                      </span>
                    </div>
                    <div className="bg-white/80 backdrop-blur-xs rounded-xl p-2.5 border border-emerald-100/70 shadow-2xs">
                      <span className="text-[11px] text-slate-400 block font-medium">{isCustody ? '报表/回执邮箱' : '经办联系电话'}</span>
                      {/* 适配：设计稿 :876-883 托管值取 custodyInfo?.contactEmail || order.contactPhone；本地注册线用 agentCard.phone + font-mono（分叉），注册支保留 */}
                      <span
                        className={isCustody ? 'font-semibold text-slate-800 text-xs mt-0.5 block truncate' : 'font-semibold text-slate-800 text-xs font-mono mt-0.5 block'}
                      >
                        {isCustody ? (custodyInfo?.contactEmail || order.contactPhone || '未填写') : agentCard.phone}
                      </span>
                    </div>
                    <div className="bg-white/80 backdrop-blur-xs rounded-xl p-2.5 border border-emerald-100/70 shadow-2xs">
                      <span className="text-[11px] text-slate-400 block font-medium">{isCustody && !isPaid ? '当前状态' : '支付时间'}</span>
                      <span className={isCustody ? 'font-semibold text-slate-800 text-xs mt-0.5 block truncate tabular-nums' : 'font-semibold text-slate-800 text-xs mt-0.5 block truncate'}>
                        {isCustody && !isPaid ? '待支付与签约' : order.paidAt || '刚刚完成'}
                      </span>
                    </div>
                  </div>

                  {/* Integrated Dedicated Consultant Bar inside Welcome Card */}
                  <div className="mt-3.5 pt-3.5 border-t border-emerald-100/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 rounded-lg bg-emerald-100/80 text-[#2AA894] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex items-center gap-2 flex-wrap min-w-0 text-xs">
                        <span className="font-bold text-slate-800">{isCustody ? '专属顾问：李经理' : '专属顾问在线'}</span>
                        <span className="text-[10px] text-emerald-800 bg-emerald-100/80 px-1.5 py-0.5 rounded border border-emerald-200 font-medium">
                          企业微信官方认证
                        </span>
                        <span className="text-slate-300 hidden md:inline">·</span>
                        <span className="text-[11px] text-slate-500 hidden sm:inline truncate">
                          {isCustody ? '对付款方式、企业报销开票或协议条款有疑问，可随时扫码咨询' : '专员将在工作时间内主动致电协助申报代办，亦可随时微信沟通'}
                        </span>
                      </div>
                    </div>

                    {/* 适配：设计稿 :914-924 把作废按钮与扫码按钮同包在一个 flex div；本地注册线没有该 wrapper
                        （规则1 不许动注册线 DOM），且 App 未传 onDiscardCurrentService → 守卫使其本地不可达，照抄保留。
                        2026-12-25 修：作废按钮补 shrink-0 self-start sm:self-auto（= 设计稿 wrapper 上的那三个类）。
                        不补的话这一行占满时 flex 会压它，「作废此服务」文字折成两行（扫码按钮早已单独补过 shrink-0）。 */}
                    {isCustody && !isPaid && onDiscardCurrentService && (
                      <button
                        type="button"
                        onClick={() => setShowDiscardConfirm(true)}
                        className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 text-rose-600 text-xs font-medium border border-rose-200/80 transition-all cursor-pointer shrink-0 self-start sm:self-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>作废此服务</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowWecomModal(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50/80 text-[#1D6C5E] text-xs font-semibold border border-emerald-200/90 shadow-2xs hover:shadow-xs transition-all cursor-pointer shrink-0 self-start sm:self-auto"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#2AA894]" />
                      <span>微信扫码咨询</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Requirement 3: Service Checklist & Handling Status */}
              <div className="rounded-2xl p-5 sm:p-6 border border-slate-200/80 bg-white">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 mb-4 border-b border-slate-100 gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] flex items-center justify-center text-[#36B39E]">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-slate-800">{isCustody ? '企业托管承接进度与服务清单' : '服务进度状态与办理清单'}</h2>
                    </div>
                  </div>
                  <span className="text-xs text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200/70 self-start sm:self-auto font-medium">
                    {isCustody
                      ? !isPaid
                        ? '第 1 步 · 待支付费用'
                        : !hasLicense
                        ? '第 2 步 · 待上传营业执照'
                        : !isAgreementSigned
                        ? signStatus === '20'
                        ? '第 3 步 · 乙方盖章中'
                        : '第 3 步 · 待签署服务协议'
                        : '已承接 · 官方核验建档中'
                      : effectiveSubmitted
                      ? '资料已提交 · 专员初审中'
                      : '申报资料待填报'}
                  </span>
                </div>

                {/* Checklist items list */}
                <div className="space-y-2.5">
                  {checklistItems.map((item, index) => {
                    const isDone = item.status === 'completed';
                    const isInProgress = item.status === 'in_progress';
                    const isCurrentActive = item.isPrereq && isInProgress;
                    const stepKey = 'stepKey' in item ? item.stepKey : undefined;
                    const isCustodyPayStep = isCustody && stepKey === 'custody_pay';
                    const isCustodyLicenseStep = isCustody && stepKey === 'custody_license';
                    const isCustodySignStep = isCustody && stepKey === 'custody_sign';
                    const isCustodyVerifyStep = isCustody && stepKey === 'custody_verify';

                    return (
                      <div
                        key={stepKey || index}
                        className={`p-3.5 sm:p-4 rounded-xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 ${
                          isCurrentActive
                            ? 'border-emerald-300/90 bg-gradient-to-r from-emerald-50/80 via-[#E6F7F2]/40 to-white shadow-2xs ring-1 ring-emerald-200/50'
                            : isDone
                            ? 'border-emerald-200/80 bg-emerald-50/20'
                            : 'border-slate-200/80 bg-white'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5 shrink-0">
                            {isCurrentActive ? (
                              <div className="w-5 h-5 rounded-full bg-[#2AA894] text-white flex items-center justify-center shadow-xs">
                                <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                              </div>
                            ) : isDone ? (
                              <div className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                                <Check className="w-3 h-3 stroke-[2.5]" />
                              </div>
                            ) : (
                              <div className="w-4 h-4 rounded-full border border-slate-300 bg-white flex items-center justify-center text-[10px] font-medium text-slate-400">
                                {index + 1}
                              </div>
                            )}
                          </div>

                          <div>
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              {isCurrentActive && (
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200/70">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
                                  当前进行阶段
                                </span>
                              )}
                              <span className={`text-xs font-bold ${isCurrentActive ? 'text-slate-800 sm:text-sm' : isDone ? 'text-emerald-900' : 'text-slate-700'}`}>
                                {item.title}
                              </span>
                              <span className="text-[10px] text-slate-400 bg-slate-50 px-1.5 py-0.2 rounded border border-slate-200/60">
                                {item.dept}
                              </span>
                            </div>
                            <p className={`text-xs mt-0.5 leading-relaxed ${isCurrentActive ? 'text-slate-600' : 'text-slate-400'}`}>
                              {item.desc}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                          <span className={isCustody ? 'text-[11px] text-slate-400 tabular-nums' : 'text-[11px] text-slate-400'}>{item.time}</span>
                          {!isCustody && isCurrentActive && !effectiveSubmitted && (
                            <button
                              type="button"
                              id="btn-fill-details-new-tab"
                              onClick={openFillDetailsInNewTab}
                              className="px-4 py-1.5 rounded-xl bg-[#2AA894] hover:bg-[#1D6C5E] text-white font-bold text-xs shadow-sm hover:shadow transition-all cursor-pointer flex items-center gap-1"
                            >
                              <span>申报资料填报</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {!isCustody && isDone && index === 0 && (
                            <button
                              type="button"
                              id="btn-fill-details-new-tab"
                              onClick={openFillDetailsInNewTab}
                              className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-[#1D6C5E] font-bold text-xs shadow-2xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>查看/修改申报资料</span>
                            </button>
                          )}

                          {/* Custody Step 1: Single Pay Button — 打开支付弹窗并点击即下单出二维码（规格 §2.3）。
                              走 openCustodyPayModal('scan') 而非直接 setShowCustodyPayModal(true)：后者只开弹窗不下单，
                              二维码区会一直停在「暂未取到支付二维码」（2026-12-28 用户要求点立即支付直接出码） */}
                          {isCustodyPayStep && !isPaid && (
                            <button
                              type="button"
                              id="btn-open-custody-pay-modal"
                              onClick={() => openCustodyPayModal('scan')}
                              className="px-4 py-1.5 rounded-xl bg-[#2AA894] hover:bg-[#1D6C5E] text-white font-bold text-xs shadow-sm transition-all cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>立即支付</span>
                            </button>
                          )}
                          {isCustodyPayStep && isPaid && (
                            <button
                              type="button"
                              onClick={() =>
                                openCustodyPayModal(order.paymentMethod === 'bank' ? 'bank' : 'scan')
                              }
                              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-medium text-xs transition-all cursor-pointer shrink-0"
                            >
                              查看付款/报销说明
                            </button>
                          )}

                          {/* Custody Step 2: Upload / View Business License */}
                          {isCustodyLicenseStep && (
                            <button
                              type="button"
                              id="btn-custody-upload-license"
                              onClick={openLicenseModal}
                              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                                hasLicense
                                  ? 'border border-emerald-300 bg-white hover:bg-emerald-50 text-[#1D6C5E]'
                                  : isPaid
                                  ? 'bg-[#2AA894] hover:bg-[#1D6C5E] text-white shadow-sm'
                                  : 'border border-[#2AA894]/45 bg-[#F2FBF8] hover:bg-[#E4F7F1] text-[#1D6C5E]'
                              }`}
                            >
                              {hasLicense ? (
                                <FileCheck2 className="w-3.5 h-3.5" />
                              ) : (
                                <Upload className="w-3.5 h-3.5" />
                              )}
                              <span>{hasLicense ? '查看/重新上传' : '上传营业执照'}</span>
                            </button>
                          )}

                          {/* Custody Step 3: Sign / View Service Agreement */}
                          {isCustodySignStep && (
                            <button
                              type="button"
                              id="btn-custody-sign-agreement"
                              onClick={() => setShowAgreementModal(true)}
                              className={`px-3.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                                isAgreementSigned
                                  ? 'border border-emerald-300 bg-white hover:bg-emerald-50 text-[#1D6C5E]'
                                  : isPaid && hasLicense
                                  ? 'bg-[#2AA894] hover:bg-[#1D6C5E] text-white shadow-sm'
                                  : 'border border-[#2AA894]/45 bg-[#F2FBF8] hover:bg-[#E4F7F1] text-[#1D6C5E]'
                              }`}
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              <span>{isAgreementSigned ? '查看已签协议' : '签署服务协议'}</span>
                            </button>
                          )}

                          {/* Custody Step 4: Official verification & edit custody info */}
                          {isCustodyVerifyStep && onEditCustodyInfo && (
                            <button
                              type="button"
                              onClick={onEditCustodyInfo}
                              className="px-3 py-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-[#1D6C5E] font-bold text-xs shadow-2xs transition-all cursor-pointer flex items-center gap-1 shrink-0"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              <span>查看/修改托管登记</span>
                            </button>
                          )}
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
                              isCurrentActive
                                ? 'bg-emerald-100/70 text-emerald-800 border-emerald-200'
                                : isDone
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60'
                                : 'bg-slate-100 text-slate-500 border-slate-200'
                            }`}
                          >
                            {item.statusLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Service Completion Footer Note */}
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 text-center text-xs text-slate-400">
                <span>客服专班已在线启动 · 办理过程中若有疑问，请随时微信扫码与专属顾问沟通</span>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ===================================================================== */}
      {/* ==================== MODAL: CASHIER / PAY MODAL ===================== */}
      {/* ===================================================================== */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 border border-slate-200/80 animate-in fade-in zoom-in-95 duration-150 text-center">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <span className="text-xs font-medium text-slate-600">
                收银台 · {payMethod === 'wechat' ? '微信支付' : '支付宝'}
              </span>
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mb-4">
              <span className="text-xs text-slate-400 block mb-0.5">支付金额</span>
              <div className="text-2xl font-black text-[#36B39E]">¥{formatMoney(finalPrice)}</div>
              <span className="text-[11px] text-slate-400 block mt-0.5">订单号：{order?.orderNo || '支付后生成'}</span>
            </div>

            {/* 真实二维码：由下单接口返回的 codeURL 现渲染（不引外部图片，也不走后端截图） */}
            <div className="w-44 h-44 mx-auto bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col items-center justify-center mb-4 relative">
              {pay.phase === 'creating' && (
                <span className="text-xs text-slate-400">正在生成支付二维码…</span>
              )}

              {pay.phase !== 'creating' && pay.error && (
                <span className="text-xs text-red-500 leading-relaxed px-2">{pay.error}</span>
              )}

              {pay.phase !== 'creating' && !pay.error && pay.qr && (
                <PayQrCode source={pay.qr} className="w-36 h-36" />
              )}

              {pay.phase !== 'creating' && !pay.error && !pay.qr && (
                <span className="text-xs text-slate-400">
                  {pay.configured ? '暂未取到支付二维码' : '在线支付尚未开通'}
                </span>
              )}
            </div>

            <p className="text-xs text-slate-400 mb-3 leading-relaxed">
              请打开手机微信扫码完成付款
              <br />
              <span className="text-[11px] text-slate-400">
                {pay.phase === 'awaiting' && pay.remainingMs > 0
                  ? `二维码 ${Math.ceil(pay.remainingMs / 1000)} 秒后失效`
                  : '付款完成后本页面会自动刷新状态'}
              </span>
            </p>

            {/* 轮询期间的网络抖动只是提示，二维码照常显示（别把人正扫的码卸载掉） */}
            {pay.pollError && (
              <p className="text-[11px] text-amber-600 mb-3 leading-relaxed">
                查询支付结果暂时不通（已重试 {pay.pollError.attempts} 次），二维码仍可继续扫
              </p>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="flex-1 py-2.5 rounded-full border border-slate-200 text-slate-600 font-medium text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                稍后支付
              </button>
              {/* 重新出码：二维码过期不可复用，必须换新订单（下单失败也不自动重试） */}
              <button
                type="button"
                disabled={!pay.configured || !busUnionId || pay.phase === 'creating'}
                onClick={() => void pay.restart({ payAmount: plan.finalPrice, busUnionId: busUnionId ?? '' })}
                className="flex-1 py-2.5 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {pay.phase === 'awaiting' ? '二维码失效？重新出码' : '重新出码'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* ============== MODAL: CUSTODY PAYMENT (QR SCAN / BANK) ============== */}
      {/* ===================================================================== */}
      {showCustodyPayModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowCustodyPayModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col p-5 sm:p-6 border border-slate-200/90 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] text-[#2AA894] flex items-center justify-center">
                  {custodyPayTab === 'scan' ? (
                    <QrCode className="w-4 h-4" />
                  ) : (
                    <Landmark className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    支付企业托管服务费用
                  </h3>
                  <div className="text-[11px] text-slate-400 tabular-nums">
                    订单号：{custodyScbUuid || order.orderNo} · 应付金额：
                    <span className="font-bold text-[#1D6C5E]">¥{formatMoney(finalPrice)}.00</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCustodyPayModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="关闭支付弹窗"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="overflow-y-auto pr-1 flex-1 space-y-4">
              {/* Payment Method Tabs */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  id="tab-custody-pay-scan"
                  onClick={() => setCustodyPayTab('scan')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    custodyPayTab === 'scan'
                      ? 'border-[#2AA894] bg-[#F8FCFB] shadow-2xs ring-1 ring-[#2AA894]/25'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        custodyPayTab === 'scan'
                          ? 'bg-[#E6F7F2] text-[#1D6C5E]'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <QrCode className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800">扫码支付</div>
                      <div className="text-[11px] text-[#1D6C5E] truncate">支持公司报销</div>
                    </div>
                  </div>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      custodyPayTab === 'scan'
                        ? 'border-[#2AA894] bg-[#2AA894] text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {custodyPayTab === 'scan' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </button>

                <button
                  type="button"
                  id="tab-custody-pay-bank"
                  onClick={() => setCustodyPayTab('bank')}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                    custodyPayTab === 'bank'
                      ? 'border-[#2AA894] bg-[#F8FCFB] shadow-2xs ring-1 ring-[#2AA894]/25'
                      : 'border-slate-200/80 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        custodyPayTab === 'bank'
                          ? 'bg-[#E6F7F2] text-[#1D6C5E]'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800">银行对公转账</div>
                      <div className="text-[11px] text-slate-500 truncate">收款账号与备注要求</div>
                    </div>
                  </div>
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      custodyPayTab === 'bank'
                        ? 'border-[#2AA894] bg-[#2AA894] text-white'
                        : 'border-slate-300'
                    }`}
                  >
                    {custodyPayTab === 'bank' && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                  </div>
                </button>
              </div>

              {custodyPayTab === 'scan' ? (
                /* ===== TAB 1: SCAN QR PAYMENT (REIMBURSABLE) ===== */
                <div className="space-y-4">
                  {/* Reimbursement Info Banner */}
                  <div className="p-3 rounded-xl bg-[#F4FBF9] border border-[#2AA894]/30 flex items-start gap-2.5 text-xs">
                    <Info className="w-4 h-4 text-[#2AA894] shrink-0 mt-0.5" />
                    <div className="leading-relaxed text-slate-700">
                      <span className="font-bold text-[#1D6C5E]">扫码支付可通过公司报销：</span>
                      您可先使用个人微信扫码快捷支付，付款完成后平台将提供电子付款回执，并支持开具委托企业抬头的增值税电子发票，方便您直接提交公司财务报销入账。
                    </div>
                  </div>

                  {/* 真实二维码（规格 §2.3）：下单接口返回的 codeUrl 现渲染，状态位与注册线收银台一致；
                      渠道选择器与假二维码（演示口径）已按 2026-12-28 用户拍板移除 —— 支付宝出不了码 */}
                  <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-4 flex flex-col items-center text-center space-y-3">
                    <div className="w-44 h-44 bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-center relative shadow-2xs">
                      {pay.phase === 'creating' && (
                        <span className="text-xs text-slate-400">正在生成支付二维码…</span>
                      )}

                      {pay.phase !== 'creating' && pay.error && (
                        <span className="text-xs text-red-500 leading-relaxed px-2">{pay.error}</span>
                      )}

                      {pay.phase !== 'creating' && !pay.error && pay.qr && (
                        <PayQrCode source={pay.qr} className="w-36 h-36" />
                      )}

                      {pay.phase !== 'creating' && !pay.error && !pay.qr && (
                        <span className="text-xs text-slate-400">
                          {pay.configured ? '暂未取到支付二维码' : '在线支付尚未开通'}
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 tabular-nums">
                      <div className="text-xl font-black text-[#1D6C5E]">
                        ¥{formatMoney(finalPrice)}.00
                      </div>
                      <p className="text-[11px] text-slate-500">
                        请打开手机微信扫码付款
                        <span className="block text-slate-400 mt-0.5">
                          {pay.phase === 'awaiting' && pay.remainingMs > 0
                            ? `二维码 ${Math.ceil(pay.remainingMs / 1000)} 秒后失效，付款完成后本页会自动刷新状态`
                            : '付款完成后本页会自动刷新状态'}
                        </span>
                      </p>
                    </div>

                    {/* 轮询期间的网络抖动只是提示，二维码照常显示（同注册线收银台） */}
                    {pay.pollError && (
                      <p className="text-[11px] text-amber-600 leading-relaxed">
                        查询支付结果暂时不通（已重试 {pay.pollError.attempts} 次），二维码仍可继续扫
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                /* ===== TAB 2: BANK TRANSFER (ACCOUNT INFO + REMARK REQUIREMENT) ===== */
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-[#2AA894]" />
                        <span>对公收款银行账户信息</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            `收款户名：${BANK_RECEIVER.accountName}\n收款账号：${BANK_RECEIVER.accountNo}\n开户银行：${BANK_RECEIVER.bankName}\n联行号：${BANK_RECEIVER.bankCode}\n汇款金额：¥${formatMoney(finalPrice)}.00\n转账备注：${transferRemark}`,
                            '已复制全部收款账户及备注信息'
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D6C5E] bg-white hover:bg-[#E6F7F2] border border-[#2AA894]/35 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                        <span>一键复制全部信息</span>
                      </button>
                    </div>

                    <div className="space-y-2 text-xs tabular-nums">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">收款户名</span>
                        <span className="font-semibold text-slate-800 text-right">{BANK_RECEIVER.accountName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">收款账号</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 text-sm">
                            {BANK_RECEIVER.accountNo}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(
                                BANK_RECEIVER.accountNo.replace(/\s+/g, ''),
                                '已复制收款银行账号'
                              )
                            }
                            className="text-[11px] text-[#2AA894] hover:underline cursor-pointer"
                          >
                            复制
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">开户银行</span>
                        <span className="font-medium text-slate-800 text-right">{BANK_RECEIVER.bankName}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400 shrink-0">银行联行号</span>
                        <span className="font-mono font-medium text-slate-800">{BANK_RECEIVER.bankCode}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
                        <span className="text-slate-400 shrink-0">本次应付金额</span>
                        <span className="text-base font-black text-[#1D6C5E]">
                          ¥{formatMoney(finalPrice)}.00
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Crucial Transfer Remark Requirement Box */}
                  <div className="p-3.5 rounded-xl bg-amber-50/85 border border-amber-200/90 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-amber-900 flex items-center gap-1.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>转账备注填写要求（请务必准确填写）</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            transferRemark,
                            '已复制标准转账备注，请粘贴至银行汇款附言栏'
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900 bg-white hover:bg-amber-100/70 border border-amber-300 px-2.5 py-1 rounded-lg cursor-pointer transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                        <span>复制备注内容</span>
                      </button>
                    </div>
                    <div className="px-3 py-2 rounded-lg bg-white border border-amber-200/80 font-mono text-xs font-bold text-slate-800 break-all">
                      {transferRemark}
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-900/90 leading-relaxed">
                      <li>
                        汇款时请在网银「附言 / 备注 / 用途」栏准确填写上述<strong>企业全称 + 订单号</strong>（若字数受限，请至少准确填写订单号 <span className="font-mono font-bold">{order.orderNo}</span>）。
                      </li>
                      <li>
                        请勿留空或仅填“服务费 / 托管费”，以免财务无法正确识别认领而延误服务启动；优先建议使用委托企业对公账户付款，若由个人账户代付，备注中务必写明企业全称。
                      </li>
                    </ul>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowCustodyPayModal(false)}
                className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer transition-colors"
              >
                {isPaid ? '关闭' : '稍后支付'}
              </button>
              {/* 扫码：真实二维码 + 自动轮询，没有「确认已支付」按钮（服务端没确认就标已付是假终态）；
                  只留重新出码 —— 过期码不可复用，必须换新订单（规格 §2.3 口径不变） */}
              {!isPaid && custodyPayTab === 'scan' && (
                <button
                  type="button"
                  id="btn-custody-scan-restart"
                  disabled={!pay.configured || !busUnionId || pay.phase === 'creating'}
                  onClick={startCustodyScanPay}
                  className="px-5 py-2 rounded-full bg-[#2AA894] hover:bg-[#1D6C5E] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>{pay.phase === 'awaiting' ? '二维码失效？重新出码' : '获取 / 重新出码'}</span>
                </button>
              )}
              {!isPaid && custodyPayTab === 'bank' && (
                <button
                  type="button"
                  id="btn-confirm-custody-bank-pay"
                  disabled={isProcessingCustodyPay}
                  onClick={handleCustodyBankTransfer}
                  className="px-5 py-2 rounded-full bg-[#2AA894] hover:bg-[#1D6C5E] text-white text-xs font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>
                    {isProcessingCustodyPay ? '正在登记转账信息...' : '我已完成银行转账，提交核账'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================================== */}
      {/* ==================== MODAL 3: FULL LEGAL AGREEMENT TEXT MODAL =============== */}
      {/* ============================================================================== */}
      {showAgreementModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-5 sm:p-6 border border-slate-200/80 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] flex items-center justify-center text-[#36B39E]">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  {/* 适配：设计稿 :1602 h3 为 text-sm sm:text-base；本地注册线是 text-sm（规则1 保留），仅包文本三元 */}
                  <h3 className="text-sm font-bold text-slate-800">
                    {isCustody ? '企业服务委托单（电子委托协议）' : '委托代理服务协议'}
                  </h3>
                    {/* 适配：设计稿 :1605-1607 托管文案「协议编号」+固定兜底 HT-2026-0917-8891 + tabular-nums；注册支保留本地「合同编号/支付后生成」原文 */}
                    <span
                      className={isCustody ? 'text-[11px] text-slate-400 tabular-nums' : 'text-[11px] text-slate-400'}
                    >
                      {isCustody
                        ? `协议编号：${order?.orderNo ? `HT-${order.orderNo}` : 'HT-2026-0917-8891'}`
                        : <>合同编号：{order.orderNo ? `HT-${order.orderNo}` : '支付后生成'}</>}
                    </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAgreementModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {isCustody ? (
              <div className="space-y-4 text-xs text-slate-600 leading-relaxed overflow-y-auto pr-2 flex-1">
                {/* Preamble */}
                <div className="p-3.5 rounded-xl bg-[#F8FCFB] border border-[#2AA894]/25 space-y-1">
                  <p className="text-slate-700 font-medium">
                    本委托单经委托方在线确认并完成支付（或纸质填写、授权代表签字并加盖公章）后生效，作为双方服务委托、资料授权、费用确认及服务延续的依据。
                  </p>
                  <p className="text-slate-500">
                    适用范围：企业税务/财税托管及相关开户协助服务的委托、授权、资料交接与费用确认（不含新设企业工商注册）。
                  </p>
                </div>

                {/* 一、委托方信息 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    一、委托方信息
                  </h4>
                  <div className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                    <p className="sm:col-span-2">
                      <span className="text-slate-400">委托方（企业名称）：</span>
                      <span className="font-semibold text-slate-800">
                        {custodyInfo?.companyName || '待填写委托企业名称'}（盖章）
                      </span>
                    </p>
                    <p>
                      <span className="text-slate-400">联系人姓名：</span>
                      <span className="font-medium text-slate-800">
                        {custodyInfo?.contactName || order.contactName || '—'}
                      </span>
                    </p>
                    <p className="tabular-nums">
                      <span className="text-slate-400">联系电话：</span>
                      <span className="font-medium text-slate-800">
                        {custodyInfo?.contactPhone || order.contactPhone || '—'}
                      </span>
                    </p>
                    <p className="sm:col-span-2 break-all">
                      <span className="text-slate-400">联系邮箱（接收报表/回执）：</span>
                      <span className="font-medium text-slate-800">{custodyInfo?.contactEmail || '—'}</span>
                    </p>
                    <p className="sm:col-span-2">
                      <span className="text-slate-400">联系地址：</span>
                      <span className="font-medium text-slate-800">{custodyInfo?.contactAddress || '—'}</span>
                    </p>
                    <p>
                      <span className="text-slate-400">法人姓名：</span>
                      <span className="font-medium text-slate-800">{custodyInfo?.legalRepName || '—'}</span>
                    </p>
                    <p className="tabular-nums">
                      <span className="text-slate-400">法人手机号：</span>
                      <span className="font-medium text-slate-800">{custodyInfo?.legalRepPhone || '—'}</span>
                    </p>
                    <p className="sm:col-span-2 font-mono tabular-nums">
                      <span className="text-slate-400 font-sans">法人身份证号：</span>
                      <span className="font-medium text-slate-800">{custodyInfo?.legalRepIdCard || '—'}</span>
                    </p>
                    <p className="sm:col-span-2 text-[11px] text-slate-400 pt-1.5 mt-0.5 border-t border-slate-200/60">
                      备注：营业执照信息、注册地址、法定代表人信息等，以官方渠道核验结果为准。
                    </p>
                  </div>
                </section>

                {/* 二、税务类型说明 */}
                <section className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    二、税务类型说明
                  </h4>
                  <p>税务类型分为：小规模纳税人、一般纳税人。</p>
                  <p>具体适用类型以委托方实际税务登记情况及双方在“本次服务确认”中的勾选为准。</p>
                </section>

                {/* 三、服务内容说明 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    三、服务内容说明
                  </h4>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-800">1. 税务/财税托管服务</p>
                    {isZeroCustody ? (
                      <p>
                        服务默认包含（零申报托管）：全年12个月月度/季度增值税及附加税零申报、企业所得税及个人所得税全员零申报、年度企业所得税汇算清缴（无经营标准版）、申报回执归档与邮箱推送、税务事项提醒、基础税务咨询及工商年报公示指导。
                      </p>
                    ) : (
                      <p>
                        服务默认包含（全年无忧托管）：票据整理及记账、纳税申报、申报回执及账务资料归档、月度基础报表/对账、税务事项提醒及财税基础风险提示、基础税务/财税咨询、发票开具指导、年度汇算清缴及工商年报。
                      </p>
                    )}
                    <p className="text-slate-500">
                      以上服务均限于标准服务范围内。如涉及专项审计、税务稽查配合、历史账务清理、异常处理、专项报告等非标准事项，双方可另行签署补充单、服务确认单或按临时项目收费。
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-semibold text-slate-800">2. 配套开户协助及专户维护服务</p>
                    <p>
                      按委托方所选套餐及企业当前状态确认结果，提供银行对公账户开通、电子税务局开户、办理社保公积金开户及社保公积金企业专户全年合规状态维护与基数核定指导（注：社保公积金服务不含员工增减员及代缴申报；如需员工社保/公积金增减员、薪资核算等人资托管事项，可另行签署补充服务确认单）。
                    </p>
                  </div>
                </section>

                {/* 四、标准服务价格 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    四、标准服务价格
                  </h4>
                  <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-2 tabular-nums">
                    <div>
                      <p className="font-semibold text-slate-800">4.1 全年无忧托管套餐（标准服务期限为 1 年）</p>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600">
                        <li>基础服务费（必选）：¥1,200 / 年（用于基础账户管理、客户档案维护、服务对接、资料归档、日常提醒及基础咨询等事项）</li>
                        <li>税务/财税托管服务费：小规模纳税人 ¥1,300 / 年（合计 ¥2,500 / 年）；一般纳税人 ¥1,800 / 年（合计 ¥3,000 / 年）</li>
                        <li>套餐配套礼遇：免除银行对公账户开通（原价 ¥400）、电子税务局开户（原价 ¥300）、办理社保公积金开户（原价 ¥300）及社保公积金服务（原价 ¥200）费用</li>
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800">4.2 零申报托管套餐（标准服务期限为 1 年）</p>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5 text-slate-600">
                        <li>企业零申报服务（全年12个月）：¥600 / 年（原价 ¥1,200 / 年）</li>
                        <li>自选单次开户协助：银行对公账户开通 ¥200 / 次、电子税务局开户 ¥100 / 次、办理社保公积金开户 ¥100 / 次</li>
                      </ul>
                    </div>
                    <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60">
                      备注：上述年度托管服务的最小计费单位为年，服务期不足一年的，仍按一年标准收取，不予折算退还。
                    </p>
                  </div>
                </section>

                {/* 五、服务资料与授权清单 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    五、服务资料与授权清单
                  </h4>
                  <p>委托方应根据所选服务项目，向受托方提供必要资料及系统授权：</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl border border-slate-200/70 bg-white space-y-1">
                      <p className="font-semibold text-slate-800">5.0 通用资料</p>
                      <ul className="space-y-0.5 text-slate-600">
                        <li>• D0-1 本委托单已在线确认（或填写、签字并盖章）</li>
                        <li>• D0-2 营业执照复印件或电子件</li>
                        <li>• D0-3 法定代表人身份证明材料</li>
                        <li>• D0-4 经办人或联系人信息</li>
                      </ul>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/70 bg-white space-y-1">
                      <p className="font-semibold text-slate-800">5.1 税务/财税托管资料</p>
                      <ul className="space-y-0.5 text-slate-600">
                        <li>• D1-1 税务系统授权</li>
                        <li>• D1-2 银行流水、回单或相关查询授权</li>
                        <li>• D1-3 近期财务数据及账务资料</li>
                        <li>• D1-4 发票、合同、票据等记账所需资料</li>
                        <li>• D1-5 存量接管所需的历史申报、账务及税务资料</li>
                      </ul>
                    </div>
                  </div>
                </section>

                {/* 六、责任与说明 */}
                <section className="space-y-1.5">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    六、责任与说明
                  </h4>
                  <ol className="list-decimal pl-4 space-y-1.5 text-slate-600">
                    <li>委托方应保证其提供的资料、信息、数据真实、准确、完整、及时。如因资料错误、遗漏、延迟或授权不完整导致申报、缴费、办理事项延误或产生风险的，由委托方自行承担相应责任。</li>
                    <li>委托方应根据受托方服务需要，及时完成系统授权、资料提交、信息确认、费用支付等配合事项。</li>
                    <li>受托方根据委托方勾选的服务范围提供相应托管服务，并按约定周期交付申报回执、明细、报表或其他服务资料。</li>
                    <li>受托方仅在委托方提供资料及授权完整、有效的基础上开展服务。因委托方未及时提供资料、未完成确认、未按时支付相关款项或系统原因导致事项无法办理的，受托方不承担由此产生的责任。</li>
                    <li>如涉及 UKey、U 盾、账号、密码、电子印章等介质或权限代管，双方应另行签署《介质交接确认》或类似文件，并明确交接内容、使用范围及保管责任。</li>
                    <li>双方应对在服务过程中知悉或取得的企业经营信息、财务数据、税务资料、人员信息、系统账号、授权信息及其他非公开信息予以保密，并采取合理措施保障相关资料和信息安全。未经对方同意，任何一方不得向无关第三方披露、提供、转让或用于本委托单约定服务范围以外的用途，但法律法规、主管部门要求、系统办理要求或履行本委托单所必需的情形除外。服务终止后，本条保密义务仍继续有效。</li>
                    <li>本委托单未尽事项，双方可另行签署补充单、服务确认单或其他书面文件。补充文件与本委托单具有同等效力。</li>
                    <li>本委托单约定的服务时长届满后，如双方未书面提出终止，且委托方继续接受服务、提交资料、使用系统授权或支付相关费用的，视为双方同意按标准服务价格及标准服务期限继续延续服务，双方无需另行签署新的委托单。</li>
                    <li>服务费一经收取不予退还，委托方如需终止服务，应提前与受托方沟通，并完成资料交接、费用结算、授权解除等相关事项。服务终止前已发生或已办理的服务事项，双方仍应按实际情况完成确认及结算。</li>
                    <li>因法律法规、政策口径、主管部门要求、系统规则或第三方平台规则调整，导致服务内容、办理流程、资料要求发生变化的，双方应按届时实际要求配合调整。</li>
                    <li>本委托单未列明费用按实际发生情况另行确认并结算。</li>
                  </ol>
                </section>

                {/* 七、企业状态及协助事项确认 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    七、企业状态及协助事项确认
                  </h4>
                  <p>为便于确认后续服务承接范围，委托方确认企业当前状态如下：</p>
                  <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 space-y-2">
                    <div>
                      <span className="font-medium text-slate-800 mr-2">1. 银行基本户开户：</span>
                      {renderCheckOpt('已完成', custodyInfo?.bankAccountStatus === '已完成')}
                      {renderCheckOpt('未完成，需协助办理', custodyInfo?.bankAccountStatus === '未完成，需协助办理')}
                      {renderCheckOpt('未完成，自行办理', custodyInfo?.bankAccountStatus === '未完成，自行办理')}
                    </div>
                    <div>
                      <span className="font-medium text-slate-800 mr-2">2. 税务报道：</span>
                      {renderCheckOpt('已完成', custodyInfo?.taxRegistrationStatus === '已完成')}
                      {renderCheckOpt('未完成，需协助办理', custodyInfo?.taxRegistrationStatus === '未完成，需协助办理')}
                      {renderCheckOpt('未完成，自行办理', custodyInfo?.taxRegistrationStatus === '未完成，自行办理')}
                    </div>
                    <div>
                      <span className="font-medium text-slate-800 mr-2">3. 税务类型：</span>
                      {renderCheckOpt('小规模纳税人', custodyInfo?.taxpayerType === '小规模纳税人')}
                      {renderCheckOpt('一般纳税人', custodyInfo?.taxpayerType === '一般纳税人')}
                      {renderCheckOpt('尚未确认', custodyInfo?.taxpayerType === '尚未确认')}
                    </div>
                    <div>
                      <span className="font-medium text-slate-800 mr-2">4. 社保单位开户：</span>
                      {renderCheckOpt('已完成', custodyInfo?.socialSecurityStatus === '已完成')}
                      {renderCheckOpt('未完成，需协助办理', custodyInfo?.socialSecurityStatus === '未完成，需协助办理')}
                      {renderCheckOpt('未完成，自行办理', custodyInfo?.socialSecurityStatus === '未完成，自行办理')}
                      {renderCheckOpt('暂不需要', custodyInfo?.socialSecurityStatus === '暂不需要')}
                    </div>
                    <div>
                      <span className="font-medium text-slate-800 mr-2">5. 公积金单位开户：</span>
                      {renderCheckOpt('已完成', custodyInfo?.housingFundStatus === '已完成')}
                      {renderCheckOpt('未完成，需协助办理', custodyInfo?.housingFundStatus === '未完成，需协助办理')}
                      {renderCheckOpt('未完成，自行办理', custodyInfo?.housingFundStatus === '未完成，自行办理')}
                      {renderCheckOpt('暂不需要', custodyInfo?.housingFundStatus === '暂不需要')}
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    说明：如上述事项尚未完成，可能影响后续税务/财税托管服务的开展。委托方选择由受托方协助办理的，应按要求提供资料，并完成授权、签字、盖章、实名认证等配合事项。具体办理结果以银行、税务、人社、公积金等相关部门或系统审核结果为准。
                  </p>
                </section>

                {/* 八、本次服务确认 */}
                <section className="space-y-2">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    八、本次服务确认
                  </h4>
                  <div className="p-3.5 rounded-xl bg-[#F8FCFB] border border-[#2AA894]/25 space-y-2 tabular-nums">
                    <div>
                      <span className="text-slate-500 block mb-1">本次确认套餐及服务项目（{plan.tierName}）：</span>
                      <div className="space-y-1 pl-1">
                        {items.map((it) => (
                          <div key={it.id} className="flex items-center justify-between gap-2 text-slate-700">
                            <span>
                              <span className="text-[#1D6C5E] mr-1.5">■</span>
                              {it.name}
                            </span>
                            <span className={it.price === 0 ? 'text-[#2AA894] font-semibold' : 'font-semibold text-slate-800'}>
                              {it.price === 0 ? '免除' : `¥${formatMoney(it.price)}.00`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-200/70 grid grid-cols-1 sm:grid-cols-2 gap-y-1.5 gap-x-6">
                      <div className="sm:col-span-2">
                        <span className="text-slate-500 mr-2">税务类型：</span>
                        {renderCheckOpt('小规模纳税人', resolvedTaxType === '小规模纳税人')}
                        {renderCheckOpt('一般纳税人', resolvedTaxType === '一般纳税人')}
                        {resolvedTaxType === '尚未确认' && renderCheckOpt('尚未确认', true)}
                      </div>
                      <div>
                        <span className="text-slate-500">托管起始月份：</span>
                        <span className="font-semibold text-slate-800">{startMonthStr}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">服务时长：</span>
                        <span className="font-semibold text-slate-800">12 个月（1年标准服务期）</span>
                      </div>
                      <div>
                        <span className="text-slate-500">参考原价合计：</span>
                        <span className="text-slate-500 line-through">¥{formatMoney(totalOriginal)}.00</span>
                      </div>
                      <div>
                        <span className="text-slate-500">本次实付金额：</span>
                        <span className="font-bold text-[#1D6C5E]">¥{formatMoney(finalPrice)}.00</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 九、签署盖章 */}
                <section className="space-y-2 pb-1">
                  <h4 className="font-bold text-slate-900 text-xs sm:text-[13px] border-l-2 border-[#2AA894] pl-2">
                    九、签署确认
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 rounded-xl border border-slate-200/70 bg-white space-y-1">
                      <p className="font-semibold text-slate-800">
                        委托方（盖章）：{custodyInfo?.companyName || '—'}
                      </p>
                      <p className="text-slate-500">
                        授权代表/经办人：{custodyInfo?.contactName || order.contactName || '—'}
                      </p>
                      <p className="text-slate-400 tabular-nums">
                        日期：{yearStr} 年 {monthStr} 月 {dayStr} 日
                      </p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200/70 bg-white space-y-1">
                      <p className="font-semibold text-slate-800">受托方（盖章）：班步企业管理服务有限公司</p>
                      <p className="text-slate-500">经办人：班步一企通专属服务顾问</p>
                      <p className="text-slate-400 tabular-nums">
                        日期：{yearStr} 年 {monthStr} 月 {dayStr} 日
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            ) : (
              <div className="space-y-4 text-xs text-slate-600 leading-relaxed max-h-[55vh] overflow-y-auto pr-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-1">班步一企通服务委托单</h4>
                  <p>
                    委托方委托上海班步企程科技有限公司（以下简称“受托方”）提供班步一企通相关企业服务。本文列明可提供的服务范围、标准价格和双方的一般权利义务。<strong className="text-slate-800">具体购买的服务项目、优惠、服务期限和应付金额，以双方确认的订单或服务确认记录为准；仅列于本文的项目，不视为已经购买。</strong>
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50/70 border border-slate-200/70">
                  <p className="font-medium text-slate-800 mb-0.5">
                    {/*
                      甲方 = 第 1 步验证过的经办手机号。原来的 `order.contactName` 从来没有任何地方采集
                      （填报页那个「经办人姓名」只在前面的清单里显示破折号），协议上就一直是「＿＿＿＿」，
                      等于没写委托方是谁。
                    */}
                    委托方（甲方）：{order.contactPhone || '＿＿＿＿'}
                  </p>
                  <p className="font-medium text-slate-800">受托方（乙方）：上海班步企程科技有限公司</p>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-1.5">一、服务内容及标准价格</h4>

                  <div className="space-y-2.5">
                    <div className="pl-2.5 border-l-2 border-[#36B39E]/30">
                      <h5 className="font-bold text-slate-800 text-xs mb-0.5">1. 注册代理服务</h5>
                      <p className="mb-1"><strong className="text-slate-800">标准价格：人民币 600 元／户次。</strong></p>
                      <p className="mb-1">
                        包括 AI 注册咨询、企业名称申报协助、法定代表人和股东实名认证协助、设立登记办理、营业执照领取及约定印章刻制。受托方交付营业执照及约定印章后，本项服务完成。银行开户、税务报到等后续事项属于其他服务。
                      </p>
                      <p>
                        注册代理服务单独计费，与零申报服务独立核算。首次合作并购买一年期税务／财税托管服务的，可减免注册代理服务费；具体优惠以双方确认的订单为准。已单独收取的注册代理服务费不抵扣后续服务费。
                      </p>
                    </div>

                    <div className="pl-2.5 border-l-2 border-[#36B39E]/30">
                      <h5 className="font-bold text-slate-800 text-xs mb-0.5">2. 税务／财税托管服务</h5>
                      <p className="mb-1"><strong className="text-slate-800">标准价格：小规模纳税人人民币 2,500 元／年；一般纳税人人民币 3,000 元／年。</strong></p>
                      <p className="mb-1">
                        标准范围包括银行开户协助、税务报到、票据整理及记账、纳税申报、申报回执及账务资料归档、月度基础报表与对账、税务事项提醒及财税基础风险提示、基础税务／财税咨询、发票开具协助、年度汇算清缴及工商年报办理协助。具体办理项目、资料传递与交付方式以双方确认的服务订单及办理安排为准；银行开户、税务事项的办理结果以有关机构审核为准。
                      </p>
                      <p>
                        历史账务补录、补申报、税务异常处理、工商变更或注销、专项审计等超出标准范围的事项，双方另行确认服务内容及费用。
                      </p>
                    </div>

                    <div className="pl-2.5 border-l-2 border-[#36B39E]/30">
                      <h5 className="font-bold text-slate-800 text-xs mb-0.5">3. 零申报服务</h5>
                      <p className="mb-1"><strong className="text-slate-800">标准价格：人民币 600 元／年。</strong></p>
                      <p className="mb-1">
                        包括符合适用条件的基础纳税申报维护、申报回执整理与反馈、基础税务提醒及标准范围内的基础税务咨询。
                      </p>
                      <p className="mb-1">
                        零申报应以真实经营情况和税务规定为依据。企业发生收入、成本费用、工资薪金、开票或其他影响申报口径的事项时，委托方应及时告知受托方；双方应据实调整申报和服务范围。企业没有收入，不当然意味着可以按零申报处理。零申报服务不包含实际经营账务处理、发票开具、异常处理、税务变更、注销等事项。
                      </p>
                      <p>
                        委托方改购一年期税务／财税托管服务的，已支付的当期零申报服务费可抵扣人民币 600 元，抵扣与服务衔接以双方确认的订单为准；注册代理服务费不参与抵扣。<strong className="text-slate-800">经营情况变化不自动产生购买一年期服务或扣款的义务。</strong>
                      </p>
                    </div>

                    <div className="pl-2.5 border-l-2 border-[#36B39E]/30">
                      <h5 className="font-bold text-slate-800 text-xs mb-0.5">4. 人力资源托管服务</h5>
                      <p className="mb-1">
                        <strong className="text-slate-800">标准价格：人民币 20 元／人／月。</strong>计费人数按当月实际在缴社保／公积金人数与当月个人所得税申报人数两者中的较高值计算，具体人数由双方核对。
                      </p>
                      <p>
                        标准范围包括社保及公积金增减员和缴费办理、薪资核算及工资表制作、个人所得税扣缴申报、月度明细与回执归档、人力资源基础管理及基础合规咨询。工资、税款、社保和公积金等应缴款项由委托方承担。
                      </p>
                    </div>

                    <div className="pl-2.5 border-l-2 border-[#36B39E]/30">
                      <h5 className="font-bold text-slate-800 text-xs mb-0.5">5. 政府补贴服务</h5>
                      <p className="mb-1">
                        <strong className="text-slate-800">标准价格：按单个项目实际到账的补贴金额分段累进计费，0—10 万元部分为 15%，超过 10 万元部分为 10%。</strong>同一项目分批到账的，按累计到账金额核算，并扣除该项目已支付的服务费；未到账部分不收取对应服务费。
                      </p>
                      <p>
                        标准范围包括政策匹配、申报资格初步判断、材料清单整理、材料规范化及系统填报协助、进度跟进、结果反馈和资料归档。具体申报项目须由双方另行确认。申报条件、受理与审核结果、补贴金额和拨付时间，以政府部门、园区或主管单位的最终结果为准，受托方不承诺申报成功或补贴到账。合作期间已经双方确认并完成申报的项目，合作结束后到账的，仍按本项约定结算。
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-1.5">二、双方责任与服务办理</h4>
                  <ol className="list-decimal pl-5 space-y-1">
                    <li>委托方应及时提供真实、准确、完整的资料、原始凭证和必要授权，完成身份核验、信息确认及依法应由其承担的费用支付。因资料不实、不全或配合延迟产生的后果，按实际原因及各方过错承担责任。</li>
                    <li>受托方按双方确认的项目和服务范围办理事项，及时反馈进度及结果，对自身过错依法承担责任。因主管部门、银行或第三方系统故障影响办理的，受托方应及时告知并协助处理。</li>
                    <li>涉及代理记账的，双方应在具体服务订单或配套文件中明确会计资料的交接、签收，财务会计报告的编制与提供、会计档案保管及终止后的会计业务交接方式。</li>
                    <li>服务事项增加、调整或超出标准范围的，双方应另行确认对应的服务内容及费用。政策、主管部门要求或办理系统规则变化时，双方应按实际要求协商调整办理安排。</li>
                    <li>涉及 UKey、U 盾、账号、密码或电子印章等介质或权限代管的，双方另行确认交接内容、使用范围、保管责任及返还方式。受托方不得超出授权范围使用。</li>
                  </ol>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-1.5">三、保密与信息保护</h4>
                  <p className="mb-1">
                    双方应对合作中知悉的经营信息、财税资料、员工个人信息、薪酬社保信息及账号授权信息保密，并采取合理的安全措施。除履行已确认服务及法律法规要求外，不得超出委托目的使用或向无关第三方披露；合作结束后保密义务继续有效。
                  </p>
                  <p>
                    政府补贴项目需由第三方机构协助办理，或需向园区运营方、合作服务机构提供相关数据的，受托方应在具体项目中明确接收方、处理目的、必要的数据范围及安全责任。涉及个人信息的，应依法履行告知、取得同意等义务；企业确认本文不替代相关个人依法需要作出的同意。
                  </p>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-1.5">四、变更、终止与结算</h4>
                  <p>
                    双方对具体服务的购买、期限、优惠和付款作单独确认。服务到期后的续期及价格，以届时双方确认的订单或续费记录为准。任一方拟终止具体服务的，应通知对方，并配合办理已开展事项的确认、会计及其他资料交接、介质返还、权限解除和费用结算。已经履行的服务及已完成申报而后续到账的补贴项目，按相应约定结算；未履行部分的费用由双方根据实际履行情况和适用法律处理。
                  </p>
                </div>

                <div>
                  <h4 className="font-bold text-slate-800 text-xs mb-1.5">五、确认方式</h4>
                  <p className="mb-1">
                    双方通过签署、电子确认或其他能够识别确认主体和确认内容的方式确认本文。订单或服务确认记录应载明实际购买的项目、期限、应付金额及适用优惠，并与本文共同构成相应服务的依据；针对具体项目的确认与本文不一致的，以该项目的具体约定为准。线上确认时，应向委托方展示可查阅的协议内容，并对价格、续费、责任限制等有重大利害关系的条款作出醒目提示，留存确认内容、操作人、时间及对应订单记录。
                  </p>
                  <p>
                    企业尚未设立时，注册代理事项由实际申请人确认；企业成立后的其他服务，由企业或有权代表企业的人员另行确认。
                  </p>
                </div>
              </div>
            )}

            {isCustody ? (
              <div className="pt-3.5 mt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
                {isAgreementSigned ? (
                  <div className="text-xs text-emerald-700 font-medium">
                    已电子签署生效（签署时间：{agreementSignedAt || '已完成'}）
                  </div>
                ) : signStatus === '20' ? (
                  <div className="text-xs text-slate-600">
                    甲方已完成签署，乙方（上海班步企程科技有限公司）正在自动盖章，一般几分钟内完成。
                  </div>
                ) : signStatus === '40' || signStatus === '50' ? (
                  <div className="text-xs text-amber-700">
                    上次签署未完成（{signStatus === '40' ? '拒签/撤销/签章失败' : '已作废'}），可重新发起签署。
                  </div>
                ) : (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={signConfirmChecked}
                      onChange={(e) => setSignConfirmChecked(e.target.checked)}
                      className="w-4 h-4 text-[#36B39E] border-slate-300 rounded focus:ring-[#36B39E] cursor-pointer shrink-0"
                    />
                    <span>我已确认上述《企业服务委托单》内容与费用无误，同意电子签署生效</span>
                  </label>
                )}

                <div className="flex items-center justify-end gap-2 shrink-0">
                  {isAgreementSigned ? (
                    <>
                      {/* 法大大合同页/下载页（接口文档 §二/§三 返回）；旧档没有快照时静默隐藏，只剩关闭 */}
                      {custodySign?.viewUrl && (
                        <a
                          href={custodySign.viewUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium transition-colors inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>查看合同</span>
                        </a>
                      )}
                      {custodySign?.downloadUrl && (
                        <a
                          href={custodySign.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium transition-colors inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>下载合同</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setHasAgreed(true);
                          setShowAgreementModal(false);
                        }}
                        className="px-5 py-2 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        关闭
                      </button>
                    </>
                  ) : signStatus === '20' ? (
                    <>
                      {onRefreshSignStatus && (
                        <button
                          type="button"
                          onClick={() => void silentRefreshSignStatus(true)}
                          className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer transition-colors inline-flex items-center gap-1"
                        >
                          <Clock className="w-3 h-3" />
                          <span>刷新状态</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowAgreementModal(false)}
                        className="px-5 py-2 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        暂不签署
                      </button>
                    </>
                  ) : signStatus === '40' || signStatus === '50' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowAgreementModal(false)}
                        className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer transition-colors"
                      >
                        暂不签署
                      </button>
                      <button
                        type="button"
                        id="btn-reinitiate-custody-sign"
                        onClick={handleCustodySignClick}
                        className="px-5 py-2 rounded-full bg-[#2AA894] hover:bg-[#1D6C5E] text-white text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>重新发起签署</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowAgreementModal(false)}
                        className="px-4 py-2 rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium cursor-pointer transition-colors"
                      >
                        暂不签署
                      </button>
                      <button
                        type="button"
                        id="btn-confirm-sign-custody-agreement"
                        onClick={handleCustodySignClick}
                        className="px-5 py-2 rounded-full bg-[#2AA894] hover:bg-[#1D6C5E] text-white text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5"
                      >
                        <PenTool className="w-3.5 h-3.5" />
                        <span>确认并签署服务协议</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="pt-3.5 mt-4 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setHasAgreed(true);
                    setShowAgreementModal(false);
                  }}
                  className="px-5 py-2 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  我已阅读并同意签署
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ================= MODAL 4: SERVICE DETAILS CONTENT MODAL ================ */}
      {/* ========================================================================= */}
      {showServiceContentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 border border-slate-200/80 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#E6F7F2] text-[#36B39E] flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">“班步一企通”服务内容与交付清单</h3>
                  <span className="text-[11px] text-slate-400">
                    当前开通套餐：{plan.tierName || (plan.selectedTier === 'standard' ? '企业注册服务' : plan.selectedTier === 'bundle_general' ? '全年无忧服务（一般纳税人）' : '全年无忧服务（小规模）')}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowServiceContentModal(false)}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs text-slate-600 leading-relaxed max-h-[60vh] overflow-y-auto pr-2">
              {/* Plan highlight card */}
              <div className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-800 text-xs sm:text-sm">
                      {plan.tierName || (plan.selectedTier === 'standard' ? '企业注册服务' : plan.selectedTier === 'bundle_general' ? '全年无忧服务（一般纳税人）' : '全年无忧服务（小规模）')}
                    </span>
                    <span className="text-[10px] font-medium text-[#2AA894] bg-white px-2 py-0.5 rounded border border-[#36B39E]/20">
                      生效中
                    </span>
                  </div>
                  <p className="text-slate-400 text-xs mt-0.5">
                    {isCustody
                      ? isZeroCustody
                        ? '不含公司注册 · 包含全年12个月按期零申报、年度汇算清缴、工商年报指导及已选协助开户服务'
                        : '不含公司注册 · 包含全年12个月财务代理记账报税、年度汇算清缴、工商年报及银行/税务/社保公积金开户协助'
                      : plan.selectedTier === 'standard'
                      ? '包含：全程政务网申代办、营业执照正副本原件领办、公安备案防伪芯片印章全套5枚及市监规费全免'
                      : '包含：【企业注册服务】全套（执照正副本+芯片5章+规费全免）及全年12个月记账报税托管'}
                  </p>
                </div>
                <div className="text-left sm:text-right shrink-0">
                  <span className="text-slate-400 text-[11px] block">结算金额</span>
                  <span className="text-lg font-black text-[#36B39E]">¥{formatMoney(order?.amount ?? finalPrice)}</span>
                </div>
              </div>

              {/* Service Items Table */}
              <div>
                <h4 className="font-bold text-slate-800 text-xs mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#36B39E]" />
                  <span>服务项目明细及服务标准</span>
                </h4>
                <div className="border border-slate-200/80 rounded-xl overflow-hidden divide-y divide-slate-100">
                  {items.map((item, idx) => (
                    <div key={item.id || idx} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#36B39E] shrink-0 mt-0.5" />
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-medium text-slate-800 text-xs">{item.name}</span>
                            {item.tag && (
                              <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200/60">
                                {item.tag}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400 block mt-0.5">{item.desc}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-medium text-xs pl-5 sm:pl-0">
                        {item.price === 0 ? (
                          <span className="text-emerald-600">¥0 (免费)</span>
                        ) : (
                          <span className="text-slate-800">¥{formatMoney(item.price)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Deliverables */}
              <div>
                <h4 className="font-bold text-slate-800 text-xs mb-2 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#36B39E]" />
                  <span>办结实体与电子交付清单</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {(plan.deliverables || [
                    '营业执照正本、副本原件（政务印制镭射防伪防复制）',
                    '公安备案特行芯片印章5枚（公章、财务章、发票章、合同章、法人章）',
                    '印章公安系统特行备案证明书与芯片编码凭证',
                    '公司章程原件与股东会决议标准备案文本',
                    '电子税务局开户账套档案与纳税人申报回执',
                    '单位社保、住房公积金独立专户编号凭证'
                  ]).map((del, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-slate-50/70 border border-slate-200/70 flex items-center gap-1.5 text-slate-700">
                      <Check className="w-3.5 h-3.5 text-[#36B39E] shrink-0 stroke-[2.5]" />
                      <span className="text-[11px]">{del}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Policy notes —— 末尾原来还有一句「办结物料顺丰安全包邮寄达」，2026-10-08 按用户要求删掉 */}
              <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200/60 text-emerald-800 text-[11px]">
                <strong>服务保障承诺：</strong>所选套餐与增值服务已完全缴清，绝无任何二次巧立名目加价。
              </div>
            </div>

            <div className="pt-3.5 mt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowServiceContentModal(false)}
                className="px-5 py-2 rounded-full bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold cursor-pointer transition-colors"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================================== */}
      {/* ==================== MODAL: WECOM CONSULTANT QR CODE ========================= */}
      {/* ============================================================================== */}
      {showWecomModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xs w-full p-5 border border-slate-200 animate-in fade-in zoom-in-95 duration-150 text-center">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#2AA894]" />
                <span className="text-xs font-bold text-slate-800">专属顾问企业微信</span>
              </div>
              <button
                type="button"
                onClick={() => setShowWecomModal(false)}
                className="w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-400 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="w-36 h-36 mx-auto bg-slate-50 p-2.5 rounded-xl border border-slate-200 flex flex-col items-center justify-center my-2">
              {wecomQr.loading ? (
                <span className="text-[11px] text-slate-400 leading-relaxed px-2">
                  正在获取专属顾问二维码…
                </span>
              ) : (
                <img src={wecomQr.url} alt="专属顾问企业微信二维码" className="w-full h-full object-contain" />
              )}
            </div>
            <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/60 inline-block mt-1">企业微信官方认证</span>
            <p className="text-[11px] text-slate-400 mt-2">微信扫一扫添加，专属顾问全程跟进代办</p>
          </div>
        </div>
      )}

      {/* Discard Confirmation Modal (shared across unpaid registration & unpaid custody) */}
      {showDiscardConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4 mx-auto">
              <Trash2 className="w-6 h-6 stroke-[2]" />
            </div>
            <h3 className="text-base font-bold text-slate-900 text-center mb-2">
              {isCustody ? '确认作废当前企业托管服务？' : '确认作废当前注册服务？'}
            </h3>
            <p className="text-xs text-slate-500 text-center leading-relaxed mb-6">
              {isCustody
                ? '作废后，当前未支付的托管订单、委托协议及已选方案将被清除。您可以随时重新新增企业服务。'
                : '作废后，当前未支付的订单、委托协议及已选方案将被清除。您可以重新发起新的公司设立服务。'}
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
                  if (onDiscardCurrentService) {
                    onDiscardCurrentService();
                  }
                }}
                className="py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                确认作废
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================================== */}
      {/* ============== MODAL: UPLOAD BUSINESS LICENSE (CUSTODY STEP 2) =============== */}
      {/* ============================================================================== */}
      {showLicenseModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            // 上传在途不关弹窗：请求结果还要写回本组件的 OCR 展示态
            if (!isUploadingLicense) setShowLicenseModal(false);
          }}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 border border-slate-200/80 shadow-2xl animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#E6F7F2] text-[#2AA894] flex items-center justify-center shrink-0">
                  <Upload className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-800">上传企业营业执照</h3>
                  <p className="text-[11px] text-slate-400">
                    委托主体：{custodyInfo?.companyName || '待确认企业'} · 仅用于官方渠道资质核验与托管建档
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isUploadingLicense) setShowLicenseModal(false);
                }}
                className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
                aria-label="关闭弹窗"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Hidden File Input */}
            <input
              ref={licenseInputRef}
              type="file"
              accept="image/jpeg,image/png,.jpg,.jpeg,.png"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && !isUploadingLicense) {
                  handleLicenseFileSelect(file);
                }
                e.target.value = '';
              }}
            />

            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingLicense(true);
              }}
              onDragLeave={() => setIsDraggingLicense(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingLicense(false);
                const file = e.dataTransfer.files?.[0];
                if (file && !isUploadingLicense) {
                  handleLicenseFileSelect(file);
                }
              }}
              onClick={() => {
                if (!isUploadingLicense) licenseInputRef.current?.click();
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-all cursor-pointer ${
                isDraggingLicense
                  ? 'border-[#2AA894] bg-[#F0FAF7]'
                  : draftLicense
                  ? 'border-emerald-300 bg-emerald-50/35 hover:border-[#2AA894]'
                  : 'border-slate-200 bg-slate-50/60 hover:border-[#2AA894]/70 hover:bg-[#F7FCFA]'
              }`}
            >
              {draftLicense ? (
                <div className="space-y-3">
                  {localLicensePreviewUrl ? (
                    <div className="mx-auto max-h-44 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 inline-block">
                      <img
                        src={localLicensePreviewUrl}
                        alt="营业执照预览"
                        className="max-h-40 w-auto object-contain rounded"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-emerald-100 text-[#1D6C5E] flex items-center justify-center mx-auto">
                      <FileCheck2 className="w-6 h-6" />
                    </div>
                  )}
                  <div>
                    <div className="text-xs font-bold text-slate-800 break-all">
                      {draftLicense.fileName}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                      文件大小：{draftLicense.fileSize} · 选择时间：{draftLicense.uploadedAt}
                    </div>
                  </div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D6C5E] bg-white px-3 py-1 rounded-lg border border-emerald-200">
                    <Upload className="w-3 h-3" />
                    <span>点击或拖拽更换其他文件</span>
                  </div>
                </div>
              ) : (
                <div className="py-3 space-y-2">
                  <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-[#2AA894] flex items-center justify-center mx-auto shadow-2xs">
                    <ImageIcon className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-bold text-slate-800">
                    点击选择文件，或将营业执照拖拽至此区域
                  </div>
                  <p className="text-[11px] text-slate-400">
                    支持营业执照正本或副本高清照片 / 电子营业执照（JPG、PNG 格式，10MB 以内）；上传后系统将自动识别工商注册信息
                  </p>
                </div>
              )}
            </div>

            {/* OCR 识别结果（接口文档 §一 返回）：上传成功后展示、供用户核对工商注册信息；不符可重新选图再传 */}
            {licenseOcr && (
              <div className="mt-3.5 p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1D6C5E] mb-2">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>营业执照识别结果（请核对）</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[11px]">
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">企业名称</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.companyName || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">信用代码</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.creditCode || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">法定代表人</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.legalRepName || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">企业类型</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.companyType || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0 sm:col-span-2">
                    <span className="text-slate-400 shrink-0">注册地址</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.regAddress || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">成立日期</span>
                    <span className="text-slate-700 font-medium">{licenseOcr.establishDate || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0">
                    <span className="text-slate-400 shrink-0">有效期</span>
                    <span className="text-slate-700 font-medium">{licenseOcr.validPeriod || '—'}</span>
                  </div>
                  <div className="flex gap-1.5 min-w-0 sm:col-span-2">
                    <span className="text-slate-400 shrink-0">注册资本</span>
                    <span className="text-slate-700 font-medium break-all">{licenseOcr.capital || '—'}</span>
                  </div>
                </div>
                {licenseOcr.business && (
                  <div className="mt-1.5 flex gap-1.5 text-[11px] min-w-0">
                    <span className="text-slate-400 shrink-0">经营范围</span>
                    <span className="text-slate-600 leading-relaxed break-all">{licenseOcr.business}</span>
                  </div>
                )}
                <p className="mt-2 text-[11px] text-slate-400">
                  识别结果与执照不符时，请在上方区域重新选择更清晰的图片后再次上传。
                </p>
              </div>
            )}

            {/* Upload guidance（设计稿此处还有「使用示例营业执照」demo 按钮，2026-12-29 用户要求删除） */}
            <div className="mt-3.5 p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <div className="text-[11px] text-slate-500 leading-relaxed">
                请确保统一社会信用代码、企业名称、法定代表人及公章区域清晰完整，无反光遮挡。
              </div>
            </div>

            {/* Footer actions */}
            <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-end gap-2.5">
              {licenseOcr ? (
                /* 已出识别结果：单「完成」按钮收口（本次真上传过才 toast）；想换图可在上方重新选择 */
                <button
                  type="button"
                  id="btn-license-upload-done"
                  onClick={handleLicenseModalDone}
                  className="px-5 py-2 rounded-xl bg-[#36B39E] hover:bg-[#2AA894] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  完成
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowLicenseModal(false)}
                    disabled={isUploadingLicense}
                    className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed text-slate-600 text-xs font-medium cursor-pointer transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    id="btn-confirm-upload-license"
                    onClick={handleConfirmLicenseUpload}
                    disabled={!draftLicense || isUploadingLicense}
                    className="px-5 py-2 rounded-xl bg-[#2AA894] hover:bg-[#1D6C5E] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer transition-colors inline-flex items-center gap-1.5 shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {isUploadingLicense
                        ? '上传识别中…'
                        : hasLicense
                        ? '保存更新营业执照'
                        : '确认上传营业执照'}
                    </span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
