/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useCardBenefit } from '../context/CardBenefitContext';
import {
  evaluateRecommendations,
  formatCurrency,
  formatBigNumber,
  getLocalDateString,
  getNowLocalDateTimeString,
  CARD_TYPE_LABELS,
  PAYMENT_CHANNEL_OPTIONS,
  getChannelLabel,
  getActivityChannels,
  intersectChannelLists,
  inferCardType,
  isCardTypeCompatible,
  normalizeKey,
  extractDateStr
} from '../utils/engine';
import { RecommendationResult, CardType } from '../types/cardBenefit';
import { NumericInput } from './NumericInput';
import {
  Sparkles,
  TrendingUp,
  Clock,
  CheckCircle2,
  AlertCircle,
  Tag,
  Coins,
  Upload,
  Download
} from 'lucide-react';

const QUICK_AMOUNTS = [
  { label: '¥2 (地铁起步)', value: 2 },
  { label: '¥5 (日常通勤)', value: 5 },
  { label: '¥18 (笔笔返门槛)', value: 18 },
  { label: '¥50', value: 50 },
  { label: '¥100 (满减门槛)', value: 100 },
  { label: '¥500 (食惠狂欢)', value: 500 },
  { label: '¥1000 (3倍积分/快捷支付)', value: 1000 },
  { label: '¥5000 (抽奖/返15刷卡金)', value: 5000 },
  { label: '¥8000 (交行二重抽奖)', value: 8000 }
];

const SCENES = [
  { id: 'subway', label: '地铁出行' },
  { id: 'bus', label: '公交车' },
  { id: 'shared_bike', label: '共享单车' },
  { id: 'dining', label: '餐饮美食' },
  { id: 'shopping', label: '商超便利' },
  { id: 'online_shop', label: '网上电商' },
  { id: 'entertainment', label: '休闲娱乐' },
  { id: 'bills', label: '生活缴费' },
  { id: 'any', label: '通用消费' }
];

const CHANNELS = [
  { id: 'any', label: '不限渠道' },
  ...PAYMENT_CHANNEL_OPTIONS.map(o => ({ id: o.value, label: o.label }))
];

interface RecommendationViewProps {
  onOpenSyncModal?: () => void;
}

function getNowTimeString(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

const CARD_TYPE_FILTERS: Array<{ id: 'all' | 'credit' | 'debit' | 'digital_cny'; label: string }> = [
  { id: 'all', label: '全部卡种' },
  { id: 'credit', label: '信用卡' },
  { id: 'debit', label: '储蓄卡/借记卡' },
  { id: 'digital_cny', label: '数字人民币' }
];

function getCardTypeBadgeClass(cardType: CardType, darkBg = false): string {
  if (cardType === 'digital_cny') {
    return darkBg
      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/30'
      : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/70 dark:border-rose-900/50';
  }
  if (cardType === 'debit') {
    return darkBg
      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/30'
      : 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 border border-cyan-200/70 dark:border-cyan-900/50';
  }
  if (cardType === 'credit') {
    return darkBg
      ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/30'
      : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-900/50';
  }
  return darkBg
    ? 'bg-white/10 text-slate-200 border border-white/15'
    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

export const RecommendationView: React.FC<RecommendationViewProps> = ({ onOpenSyncModal }) => {
  const { state, addFeedbackRecord } = useCardBenefit();

  const availableBanks = useMemo(() => {
    const banks = new Set<string>();
    state.rules.forEach(r => { if (r.bank) banks.add(r.bank); });
    state.activities.forEach(a => { if (a.bank) banks.add(a.bank); });
    state.rewardActivities.forEach(ra => { if (ra.bank) banks.add(ra.bank); });
    return ['all', ...Array.from(banks)];
  }, [state.rules, state.activities, state.rewardActivities]);

  const [amountInput, setAmountInput] = useState<string>('5');
  const [selectedScene, setSelectedScene] = useState<string>('subway');
  const [selectedChannel, setSelectedChannel] = useState<string>('any');
  const [selectedBank, setSelectedBank] = useState<string>('all');
  const [selectedCardType, setSelectedCardType] = useState<'all' | 'credit' | 'debit' | 'digital_cny'>('all');
  const [customTime, setCustomTime] = useState<string>(getNowTimeString);
  const [recordModalData, setRecordModalData] = useState<{
    result: RecommendationResult;
    channel: string;
    contributedActivities: string[];
    actualAmount: number;
    actualSavings: number;
    when: string;
    note: string;
  } | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const parsedAmount = Math.max(0, parseFloat(amountInput) || 0);

  const recommendations = useMemo(() => {
    return evaluateRecommendations(
      {
        amount: parsedAmount,
        scene: selectedScene,
        channel: selectedChannel,
        bank: selectedBank,
        cardType: selectedCardType === 'all' ? undefined : selectedCardType,
        currentTime: customTime,
        currentDate: getLocalDateString()
      },
      state.rules,
      state.activities,
      state.rewardActivities,
      state.feedback
    );
  }, [parsedAmount, selectedScene, selectedChannel, selectedBank, selectedCardType, customTime, state.rules, state.activities, state.rewardActivities, state.feedback]);

  const eligibleRecommendations = useMemo(() => {
    return recommendations.filter(r => r.isEligible);
  }, [recommendations]);

  const ineligibleRecommendations = useMemo(() => {
    return recommendations.filter(r => !r.isEligible);
  }, [recommendations]);

  const bestPick = eligibleRecommendations.length > 0 && eligibleRecommendations[0].totalEffectiveBenefit > 0
    ? eligibleRecommendations[0]
    : null;
  const otherPicks = bestPick
    ? eligibleRecommendations.slice(1)
    : eligibleRecommendations;

  // Compute compatible activities & allowed concrete payment channels for the record confirmation modal
  const modalChannelContext = useMemo(() => {
    if (!recordModalData) {
      return {
        compatibleActivities: [] as Array<{ name: string; channels: string[]; label: string }>,
        allowedChannels: PAYMENT_CHANNEL_OPTIONS.map(o => o.value),
        isRestrictedByActivity: false
      };
    }

    const { result, contributedActivities } = recordModalData;
    const todayStr = getLocalDateString();

    const compatibleList: Array<{ name: string; channels: string[]; label: string }> = [];

    for (const act of state.activities) {
      const startD = extractDateStr(act.start);
      const endD = extractDateStr(act.end);
      if (endD && todayStr > endD) continue;
      if (startD && todayStr < startD) continue;
      const actCardType = inferCardType(act);
      if (!isCardTypeCompatible(result.cardType, actCardType, act.includedCardTypes, act.bank)) continue;
      const bankOk =
        act.bank === '通用/多行' ||
        act.bank === '不限' ||
        !act.bank ||
        act.bank === result.bank ||
        (act.bank === '支付宝' && result.cardType !== 'digital_cny');
      if (!bankOk) continue;

      const chs = getActivityChannels(act);
      compatibleList.push({
        name: act.name,
        channels: chs,
        label: chs.includes('any') ? '不限渠道' : chs.map(getChannelLabel).join('·')
      });
    }

    for (const combo of state.rewardActivities) {
      const startD = extractDateStr(combo.start);
      const endD = extractDateStr(combo.end);
      if (endD && todayStr > endD) continue;
      if (startD && todayStr < startD) continue;
      const comboCardType = inferCardType(combo);
      if (!isCardTypeCompatible(result.cardType, comboCardType, combo.includedCardTypes, combo.bank)) continue;
      const bankOk =
        combo.bank === '通用/多行' ||
        combo.bank === '不限' ||
        !combo.bank ||
        combo.bank === result.bank;
      if (!bankOk) continue;

      const chs = combo.channels && combo.channels.length > 0 ? combo.channels.map(normalizeKey) : ['any'];
      compatibleList.push({
        name: combo.name,
        channels: chs,
        label: chs.includes('any') ? '不限渠道' : chs.map(getChannelLabel).join('·')
      });
    }

    // Start from rule's inherent channel constraint
    const baseChannels =
      result.eligibleChannels && result.eligibleChannels.length > 0
        ? result.eligibleChannels
        : result.cardType === 'digital_cny'
        ? ['digital_cny']
        : PAYMENT_CHANNEL_OPTIONS.map(o => o.value);

    let allowed = baseChannels;
    let isRestrictedByActivity = false;

    for (const actName of contributedActivities) {
      const match = compatibleList.find(item => item.name === actName);
      if (match && !match.channels.includes('any')) {
        allowed = intersectChannelLists(allowed, match.channels);
        isRestrictedByActivity = true;
      }
    }

    // Ensure concrete options (excluding 'any' so PocketGains always receives an explicit channel)
    const concreteAllowed = allowed.filter(c => c !== 'any');
    return {
      compatibleActivities: compatibleList,
      allowedChannels: concreteAllowed.length > 0 ? concreteAllowed : PAYMENT_CHANNEL_OPTIONS.map(o => o.value),
      isRestrictedByActivity
    };
  }, [recordModalData, state.activities, state.rewardActivities]);

  const handleApplyRecommendation = (rec: RecommendationResult) => {
    const defaultWhen = customTime ? `${getLocalDateString()} ${customTime}` : getNowLocalDateTimeString();
    const initialContributed = rec.triggeredActivityNames || [];

    // Compute initial concrete channel matching the query, rule, and triggered activities
    let candidateChannels =
      rec.eligibleChannels && rec.eligibleChannels.length > 0
        ? rec.eligibleChannels.filter(c => c !== 'any')
        : PAYMENT_CHANNEL_OPTIONS.map(o => o.value);

    for (const actName of initialContributed) {
      const act = state.activities.find(a => a.name === actName);
      if (act) {
        candidateChannels = intersectChannelLists(candidateChannels, getActivityChannels(act));
      }
      const combo = state.rewardActivities.find(c => c.name === actName);
      if (combo && combo.channels?.length) {
        candidateChannels = intersectChannelLists(candidateChannels, combo.channels);
      }
    }
    candidateChannels = candidateChannels.filter(c => c !== 'any');
    if (candidateChannels.length === 0) {
      candidateChannels = PAYMENT_CHANNEL_OPTIONS.map(o => o.value);
    }

    const normSelected = normalizeKey(selectedChannel);
    const normRecCh = normalizeKey(rec.channel);

    let resolvedChannel = candidateChannels[0];
    if (normSelected && normSelected !== 'any' && candidateChannels.includes(normSelected)) {
      resolvedChannel = normSelected;
    } else if (normRecCh && normRecCh !== 'any' && candidateChannels.includes(normRecCh)) {
      resolvedChannel = normRecCh;
    } else if (rec.cardType === 'digital_cny' && candidateChannels.includes('digital_cny')) {
      resolvedChannel = 'digital_cny';
    }

    setRecordModalData({
      result: rec,
      channel: resolvedChannel,
      contributedActivities: initialContributed,
      actualAmount: parsedAmount,
      actualSavings: rec.instantSavings > 0 ? rec.instantSavings : rec.cashbackReward,
      when: defaultWhen,
      note: rec.triggersCombo ? rec.triggeredComboDetails.join('; ') : ''
    });
  };

  const handleConfirmRecord = () => {
    if (!recordModalData) return;
    const { result, channel, contributedActivities, actualAmount, actualSavings, when, note } = recordModalData;

    const finalChannel = normalizeKey(channel) || 'alipay';

    addFeedbackRecord({
      ruleId: result.id,
      ruleName: result.name,
      bank: result.bank,
      cardType: result.cardType,
      scene: selectedScene,
      platform: result.platform,
      channel: finalChannel,
      amount: actualAmount,
      expected: result.instantSavings > 0 ? result.instantSavings : result.cashbackReward,
      actual: actualSavings,
      confirmed: true,
      result: actualSavings >= result.instantSavings ? 'confirmed' : 'discrepancy',
      when: when.replace('T', ' ') || getNowLocalDateTimeString(),
      note: note || result.notes || '',
      contributedActivities
    });

    setRecordModalData(null);
    setSuccessToast(
      `已通过「${getChannelLabel(finalChannel)}」成功记账！实测优惠 ${formatCurrency(actualSavings)} 已入账。`
    );
    setTimeout(() => setSuccessToast(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Toast */}
      {successToast && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex items-center gap-2 px-4 py-3 bg-emerald-600 text-white text-xs sm:text-sm font-medium rounded-xl shadow-lg animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Simulator Inputs Canvas - Mobile High-Density Optimized */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xs space-y-3.5 sm:space-y-5">
        {/* Top title & time */}
        <div className="flex items-center justify-between gap-2 pb-2.5 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              智能用卡决策与最优方案
            </h1>
            <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              输入拟消费金额与场景，多维匹配即时立减、达标返现、积分倍增与组合连击
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
            <Clock className="w-3.5 h-3.5 text-slate-400 hidden sm:inline" />
            <span className="hidden sm:inline">用卡时间:</span>
            <input
              type="time"
              value={customTime}
              onChange={e => setCustomTime(e.target.value)}
              className="px-2 py-1 text-xs font-mono font-medium bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={() => setCustomTime(getNowTimeString())}
              className="px-2 py-1 text-2xs font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors"
              title="重置为当前实时时间"
            >
              当前
            </button>
          </div>
        </div>

        {/* Row 1: Amount Input & Compact Scrollable Chips */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            <span>拟消费金额 (元)</span>
            <span className="sm:hidden text-2xs text-slate-400 font-mono">横滑选常用金额 →</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-32 sm:w-44 shrink-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-base sm:text-lg font-bold text-slate-400">¥</span>
              <input
                type="number"
                min="0.01"
                step="any"
                value={amountInput}
                onChange={e => setAmountInput(e.target.value)}
                placeholder="金额"
                className="w-full pl-7 pr-3 py-1.5 sm:py-2.5 text-lg sm:text-xl font-bold font-mono tracking-tight text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="flex overflow-x-auto scrollbar-none items-center gap-1.5 flex-1 min-w-0 py-0.5">
              {QUICK_AMOUNTS.map(item => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => setAmountInput(item.value.toString())}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                    parsedAmount === item.value
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs font-bold'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Row 2: Spend Scene Filter - Single line swipeable on mobile */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            <span>消费场景</span>
            <span className="sm:hidden text-2xs text-slate-400 font-mono">横滑切换 →</span>
          </div>
          <div className="flex overflow-x-auto scrollbar-none items-center gap-1.5 py-0.5 max-w-full">
            {SCENES.map(sc => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedScene(sc.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                  selectedScene === sc.id
                    ? 'bg-indigo-600 text-white shadow-xs font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 3: Payment Channel Filter - Single line swipeable on mobile */}
        <div>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            <span>支付渠道 / 平台</span>
            <span className="sm:hidden text-2xs text-slate-400 font-mono">横滑切换 →</span>
          </div>
          <div className="flex overflow-x-auto scrollbar-none items-center gap-1.5 py-0.5 max-w-full">
            {CHANNELS.map(ch => (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannel(ch.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 active:scale-95 ${
                  selectedChannel === ch.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-xs font-bold'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {ch.label}
              </button>
            ))}
          </div>
        </div>

        {/* Row 4: CardType & Bank Filter - Compact */}
        <div className="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs min-w-0">
          <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 min-w-0 max-w-full">
              <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">卡种体系:</span>
              {CARD_TYPE_FILTERS.map(ct => (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setSelectedCardType(ct.id)}
                  className={`px-2 py-0.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCardType === ct.id
                      ? 'bg-indigo-600 text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {ct.label}
                </button>
              ))}
            </div>
            <span className="text-2xs sm:text-xs text-slate-400 font-mono shrink-0">
              匹配到 {recommendations.length} 项方案
            </span>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-0.5 min-w-0 max-w-full">
            <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">机构:</span>
            {availableBanks.map(b => (
              <button
                key={b}
                type="button"
                onClick={() => setSelectedBank(b)}
                className={`px-2 py-0.5 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedBank === b
                    ? 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {b === 'all' ? '全部' : b}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Results Section */}
      {state.rules.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800/80 flex items-center justify-center mx-auto text-indigo-600 dark:text-indigo-400">
            <Upload className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">卡包当前为空 (纯净本地模式)</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              当前尚未导入任何用卡规则，所有数据仅保存在您本地设备中。请导入您的 JSON 备份，或前往「优惠记录与规则」手动添加规则。
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              onClick={onOpenSyncModal}
              className="px-4 py-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold rounded-xl hover:bg-slate-800 transition-colors flex items-center gap-1.5 shadow-xs"
            >
              <Download className="w-4 h-4" />
              <span>导入我的 JSON 备份</span>
            </button>
          </div>
        </div>
      ) : recommendations.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">暂无匹配的用卡优惠方案</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            当前输入的消费金额（¥{parsedAmount}）或筛选条件在此时间段未触发特定优惠。您可以尝试切换为【不限渠道】或调整金额。
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Spotlight: Best Overall Card */}
          {bestPick && (
            <div className="relative overflow-hidden bg-gradient-to-br from-indigo-900 via-slate-900 to-slate-950 text-white rounded-2xl p-4 sm:p-7 shadow-lg border border-indigo-500/20">
              {/* Highlight ribbon */}
              <div className="flex items-center justify-between gap-2 mb-3 sm:mb-4">
                <div className="flex items-center gap-2">
                  <div className="px-2 py-0.5 sm:px-2.5 sm:py-1 text-2xs sm:text-xs font-bold bg-amber-400 text-slate-950 rounded-md tracking-wide uppercase flex items-center gap-1">
                    <Sparkles className="w-3 h-3 fill-current" />
                    <span>首推最优</span>
                  </div>
                  <span className={`px-2 py-0.5 text-2xs font-semibold rounded-md ${getCardTypeBadgeClass(bestPick.cardType, true)}`}>
                    {CARD_TYPE_LABELS[bestPick.cardType]}
                  </span>
                  <span className="text-2xs sm:text-xs text-slate-300 font-medium">
                    综合回报 {bestPick.effectiveDiscountRate}%
                  </span>
                </div>
                <div className="text-2xs sm:text-xs text-slate-400 font-mono truncate">
                  {bestPick.bank} · {getChannelLabel(bestPick.channel)}
                </div>
              </div>

              {/* Main recommendation title & money metrics */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-center">
                <div className="lg:col-span-7 space-y-2 min-w-0">
                  <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-snug">
                    {bestPick.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2 sm:line-clamp-none">
                    {bestPick.notes || '符合当前消费场景与金额，享有专属优惠与达标返还。'}
                  </p>

                  {/* Conditions & Trigger tags (unboxed text style) */}
                  <div className="flex flex-wrap items-center gap-y-1 gap-x-2.5 text-2xs sm:text-xs text-slate-300 pt-0.5">
                    {bestPick.qualifications.map((q, idx) => (
                      <span key={idx} className="flex items-center gap-1 text-amber-200">
                        <Tag className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>{q}</span>
                      </span>
                    ))}
                    {bestPick.triggeredComboDetails.map((trig, idx) => (
                      <span key={idx} className="flex items-center gap-1 text-emerald-300">
                        <TrendingUp className="w-3 h-3 text-emerald-400 shrink-0" />
                        <span>{trig}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right side savings box */}
                <div className="lg:col-span-5 bg-white/10 backdrop-blur-md rounded-xl p-3.5 sm:p-5 border border-white/15 space-y-2.5 sm:space-y-3 min-w-0">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-300">综合预估总收益</span>
                    <span className="text-xl sm:text-3xl font-extrabold font-mono tabular-nums text-emerald-400">
                      +{formatCurrency(bestPick.totalEffectiveBenefit)}
                    </span>
                  </div>

                  <div className="space-y-1 sm:space-y-1.5 text-2xs sm:text-xs text-slate-300 border-t border-white/10 pt-2 font-mono">
                    {bestPick.instantSavings > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">即时立减</span>
                        <span className="text-white font-semibold">-{formatCurrency(bestPick.instantSavings)}</span>
                      </div>
                    )}
                    {bestPick.instantSavings > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">抵扣后实付</span>
                        <span className="text-amber-300 font-bold">
                          {formatCurrency(Math.max(0, parsedAmount - bestPick.instantSavings))}
                        </span>
                      </div>
                    )}
                    {bestPick.cashbackReward > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">达标返现</span>
                        <span className="text-emerald-300">+{formatCurrency(bestPick.cashbackReward)}</span>
                      </div>
                    )}
                    {bestPick.pointsReward > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">赠送积分</span>
                        <span className="text-sky-300">+{bestPick.pointsReward}分 (≈¥{bestPick.pointsValue})</span>
                      </div>
                    )}
                    {bestPick.lotteryChances > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">抽奖机会</span>
                        <span className="text-purple-300">
                          {bestPick.lotteryChances}次 (估值¥{bestPick.lotteryEstimatedValue})
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => handleApplyRecommendation(bestPick)}
                    className="w-full mt-1.5 py-2.5 sm:py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs sm:text-xs rounded-lg transition-colors flex items-center justify-center gap-2 shadow-sm min-h-[44px] active:scale-98"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>采纳此方案并一键记账</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* When no card is currently eligible with savings */}
          {!bestPick && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-7 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
                <Clock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  当前用卡时段与金额下暂无可直接生效的立减/返现方案
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                  当前设定用卡时间为 <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{customTime}</span>，拟消费 <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">¥{parsedAmount}</span>。
                  {ineligibleRecommendations.length > 0
                    ? ` 下方已为您列出 ${ineligibleRecommendations.length} 项存在专属优惠但当前未满足条件（如不在生效时段内或未达起用门槛）的卡片方案及明确原因。`
                    : ' 您可以尝试切换支付渠道或消费场景查看更多优惠。'}
                </p>
              </div>
            </div>
          )}

          {/* Secondary Candidate List for currently eligible cards */}
          {otherPicks.length > 0 && (
            <div className="space-y-2.5 pt-1 sm:pt-2">
              <div className="flex items-center justify-between text-xs">
                <h3 className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>{bestPick ? `其他备选推荐方案 (${otherPicks.length})` : `其他当前可用方案 (${otherPicks.length})`}</span>
                </h3>
                <span className="text-2xs text-slate-400">满足当前时段与消费门槛</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
                {otherPicks.map(rec => (
                  <div
                    key={rec.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 sm:p-4 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between space-y-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className="text-2xs sm:text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                          {rec.bank} · {getChannelLabel(rec.channel)}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className={`px-1.5 py-0.5 text-3xs font-semibold rounded ${getCardTypeBadgeClass(rec.cardType)}`}>
                            {CARD_TYPE_LABELS[rec.cardType]}
                          </span>
                          {rec.isBestInstant && (
                            <span className="px-1.5 py-0.5 text-3xs sm:text-2xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded">
                              立减最高
                            </span>
                          )}
                        </div>
                      </div>

                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white line-clamp-1">
                        {rec.name}
                      </h4>
                      <p className="text-2xs sm:text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                        {rec.notes || '符合消费门槛'}
                      </p>

                      {/* Trigger combo indicator */}
                      {rec.triggersCombo && (
                        <div className="mt-1 text-3xs sm:text-2xs text-emerald-600 dark:text-emerald-400 font-medium truncate">
                          ✦ {rec.triggeredComboDetails[0]}
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="text-xs sm:text-sm font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{formatCurrency(rec.totalEffectiveBenefit)}
                        </div>
                        <div className="text-3xs sm:text-2xs text-slate-400 font-mono">
                          {rec.instantSavings > 0
                            ? `立减¥${rec.instantSavings}`
                            : rec.cashbackReward > 0
                            ? `返现¥${rec.cashbackReward}`
                            : `${rec.pointsReward}积分`}
                        </div>
                      </div>

                      <button
                        onClick={() => handleApplyRecommendation(rec)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap min-h-[36px] flex items-center justify-center active:scale-95"
                      >
                        采纳记账
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Ineligible Recommendations Section: Clear reasons for why not meeting conditions */}
          {ineligibleRecommendations.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-dashed border-slate-200 dark:border-slate-800">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div className="flex items-center gap-2">
                  <div className="px-2 py-0.5 text-2xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 rounded flex items-center gap-1">
                    <AlertCircle className="w-3 h-3" />
                    <span>暂不满足条件 ({ineligibleRecommendations.length})</span>
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                    存在专属优惠但当前未生效的方案
                  </h3>
                </div>
                <span className="text-2xs text-slate-400">
                  明确标注不符合原因 · 满足后可享优惠
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {ineligibleRecommendations.map(rec => {
                  const rule = 'start' in rec.ruleRef ? (rec.ruleRef as any) : null;
                  const isOutOfTime = rec.ineligibleReason?.includes('时段');
                  const isUnderMin = rec.ineligibleReason?.includes('门槛');

                  return (
                    <div
                      key={rec.id}
                      className="bg-white/90 dark:bg-slate-900/90 border border-amber-200/90 dark:border-amber-900/50 rounded-xl p-3.5 sm:p-4 shadow-2xs flex flex-col justify-between space-y-3 relative overflow-hidden"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-2xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                            {rec.bank} · {getChannelLabel(rec.channel)}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className={`px-1.5 py-0.5 text-3xs font-semibold rounded ${getCardTypeBadgeClass(rec.cardType)}`}>
                              {CARD_TYPE_LABELS[rec.cardType]}
                            </span>
                            <span className="text-3xs px-1.5 py-0.5 rounded font-mono font-medium bg-amber-100/60 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
                              当前未生效
                            </span>
                          </div>
                        </div>

                        <h4 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 line-clamp-1">
                          {rec.name}
                        </h4>

                        {/* Explicit Reason Box */}
                        <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-900/40 text-2xs font-medium text-amber-800 dark:text-amber-300 flex items-start gap-1.5 leading-relaxed">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{rec.ineligibleReason || '当前未满足优惠生效条件'}</span>
                        </div>

                        {/* Quick test actions */}
                        {isOutOfTime && rule?.start && rule.start !== '00:00' && (
                          <button
                            type="button"
                            onClick={() => setCustomTime(rule.start)}
                            className="w-full text-2xs py-1 px-2 rounded-md bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-200 transition-colors flex items-center justify-center gap-1 font-medium active:scale-98"
                          >
                            <Clock className="w-3 h-3" />
                            <span>快速切至生效时段 ({rule.start}) 试算</span>
                          </button>
                        )}

                        {isUnderMin && rule?.min && parsedAmount < rule.min && (
                          <button
                            type="button"
                            onClick={() => setAmountInput(String(rule.min))}
                            className="w-full text-2xs py-1 px-2 rounded-md bg-amber-100/70 hover:bg-amber-200 dark:bg-amber-950 dark:hover:bg-amber-900 text-amber-900 dark:text-amber-200 transition-colors flex items-center justify-center gap-1 font-medium active:scale-98"
                          >
                            <Coins className="w-3 h-3" />
                            <span>设为起用门槛 (¥{rule.min}) 试算</span>
                          </button>
                        )}

                        <p className="text-3xs sm:text-2xs text-slate-400 dark:text-slate-500 line-clamp-2">
                          {rec.notes || '符合场景或渠道定向优惠，满足指定条件后享受。'}
                        </p>
                      </div>

                      {/* Footer */}
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <div>
                          <div className="text-3xs text-slate-400">达标后可享</div>
                          <div className="text-xs sm:text-sm font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                            +{formatCurrency(rec.totalEffectiveBenefit)}
                            {rec.instantSavings > 0 && (
                              <span className="text-3xs text-slate-400 ml-1 font-normal">
                                (立减¥{rec.instantSavings})
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleApplyRecommendation(rec)}
                          className="px-2.5 py-1 text-2xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap active:scale-95"
                        >
                          仍要记录
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Record Confirmation Modal */}
      {recordModalData && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                确认采纳并记录优惠使用
              </h3>
              <button
                onClick={() => setRecordModalData(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-semibold p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 text-xs min-w-0">
              <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl space-y-1.5">
                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                  {recordModalData.result.name}
                </div>
                <div className="text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                  <span>{recordModalData.result.bank}</span>
                  <span>·</span>
                  <span className={`px-1.5 py-0.5 text-3xs font-semibold rounded ${getCardTypeBadgeClass(recordModalData.result.cardType)}`}>
                    {CARD_TYPE_LABELS[recordModalData.result.cardType]}
                  </span>
                  <span>·</span>
                  <span>推荐渠道: {getChannelLabel(recordModalData.channel)}</span>
                </div>
              </div>

              {/* Channel Selection synced to rule & chosen activities */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-700 dark:text-slate-300 font-semibold">
                    实际支付渠道 <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-3xs text-indigo-600 dark:text-indigo-400">
                    {modalChannelContext.isRestrictedByActivity
                      ? '已按选定活动限定渠道筛选'
                      : normalizeKey(selectedChannel) === 'any'
                      ? '搜索选了“不限渠道”，请确认实际付款渠道'
                      : '已同步所选支付渠道'}
                  </span>
                </div>
                <select
                  value={recordModalData.channel}
                  onChange={e =>
                    setRecordModalData({
                      ...recordModalData,
                      channel: e.target.value
                    })
                  }
                  className="w-full px-3 py-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  {modalChannelContext.allowedChannels.map(chVal => (
                    <option key={chVal} value={chVal}>
                      {getChannelLabel(chVal)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Optional Associated Milestone Activities */}
              {modalChannelContext.compatibleActivities.length > 0 && (
                <div className="p-2.5 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/50 space-y-1.5">
                  <div className="text-2xs font-semibold text-indigo-900 dark:text-indigo-200">
                    同步计入达标活动（勾选后自动匹配该活动渠道）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {modalChannelContext.compatibleActivities.map(act => {
                      const isChecked = recordModalData.contributedActivities.includes(act.name);
                      return (
                        <button
                          key={act.name}
                          type="button"
                          onClick={() => {
                            const nextContributed = isChecked
                              ? recordModalData.contributedActivities.filter(n => n !== act.name)
                              : [...recordModalData.contributedActivities, act.name];

                            // Recalculate compatible channel immediately
                            let nextAllowed =
                              recordModalData.result.eligibleChannels?.filter(c => c !== 'any') ||
                              PAYMENT_CHANNEL_OPTIONS.map(o => o.value);
                            for (const name of nextContributed) {
                              const found = modalChannelContext.compatibleActivities.find(x => x.name === name);
                              if (found && !found.channels.includes('any')) {
                                nextAllowed = intersectChannelLists(nextAllowed, found.channels);
                              }
                            }
                            nextAllowed = nextAllowed.filter(c => c !== 'any');
                            const nextChannel =
                              nextAllowed.length > 0 && !nextAllowed.includes(recordModalData.channel)
                                ? nextAllowed[0]
                                : recordModalData.channel;

                            setRecordModalData({
                              ...recordModalData,
                              contributedActivities: nextContributed,
                              channel: nextChannel
                            });
                          }}
                          className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors text-left ${
                            isChecked
                              ? 'bg-indigo-600 text-white border-indigo-600 font-semibold'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {isChecked ? '✓ ' : '+ '}
                          {act.name}
                          <span className="opacity-75 ml-1">({act.label})</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                    实付消费金额 (元)
                  </label>
                  <NumericInput
                    min={0}
                    value={recordModalData.actualAmount}
                    onValueChange={val =>
                      setRecordModalData({
                        ...recordModalData,
                        actualAmount: val
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                    实际享受优惠 (元)
                  </label>
                  <NumericInput
                    min={0}
                    value={recordModalData.actualSavings}
                    onValueChange={val =>
                      setRecordModalData({
                        ...recordModalData,
                        actualSavings: val
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  消费时间
                </label>
                <input
                  type="datetime-local"
                  value={recordModalData.when.replace(' ', 'T').slice(0, 16)}
                  onChange={e =>
                    setRecordModalData({
                      ...recordModalData,
                      when: e.target.value.replace('T', ' ')
                    })
                  }
                  className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  备注说明 (可选)
                </label>
                <input
                  type="text"
                  value={recordModalData.note}
                  onChange={e =>
                    setRecordModalData({
                      ...recordModalData,
                      note: e.target.value
                    })
                  }
                  placeholder="如：早高峰地铁出行打卡成功"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setRecordModalData(null)}
                className="px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors min-h-[40px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmRecord}
                className="flex-1 sm:flex-initial px-5 py-2.5 text-xs font-bold text-white bg-slate-900 dark:bg-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 rounded-lg transition-colors min-h-[40px]"
              >
                确认记录
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
