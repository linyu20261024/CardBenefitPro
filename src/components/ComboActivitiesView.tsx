/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { useCardBenefit } from '../context/CardBenefitContext';
import {
  formatCurrency,
  getLocalDateString,
  getMonthEndDateString,
  getNowLocalDateTimeString,
  CARD_TYPE_LABELS,
  inferCardType,
  PAYMENT_CHANNEL_OPTIONS,
  getActivityChannels,
  formatChannelList,
  getChannelLabel
} from '../utils/engine';
import { inferBankName } from '../data/initialData';
import { NumericInput } from './NumericInput';
import { MilestoneActivity, RewardComboActivity, ActivityTier, ComboRule, CardType } from '../types/cardBenefit';
import {
  Sparkles,
  CheckCircle2,
  Gift,
  Coins,
  Layers,
  Flame,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  AlertCircle,
  HelpCircle,
  TrendingUp,
  Tag,
  CreditCard,
  ArrowRight,
  Sliders,
  Search,
  X,
  ChevronDown,
  ChevronUp,
  Award,
  EyeOff
} from 'lucide-react';

export const ComboActivitiesView: React.FC = () => {
  const {
    state,
    addFeedbackRecord,
    deleteFeedbackRecord,
    addActivity,
    updateActivity,
    deleteActivity,
    updateRewardActivity,
    deleteRewardActivity
  } = useCardBenefit();

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [bankFilter, setBankFilter] = useState('all');
  const [activeCategory, setActiveCategory] = useState<'all' | 'milestones' | 'combos' | 'quickpay'>('all');

  // Quick record modal
  const [quickSpendModal, setQuickSpendModal] = useState<{
    targetActivity: string;
    amount: number;
    channel: string;
    allowedChannels: string[];
    isChannelRestricted: boolean;
    bank: string;
    cardType: CardType;
    when: string;
    actualReward: number;
    note: string;
  } | null>(null);

  // Expanded activity spend records
  const [expandedRecords, setExpandedRecords] = useState<Record<string, boolean>>({});

  // Compact vs expanded card mode (defaults to compact on mobile < 768px so multiple activities fit per viewport)
  const [expandAllCards, setExpandAllCards] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  const isCardExpanded = (id: string) =>
    expandedCardIds[id] !== undefined ? expandedCardIds[id] : expandAllCards;

  const toggleCardExpanded = (id: string) => {
    setExpandedCardIds(prev => {
      const current = prev[id] !== undefined ? prev[id] : expandAllCards;
      return { ...prev, [id]: !current };
    });
  };

  // Tier Reward Claiming / Earnings Modal
  const [tierRewardModal, setTierRewardModal] = useState<{
    activity: MilestoneActivity;
    tiers: ActivityTier[];
  } | null>(null);

  // Edit Milestone Activity modal
  const [editingMilestone, setEditingMilestone] = useState<MilestoneActivity | null>(null);

  // Edit Combo Activity modal
  const [editingCombo, setEditingCombo] = useState<RewardComboActivity | null>(null);

  // New activity modal
  const [isNewActivityOpen, setIsNewActivityOpen] = useState(false);
  const [newActivityName, setNewActivityName] = useState('支付宝快捷支付满额达标');
  const [newActivityBank, setNewActivityBank] = useState('支付宝');
  const [newActivityCardType, setNewActivityCardType] = useState<CardType>('any');
  const [newActivityIncludedCardTypes, setNewActivityIncludedCardTypes] = useState<CardType[]>(['credit', 'debit']);
  const [newActivityCategory, setNewActivityCategory] = useState<'quickpay' | 'spend' | 'general'>('quickpay');
  const [newActivityExcludeRecommend, setNewActivityExcludeRecommend] = useState<boolean>(false);
  const [newActivityChannels, setNewActivityChannels] = useState<string[]>(['alipay']);
  const [newActivityStart, setNewActivityStart] = useState(() => `${getLocalDateString().slice(0, 7)}-01`);
  const [newActivityEnd, setNewActivityEnd] = useState(() => getMonthEndDateString(getLocalDateString().slice(0, 7)));
  const [newActivityNotes, setNewActivityNotes] = useState(
    '报名路径：无需报名 / 支付宝App内查看\n排除范围：转账、红包、生活缴费不计入\n领奖方式：达标后立减金自动到账卡包'
  );
  const [newActivityTiers, setNewActivityTiers] = useState<Array<{ target: number; rewardName: string; estimatedReward: number }>>([
    { target: 1000, rewardName: '5元立减金', estimatedReward: 5 },
    { target: 3000, rewardName: '15元红包', estimatedReward: 15 },
    { target: 5000, rewardName: '88元锦鲤抽奖', estimatedReward: 20 }
  ]);

  const toggleChannelSelection = (current: string[], target: string): string[] => {
    if (target === 'any') {
      return ['any'];
    }
    const withoutAny = current.filter(c => c !== 'any');
    const exists = withoutAny.includes(target);
    const next = exists ? withoutAny.filter(c => c !== target) : [...withoutAny, target];
    return next.length > 0 ? next : ['any'];
  };

  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Compute spend directly from activity.currentSpend (avoiding double counting when addFeedbackRecord updates currentSpend)
  const getActivitySpend = (activityName: string): number => {
    const matchedAct = state.activities.find(a => a.name === activityName);
    if (matchedAct && typeof matchedAct.currentSpend === 'number') {
      return matchedAct.currentSpend;
    }
    return state.feedback
      .filter(f => f.contributedActivities && f.contributedActivities.includes(activityName))
      .reduce((sum, f) => sum + (f.amount || 0), 0);
  };

  // Unique banks list
  const availableBanks = useMemo(() => {
    const banks = new Set<string>();
    state.activities.forEach(a => { if (a.bank) banks.add(a.bank); });
    state.rewardActivities.forEach(a => { if (a.bank) banks.add(a.bank); });
    return ['all', ...Array.from(banks)];
  }, [state.activities, state.rewardActivities]);

  // Filtered milestone activities
  const filteredMilestones = useMemo(() => {
    if (activeCategory === 'combos') return [];
    return state.activities.filter(act => {
      if (bankFilter !== 'all' && act.bank !== bankFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = act.name.toLowerCase().includes(q);
        const matchNotes = (act.notes || '').toLowerCase().includes(q);
        const matchBank = (act.bank || '').toLowerCase().includes(q);
        const matchTiers = act.tiers?.some(t =>
          t.rewardName.toLowerCase().includes(q) || String(t.target).includes(q)
        );
        if (!matchName && !matchNotes && !matchBank && !matchTiers) return false;
      }
      if (activeCategory === 'quickpay') {
        const chs = getActivityChannels(act);
        return (
          act.category === 'quickpay' ||
          chs.includes('alipay') ||
          act.name.includes('快捷') ||
          act.name.includes('支付宝')
        );
      }
      return true;
    });
  }, [state.activities, activeCategory, bankFilter, searchQuery]);

  // Filtered combo activities
  const filteredCombos = useMemo(() => {
    if (activeCategory === 'milestones') return [];
    return state.rewardActivities.filter(a => {
      if (bankFilter !== 'all' && a.bank !== bankFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = a.name.toLowerCase().includes(q);
        const matchNotes = (a.notes || '').toLowerCase().includes(q);
        const matchBank = (a.bank || '').toLowerCase().includes(q);
        const matchRules = a.rules?.some(r =>
          r.name.toLowerCase().includes(q) || (r.notes || '').toLowerCase().includes(q)
        );
        if (!matchName && !matchNotes && !matchBank && !matchRules) return false;
      }
      if (activeCategory === 'quickpay') {
        return (
          a.channels?.includes('alipay') || a.name.includes('快捷支付')
        );
      }
      return true;
    });
  }, [state.rewardActivities, activeCategory, bankFilter, searchQuery]);

  const totalActivitiesCount = state.activities.length + state.rewardActivities.length;
  const filteredCount = filteredMilestones.length + filteredCombos.length;

  const allVisibleIds = useMemo(
    () => [...filteredMilestones.map(a => a.id), ...filteredCombos.map(c => c.id)],
    [filteredMilestones, filteredCombos]
  );
  const hasAnyExpanded = allVisibleIds.some(id => isCardExpanded(id));
  const handleToggleExpandAll = () => {
    const next = !hasAnyExpanded;
    setExpandAllCards(next);
    setExpandedCardIds({});
  };

  const handleQuickSpendSubmit = () => {
    if (!quickSpendModal) return;
    const { targetActivity, amount, channel, bank, cardType, when, actualReward, note } = quickSpendModal;

    addFeedbackRecord({
      ruleId: `combo-${Date.now()}`,
      ruleName: `${targetActivity} - 活动消费记录`,
      bank: bank || '合作银行',
      cardType: cardType || 'any',
      scene: 'any',
      platform: channel === 'alipay' ? 'alipay' : channel === 'wechat' ? 'wechat' : 'bank_app',
      channel: channel || 'any',
      amount,
      expected: actualReward || 0,
      actual: actualReward || 0,
      confirmed: true,
      result: 'confirmed',
      when: when ? when.replace('T', ' ') : getNowLocalDateTimeString(),
      note: note.trim() || `记入【${targetActivity}】活动消费进度`,
      contributedActivities: [targetActivity]
    });

    setToastMsg(
      actualReward > 0
        ? `消费 ¥${amount}（实得收益 ¥${actualReward}）已计入【${targetActivity}】！`
        : `消费 ¥${amount} 已记录并计入【${targetActivity}】活动进度！`
    );
    setQuickSpendModal(null);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSaveTierRewards = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tierRewardModal) return;
    updateActivity({
      ...tierRewardModal.activity,
      tiers: tierRewardModal.tiers
    });
    setToastMsg(`已保存【${tierRewardModal.activity.name}】的活动阶梯收益状态！`);
    setTierRewardModal(null);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleCreateActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newActivityName.trim()) return;

    const resolvedBank = newActivityBank.trim() || inferBankName(newActivityName);

    const newAct: MilestoneActivity = {
      id: `act-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: newActivityName.trim(),
      bank: resolvedBank,
      cardType: newActivityCardType,
      includedCardTypes: newActivityIncludedCardTypes.length > 0 ? newActivityIncludedCardTypes : undefined,
      category: newActivityCategory,
      excludeFromRecommend: newActivityExcludeRecommend,
      platform: 'any',
      channel: newActivityChannels.includes('any') || newActivityChannels.length === 0 ? 'any' : newActivityChannels[0],
      channels: newActivityChannels.length > 0 ? newActivityChannels : ['any'],
      scene: 'any',
      start: newActivityStart || getLocalDateString(),
      end: newActivityEnd || getMonthEndDateString(getLocalDateString().slice(0, 7)),
      period: 'month',
      rewardMode: 'cumulative',
      currentSpend: 0,
      notes: newActivityNotes.trim(),
      tiers: newActivityTiers.map((t, idx) => ({
        id: `tier-${Date.now()}-${idx}`,
        target: t.target,
        rewardName: t.rewardName,
        estimatedReward: t.estimatedReward,
        rewardStatus: 'unconfirmed',
        actualReward: 0,
        receivedDate: '',
        rewardType: t.rewardName.includes('抽奖') ? 'lottery' : 'cashback',
        points: 0
      }))
    };

    addActivity(newAct);
    setIsNewActivityOpen(false);
    setToastMsg(`已成功添加活动「${newAct.name}」！`);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSaveMilestoneEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMilestone) return;

    const sanitizedBank = editingMilestone.bank && editingMilestone.bank !== '合作银行'
      ? editingMilestone.bank
      : inferBankName(editingMilestone.name);

    updateActivity({
      ...editingMilestone,
      bank: sanitizedBank
    });

    setToastMsg(`活动「${editingMilestone.name}」规则修改成功！`);
    setEditingMilestone(null);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleSaveComboEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCombo) return;

    const sanitizedBank = editingCombo.bank && editingCombo.bank !== '合作银行'
      ? editingCombo.bank
      : inferBankName(editingCombo.name);

    updateRewardActivity({
      ...editingCombo,
      bank: sanitizedBank
    });

    setToastMsg(`组合连击「${editingCombo.name}」规则修改成功！`);
    setEditingCombo(null);
    setTimeout(() => setToastMsg(null), 3000);
  };

  const handleAddPresetTemplate = (preset: 'debit_quickpay' | 'alipay' | 'bocom' | 'points') => {
    if (preset === 'debit_quickpay') {
      setNewActivityName('储蓄卡快捷支付月度达标');
      setNewActivityBank('中国银行');
      setNewActivityCardType('debit');
      setNewActivityIncludedCardTypes([]);
      setNewActivityCategory('quickpay');
      setNewActivityExcludeRecommend(true);
      setNewActivityChannels(['alipay', 'wechat', 'unionpay', 'douyin', 'jd']);
      setNewActivityNotes(
        '报名路径：银行App活动专区报名参与\n限制条件：单笔满10元计入，不含转账、缴费及零钱通充值\n领奖方式：达标后在活动页手动领取立减金，有效期7天'
      );
      setNewActivityTiers([
        { target: 1000, rewardName: '5元微信立减金', estimatedReward: 5 },
        { target: 5000, rewardName: '15元立减金', estimatedReward: 15 }
      ]);
    } else if (preset === 'alipay') {
      setNewActivityName('支付宝快捷支付11月满额达标狂欢');
      setNewActivityBank('支付宝');
      setNewActivityCardType('any');
      setNewActivityIncludedCardTypes(['credit', 'debit']);
      setNewActivityCategory('quickpay');
      setNewActivityExcludeRecommend(false);
      setNewActivityChannels(['alipay']);
      setNewActivityNotes(
        '报名路径：支付宝搜索“快捷支付有礼”确认名额\n排除范围：余额宝/花呗还款/转账不计入累计\n领奖方式：达标后即时弹窗发放红包或抽奖资格'
      );
      setNewActivityTiers([
        { target: 1000, rewardName: '5元刷卡金', estimatedReward: 5 },
        { target: 3000, rewardName: '15元刷卡金', estimatedReward: 15 },
        { target: 5000, rewardName: '88元锦鲤抽奖', estimatedReward: 25 }
      ]);
    } else if (preset === 'bocom') {
      setNewActivityName('交通银行信用卡累计消费抽奖');
      setNewActivityBank('交通银行');
      setNewActivityCardType('credit');
      setNewActivityIncludedCardTypes([]);
      setNewActivityCategory('spend');
      setNewActivityExcludeRecommend(false);
      setNewActivityChannels(['any']);
      setNewActivityNotes(
        '统计范围：仅限主卡信用卡境内计积分消费（数币/储蓄卡不计入）\n达标门槛：累计满5000元抽1次，满8000元再抽1次'
      );
      setNewActivityTiers([
        { target: 5000, rewardName: '抽奖机会1次', estimatedReward: 15 },
        { target: 8000, rewardName: '二重抽奖机会', estimatedReward: 20 }
      ]);
    } else {
      setNewActivityName('信用卡多倍积分阶梯达标');
      setNewActivityBank('通用/多行');
      setNewActivityCardType('credit');
      setNewActivityIncludedCardTypes([]);
      setNewActivityCategory('spend');
      setNewActivityExcludeRecommend(false);
      setNewActivityChannels(['wechat', 'alipay']);
      setNewActivityNotes(
        '报名路径：需在银行App提前领取或开通多倍积分包\n统计范围：指定快捷支付渠道消费满额赠送额外综合积分'
      );
      setNewActivityTiers([
        { target: 2000, rewardName: '赠2000积分', estimatedReward: 4 },
        { target: 5000, rewardName: '赠6000积分', estimatedReward: 12 },
        { target: 10000, rewardName: '赠15000积分', estimatedReward: 30 }
      ]);
    }
  };

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 flex items-center gap-2 px-4 py-3 bg-emerald-600 text-white text-xs sm:text-sm font-medium rounded-xl shadow-lg animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Header & Controls */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            多重组合与达标活动
          </h1>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            日/周/连续打卡连击、阶梯满额抽奖与返现，支持随时编辑门槛与规则
          </p>
        </div>

        <button
          onClick={() => {
            handleAddPresetTemplate('alipay');
            setIsNewActivityOpen(true);
          }}
          className="px-3 py-2 sm:px-3.5 sm:py-1.5 min-h-[36px] text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs shrink-0 whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>新增活动</span>
        </button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-x-auto scrollbar-none">
        <button
          onClick={() => setActiveCategory('all')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeCategory === 'all'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          全部 ({totalActivitiesCount})
        </button>
        <button
          onClick={() => setActiveCategory('milestones')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeCategory === 'milestones'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          阶梯达标 ({state.activities.length})
        </button>
        <button
          onClick={() => setActiveCategory('combos')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
            activeCategory === 'combos'
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          组合连击 ({state.rewardActivities.length})
        </button>
        <button
          onClick={() => setActiveCategory('quickpay')}
          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
            activeCategory === 'quickpay'
              ? 'bg-sky-500 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          <Flame className="w-3 h-3" />
          <span>快捷支付</span>
        </button>
      </div>

      {/* Search, Bank Filter & Compact/Expand Toggle Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 bg-white dark:bg-slate-900 p-2.5 sm:p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xs">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="搜索活动名、银行、门槛或奖励..."
            className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2">
          <select
            value={bankFilter}
            onChange={e => setBankFilter(e.target.value)}
            className="flex-1 sm:flex-initial px-2.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:outline-hidden"
          >
            <option value="all">全部银行 ({availableBanks.length > 1 ? availableBanks.length - 1 : 0}家)</option>
            {availableBanks.filter(b => b !== 'all').map(b => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>

          {filteredCount > 0 && (
            <button
              type="button"
              onClick={handleToggleExpandAll}
              className="px-2.5 py-2 text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl transition-colors flex items-center gap-1 shrink-0 whitespace-nowrap"
              title={hasAnyExpanded ? '一键收起所有阶梯与规则说明' : '展开查看所有阶梯与规则详情'}
            >
              {hasAnyExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              <span>{hasAnyExpanded ? '收起详情' : '全部展开'}</span>
            </button>
          )}

          {(searchQuery || bankFilter !== 'all') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setBankFilter('all');
              }}
              className="px-2 py-2 text-xs text-indigo-600 dark:text-indigo-400 hover:underline shrink-0 font-medium"
            >
              重置
            </button>
          )}
        </div>
      </div>

      {/* Empty State */}
      {totalActivitiesCount === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 sm:p-12 text-center space-y-4">
          <Layers className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">暂无多重组合或达标活动</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            当前卡包内尚未包含任何达标活动。您可以通过右上角「同步」导入您的 JSON 数据，或直接使用下方模板快速创建：
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button
              onClick={() => {
                handleAddPresetTemplate('debit_quickpay');
                setIsNewActivityOpen(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold bg-cyan-600 hover:bg-cyan-500 text-white rounded-lg transition-colors"
            >
              + 储蓄卡快捷支付达标 (不推荐)
            </button>
            <button
              onClick={() => {
                handleAddPresetTemplate('alipay');
                setIsNewActivityOpen(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-white rounded-lg transition-colors"
            >
              + 支付宝快捷支付满额活动
            </button>
            <button
              onClick={() => {
                handleAddPresetTemplate('bocom');
                setIsNewActivityOpen(true);
              }}
              className="px-3.5 py-1.5 text-xs font-semibold bg-rose-500 hover:bg-rose-400 text-white rounded-lg transition-colors"
            >
              + 满5000/8000抽奖活动
            </button>
          </div>
        </div>
      ) : filteredCount === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-3">
          <Search className="w-8 h-8 text-slate-400 mx-auto" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">未找到匹配的达标活动</h3>
          <p className="text-xs text-slate-400">
            没有符合当前搜索词「{searchQuery}」或所选银行「{bankFilter}」的活动
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setBankFilter('all');
            }}
            className="px-3 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            清除搜索条件
          </button>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-5">
          {/* Section 1: Dynamic Milestone Activities */}
          {filteredMilestones.map(activity => {
            // Precise bank resolution: prioritize real bank name, fallback to inferBankName
            const displayBank =
              activity.bank && activity.bank !== '合作银行' && activity.bank !== '通用'
                ? activity.bank
                : inferBankName(activity.name);

            const actCardType = inferCardType(activity);
            const hasExplicitComboTypes = Boolean(activity.includedCardTypes && activity.includedCardTypes.length > 0);
            const cardScopeLabel = hasExplicitComboTypes
              ? `组合: ${activity.includedCardTypes!.map(t => CARD_TYPE_LABELS[t]).join('+')}`
              : CARD_TYPE_LABELS[actCardType];

            const currentSpend = getActivitySpend(activity.name);
            const highestTier = activity.tiers.reduce((max, t) => (t.target > max ? t.target : max), 1);
            const nextTier = activity.tiers.find(t => t.target > currentSpend);
            const isAlipayQuickpay =
              activity.category === 'quickpay' ||
              activity.channel === 'alipay' ||
              activity.name.includes('快捷') ||
              activity.name.includes('支付宝');

            const activityRecords = state.feedback.filter(
              f => f.contributedActivities && f.contributedActivities.includes(activity.name)
            );
            const tierConfirmedEarnings = activity.tiers
              .filter(t => t.rewardStatus === 'confirmed' || t.rewardStatus === 'claimed')
              .reduce((sum, t) => sum + (t.actualReward || t.estimatedReward || 0), 0);
            const recordInstantEarnings = activityRecords.reduce(
              (sum, f) => sum + (f.actual || 0),
              0
            );
            const totalActivityEarnings = tierConfirmedEarnings + recordInstantEarnings;
            const isDetailExpanded = isCardExpanded(activity.id);
            const isRecordsExpanded = Boolean(expandedRecords[activity.id]);

            const openQuickRecord = () => {
              const actChannels = getActivityChannels(activity);
              const concreteActChannels = actChannels.filter(c => c !== 'any');
              const isRestricted = concreteActChannels.length > 0;
              const allowedList = isRestricted
                ? concreteActChannels
                : actCardType === 'digital_cny'
                ? ['digital_cny']
                : PAYMENT_CHANNEL_OPTIONS.map(o => o.value);
              const defaultCh = allowedList[0] || 'alipay';
              setQuickSpendModal({
                targetActivity: activity.name,
                amount: nextTier ? Math.max(10, nextTier.target - currentSpend) : 100,
                channel: defaultCh,
                allowedChannels: allowedList,
                isChannelRestricted: isRestricted,
                bank: displayBank,
                cardType: actCardType,
                when: getNowLocalDateTimeString(),
                actualReward: 0,
                note: ''
              });
            };

            return (
              <div
                key={activity.id}
                className={`rounded-2xl p-3.5 sm:p-5 border transition-all space-y-2.5 sm:space-y-4 ${
                  isAlipayQuickpay
                    ? 'bg-gradient-to-r from-sky-950 via-slate-900 to-indigo-950 text-white border-sky-500/30 shadow-md'
                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white border-slate-200 dark:border-slate-800 shadow-2xs'
                }`}
              >
                {/* Header row */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div
                      className={`hidden sm:flex w-9 h-9 rounded-xl items-center justify-center shrink-0 mt-0.5 ${
                        isAlipayQuickpay
                          ? 'bg-sky-500/20 text-sky-400 border border-sky-400/30'
                          : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400'
                      }`}
                    >
                      {isAlipayQuickpay ? <Flame className="w-4 h-4" /> : <Gift className="w-4 h-4" />}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 text-3xs sm:text-2xs font-bold rounded ${
                            isAlipayQuickpay
                              ? 'bg-sky-400 text-slate-950'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {displayBank}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 text-3xs sm:text-2xs font-semibold rounded ${
                            hasExplicitComboTypes
                              ? isAlipayQuickpay
                                ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30'
                                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : isAlipayQuickpay
                              ? 'bg-white/10 text-slate-200'
                              : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          }`}
                        >
                          {cardScopeLabel}
                        </span>
                        {isAlipayQuickpay && (
                          <span className="px-1.5 py-0.5 text-3xs font-bold bg-amber-400 text-slate-950 rounded">
                            快捷
                          </span>
                        )}
                        {activity.excludeFromRecommend && (
                          <span
                            className={`px-1.5 py-0.5 text-3xs font-semibold rounded flex items-center gap-0.5 ${
                              isAlipayQuickpay
                                ? 'bg-slate-700/80 text-slate-200'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            <EyeOff className="w-2.5 h-2.5" />
                            <span>仅记录</span>
                          </span>
                        )}
                      </div>

                      <h2
                        onClick={() => toggleCardExpanded(activity.id)}
                        className="text-sm sm:text-base font-bold leading-snug mt-1 cursor-pointer"
                      >
                        {activity.name}
                      </h2>

                      <div
                        className={`text-3xs sm:text-xs mt-0.5 truncate ${
                          isAlipayQuickpay ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {activity.start.slice(5)}~{activity.end.slice(5)} · {formatChannelList(activity)}
                      </div>
                    </div>
                  </div>

                  {/* Compact Expand Toggle */}
                  <button
                    type="button"
                    onClick={() => toggleCardExpanded(activity.id)}
                    className={`px-2 py-1 text-3xs sm:text-2xs font-semibold rounded-lg flex items-center gap-1 shrink-0 transition-colors ${
                      isAlipayQuickpay
                        ? 'bg-white/10 hover:bg-white/20 text-slate-200'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span>{isDetailExpanded ? '收起' : `${activity.tiers.length}档详情`}</span>
                    {isDetailExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {/* Progress bar & Numbers (Always visible, single compact strip) */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <div className="flex items-baseline gap-2.5">
                      <div>
                        <span className={`text-2xs ${isAlipayQuickpay ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
                          已消费{' '}
                        </span>
                        <span className="text-base sm:text-lg font-extrabold font-mono tabular-nums">
                          {formatCurrency(currentSpend)}
                        </span>
                      </div>
                      {totalActivityEarnings > 0 && (
                        <span className="text-xs font-bold font-mono tabular-nums text-emerald-500 dark:text-emerald-400">
                          已得 +{formatCurrency(totalActivityEarnings)}
                        </span>
                      )}
                    </div>

                    <div className="text-right text-2xs shrink-0">
                      {nextTier ? (
                        <span>
                          满¥{nextTier.target} 差{' '}
                          <span className="font-bold text-amber-500 font-mono">
                            {formatCurrency(Math.max(0, nextTier.target - currentSpend))}
                          </span>
                        </span>
                      ) : (
                        <span className="text-emerald-500 font-semibold flex items-center gap-0.5">
                          <CheckCircle2 className="w-3.5 h-3.5 inline" /> 已全达标
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Thin Progress Bar */}
                  <div
                    className={`w-full rounded-full h-1.5 sm:h-2 overflow-hidden ${
                      isAlipayQuickpay ? 'bg-white/10' : 'bg-slate-100 dark:bg-slate-800'
                    }`}
                  >
                    <div
                      className={`h-full rounded-full transition-all ${
                        isAlipayQuickpay ? 'bg-sky-400' : 'bg-indigo-600 dark:bg-indigo-400'
                      }`}
                      style={{
                        width: `${Math.min(100, (currentSpend / highestTier) * 100)}%`
                      }}
                    />
                  </div>
                </div>

                {/* COMPACT MODE: Horizontal Swipeable Tier Pills */}
                {!isDetailExpanded && (
                  <div className="flex overflow-x-auto scrollbar-none items-center gap-1.5 pb-0.5">
                    {activity.tiers.map((tier, idx) => {
                      const isAchieved = currentSpend >= tier.target;
                      const isClaimedOrConfirmed = tier.rewardStatus === 'confirmed' || tier.rewardStatus === 'claimed';

                      return (
                        <button
                          key={tier.id || idx}
                          type="button"
                          onClick={() =>
                            setTierRewardModal({
                              activity,
                              tiers: activity.tiers.map(t => ({ ...t }))
                            })
                          }
                          className={`px-2.5 py-1.5 rounded-lg border text-left transition-colors shrink-0 flex items-center gap-1.5 text-2xs ${
                            isAchieved
                              ? isAlipayQuickpay
                                ? 'bg-sky-500/20 border-sky-400/40 text-white'
                                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-slate-900 dark:text-white'
                              : isAlipayQuickpay
                              ? 'bg-white/5 border-white/10 text-slate-300'
                              : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {isAchieved && <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />}
                          <span className="font-mono font-bold">¥{tier.target}</span>
                          <span className="opacity-60">·</span>
                          <span className="font-medium truncate max-w-[96px]">{tier.rewardName}</span>
                          {isClaimedOrConfirmed && (
                            <span className="text-3xs font-mono font-bold text-emerald-500 dark:text-emerald-400">
                              +¥{tier.actualReward || tier.estimatedReward || 0}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* EXPANDED MODE: Full Notes + Compact 2-Column Tier Grid */}
                {isDetailExpanded && (
                  <div className="space-y-3 pt-1">
                    {activity.notes && (
                      <div
                        className={`px-3 py-2 rounded-lg text-2xs leading-relaxed whitespace-pre-line border ${
                          isAlipayQuickpay
                            ? 'bg-white/5 border-white/10 text-slate-200'
                            : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {activity.notes}
                      </div>
                    )}

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                      {activity.tiers.map((tier, idx) => {
                        const isAchieved = currentSpend >= tier.target;
                        const isClaimedOrConfirmed = tier.rewardStatus === 'confirmed' || tier.rewardStatus === 'claimed';
                        const diff = tier.target - currentSpend;

                        return (
                          <div
                            key={tier.id || idx}
                            onClick={() =>
                              setTierRewardModal({
                                activity,
                                tiers: activity.tiers.map(t => ({ ...t }))
                              })
                            }
                            className={`p-2.5 sm:p-3.5 rounded-xl border transition-all space-y-1 cursor-pointer hover:ring-1 hover:ring-indigo-400/50 ${
                              isAchieved
                                ? isAlipayQuickpay
                                  ? 'bg-sky-500/20 border-sky-400/40 text-white'
                                  : 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800 text-slate-900 dark:text-white'
                                : isAlipayQuickpay
                                ? 'bg-white/5 border-white/10 text-slate-300'
                                : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                            title="点击登记或修改此阶梯收益状态"
                          >
                            <div className="flex items-center justify-between text-2xs sm:text-xs">
                              <span className="font-bold font-mono">满 ¥{tier.target}</span>
                              {isAchieved ? (
                                <span className="flex items-center gap-0.5 text-3xs sm:text-2xs font-bold text-emerald-500 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3 h-3" /> 已达
                                </span>
                              ) : (
                                <span className="text-3xs sm:text-2xs text-slate-400 font-mono">差¥{diff}</span>
                              )}
                            </div>

                            <div className="text-2xs sm:text-xs font-bold text-indigo-600 dark:text-indigo-400 line-clamp-1">
                              {tier.rewardName}
                            </div>

                            <div className="text-3xs text-slate-500 dark:text-slate-400 flex items-center justify-between pt-1 border-t border-slate-200/40 dark:border-slate-700/40">
                              <span>
                                {isClaimedOrConfirmed
                                  ? `实得¥${tier.actualReward || tier.estimatedReward || 0}`
                                  : `估¥${tier.estimatedReward || 0}`}
                              </span>
                              <span
                                className={`font-semibold ${
                                  tier.rewardStatus === 'claimed'
                                    ? 'text-emerald-500 dark:text-emerald-400'
                                    : tier.rewardStatus === 'confirmed'
                                    ? 'text-sky-500 dark:text-sky-400'
                                    : ''
                                }`}
                              >
                                {tier.rewardStatus === 'claimed'
                                  ? '已到账 ✓'
                                  : tier.rewardStatus === 'confirmed'
                                  ? '已确认'
                                  : '登记'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Compact Bottom Action Bar & Inline Records Toggle */}
                <div
                  className={`pt-2 border-t flex items-center justify-between gap-2 flex-wrap ${
                    isAlipayQuickpay ? 'border-white/10' : 'border-slate-100 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedRecords(prev => ({
                          ...prev,
                          [activity.id]: !prev[activity.id]
                        }))
                      }
                      className={`px-2 py-1 text-2xs font-medium rounded-lg flex items-center gap-1 ${
                        isAlipayQuickpay
                          ? 'text-slate-300 hover:bg-white/10'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span>流水({activityRecords.length})</span>
                      {isRecordsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingMilestone({
                          ...activity,
                          bank: displayBank,
                          cardType: actCardType,
                          channels: getActivityChannels(activity),
                          includedCardTypes: activity.includedCardTypes || []
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-indigo-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="修改活动规则与阶梯"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`确认删除活动「${activity.name}」吗？`)) {
                          deleteActivity(activity.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="删除活动"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setTierRewardModal({
                          activity,
                          tiers: activity.tiers.map(t => ({ ...t }))
                        })
                      }
                      className={`px-2.5 py-1.5 text-2xs font-bold rounded-lg transition-colors flex items-center gap-1 border ${
                        isAlipayQuickpay
                          ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-400/30'
                          : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-300 dark:border-emerald-800'
                      }`}
                    >
                      <Award className="w-3 h-3" />
                      <span>登记收益</span>
                    </button>
                    <button
                      type="button"
                      onClick={openQuickRecord}
                      className={`px-2.5 py-1.5 text-2xs font-bold rounded-lg transition-colors flex items-center gap-1 shadow-xs ${
                        isAlipayQuickpay
                          ? 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                          : 'bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>记录消费</span>
                    </button>
                  </div>
                </div>

                {/* Expandable Records List */}
                {isRecordsExpanded && (
                  <div className="space-y-1.5 pt-1">
                    {activityRecords.length === 0 ? (
                      <div className={`text-2xs py-2.5 text-center rounded-lg ${isAlipayQuickpay ? 'bg-white/5 text-slate-400' : 'bg-slate-50 dark:bg-slate-800/50 text-slate-400'}`}>
                        暂无关联记录，点击「+ 记录消费」即可计入进度
                      </div>
                    ) : (
                      activityRecords.map(rec => (
                        <div
                          key={rec.id}
                          className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-2xs ${
                            isAlipayQuickpay
                              ? 'bg-white/5 text-slate-200 border border-white/10'
                              : 'bg-slate-50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 border border-slate-100 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
                            <span className="font-mono opacity-75">{rec.when?.replace('T', ' ') || rec.feedbackAt?.slice(0, 10)}</span>
                            <span className="font-bold font-mono">{formatCurrency(rec.amount)}</span>
                            <span className="opacity-75">{getChannelLabel(rec.channel)}</span>
                            {rec.actual > 0 && (
                              <span className="text-emerald-400 font-semibold font-mono">
                                +{formatCurrency(rec.actual)}
                              </span>
                            )}
                            {rec.note && <span className="opacity-75 truncate">({rec.note})</span>}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`确定删除该笔 ¥${rec.amount} 的活动记录吗？（将同步扣减本活动累计消费）`)) {
                                deleteFeedbackRecord(rec.id);
                                setToastMsg(`已删除活动记录并同步更新进度`);
                                setTimeout(() => setToastMsg(null), 3000);
                              }
                            }}
                            className="text-slate-400 hover:text-rose-400 p-1 shrink-0"
                            title="删除此记录"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Section 2: Dynamic Reward Combo Activities */}
          {filteredCombos.map(combo => {
            const displayBank =
              combo.bank && combo.bank !== '合作银行' && combo.bank !== '通用'
                ? combo.bank
                : inferBankName(combo.name);

            const comboCardType = inferCardType(combo);
            const hasComboIncluded = Boolean(combo.includedCardTypes && combo.includedCardTypes.length > 0);
            const comboScopeLabel = hasComboIncluded
              ? `组合: ${combo.includedCardTypes!.map(t => CARD_TYPE_LABELS[t]).join('+')}`
              : CARD_TYPE_LABELS[comboCardType];
            const isDetailExpanded = isCardExpanded(combo.id);

            const getRuleTypeLabel = (t: ComboRule['type']) =>
              t === 'daily'
                ? '日达标'
                : t === 'weekly'
                ? '周达标'
                : t === 'streak'
                ? '连击'
                : t === 'ranking'
                ? '排名'
                : '特定日';

            return (
              <div
                key={combo.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-2xs space-y-2.5 sm:space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <div className="hidden sm:flex w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-400 items-center justify-center shrink-0 mt-0.5">
                      <Coins className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1.5 py-0.5 text-3xs sm:text-2xs font-bold bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 rounded">
                          {displayBank}
                        </span>
                        <span className="px-1.5 py-0.5 text-3xs sm:text-2xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 rounded">
                          {comboScopeLabel}
                        </span>
                        <span className="px-1.5 py-0.5 text-3xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded">
                          打卡连击
                        </span>
                      </div>
                      <h2
                        onClick={() => toggleCardExpanded(combo.id)}
                        className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug mt-1 cursor-pointer"
                      >
                        {combo.name}
                      </h2>
                      <div className="text-3xs sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {combo.start.slice(5)}~{combo.end.slice(5)} · 共 {combo.rules.length} 项连击条件
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCardExpanded(combo.id)}
                    className="px-2 py-1 text-3xs sm:text-2xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <span>{isDetailExpanded ? '收起' : `${combo.rules.length}项规则`}</span>
                    {isDetailExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                </div>

                {/* COMPACT MODE: Horizontal Swipeable Rule Pills */}
                {!isDetailExpanded && (
                  <div className="flex overflow-x-auto scrollbar-none items-center gap-1.5 pb-0.5">
                    {combo.rules.map((rule, idx) => (
                      <div
                        key={rule.id || idx}
                        onClick={() => toggleCardExpanded(combo.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 shrink-0 flex items-center gap-1.5 text-2xs cursor-pointer"
                      >
                        <span className="text-3xs font-semibold px-1 py-0.5 rounded bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300">
                          {getRuleTypeLabel(rule.type)}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {rule.amount > 0 ? `满¥${rule.amount}` : rule.name}
                        </span>
                        <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          +{rule.reward}{rule.rewardType === 'points' ? '分' : '元'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* EXPANDED MODE: Notes + 2-Column Compact Combo Rules Grid */}
                {isDetailExpanded && (
                  <div className="space-y-3 pt-1">
                    {combo.notes && (
                      <div className="px-3 py-2 rounded-lg text-2xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 whitespace-pre-line">
                        {combo.notes}
                      </div>
                    )}

                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
                      {combo.rules.map((rule, idx) => (
                        <div
                          key={rule.id || idx}
                          className="p-2.5 sm:p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1 sm:space-y-1.5 flex flex-col justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-2xs sm:text-xs font-bold text-indigo-700 dark:text-indigo-300 truncate">
                                {rule.name || `规则 0${idx + 1}`}
                              </span>
                              <span className="text-3xs font-semibold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                                {getRuleTypeLabel(rule.type)}
                              </span>
                            </div>

                            <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                              {rule.amount > 0 ? `满 ¥${rule.amount}` : '按排位奖励'}
                            </div>

                            <p className="text-3xs sm:text-2xs text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                              {rule.notes ||
                                (rule.dateSpec
                                  ? `指定日期: ${rule.dateSpec}`
                                  : rule.streak
                                  ? `需连续 ${rule.streak} 个周期达标`
                                  : '按交易频次与金额达标发放')}
                            </p>
                          </div>

                          <div className="pt-1 text-2xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                            +{rule.reward}{rule.rewardType === 'points' ? '积分' : '元'}
                            {rule.cap > 0 && ` (上限${rule.cap})`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Compact Bottom Action Bar */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCombo({
                          ...combo,
                          bank: displayBank,
                          cardType: comboCardType,
                          includedCardTypes: combo.includedCardTypes || []
                        })
                      }
                      className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="修改组合连击规则"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`确认删除组合活动「${combo.name}」吗？`)) {
                          deleteRewardActivity(combo.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      title="删除组合活动"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const comboChannels = (combo.channels || []).filter(c => c && c !== 'any');
                      const isRestricted = comboChannels.length > 0;
                      const allowedList = isRestricted
                        ? comboChannels
                        : comboCardType === 'digital_cny'
                        ? ['digital_cny']
                        : PAYMENT_CHANNEL_OPTIONS.map(o => o.value);
                      setQuickSpendModal({
                        targetActivity: combo.name,
                        amount: 16,
                        channel: allowedList[0] || 'alipay',
                        allowedChannels: allowedList,
                        isChannelRestricted: isRestricted,
                        bank: displayBank,
                        cardType: comboCardType,
                        when: getNowLocalDateTimeString(),
                        actualReward: 0,
                        note: ''
                      });
                    }}
                    className="px-3 py-1.5 text-2xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg transition-colors flex items-center gap-1 shadow-xs"
                  >
                    <Coins className="w-3 h-3" />
                    <span>打卡记账</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Spend Modal */}
      {quickSpendModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-md w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">增加活动消费记录</h3>
              <button
                onClick={() => setQuickSpendModal(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 text-xs min-w-0">
              <div className="text-slate-500 dark:text-slate-400">
                活动项目：<span className="font-semibold text-slate-900 dark:text-white">{quickSpendModal.targetActivity}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">本次消费金额 (元)</label>
                  <NumericInput
                    min={0}
                    value={quickSpendModal.amount}
                    onValueChange={val =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        amount: val
                      })
                    }
                    className="w-full px-3 py-2 text-base font-bold font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">本笔即时实得收益 (元/可选)</label>
                  <NumericInput
                    min={0}
                    value={quickSpendModal.actualReward}
                    onValueChange={val =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        actualReward: val
                      })
                    }
                    placeholder="0 表示仅累计达标额"
                    className="w-full px-3 py-2 text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">消费卡种</label>
                  <select
                    value={quickSpendModal.cardType}
                    onChange={e =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        cardType: e.target.value as CardType
                      })
                    }
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="credit">信用卡</option>
                    <option value="debit">储蓄卡/借记卡</option>
                    <option value="digital_cny">数字人民币</option>
                    <option value="any">通用/其他</option>
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-slate-700 dark:text-slate-300 font-medium">支付渠道</label>
                    {quickSpendModal.isChannelRestricted && (
                      <span className="text-3xs text-indigo-600 dark:text-indigo-400 font-medium">已匹配活动渠道</span>
                    )}
                  </div>
                  <select
                    value={quickSpendModal.channel}
                    onChange={e =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        channel: e.target.value
                      })
                    }
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    {quickSpendModal.allowedChannels.map(chVal => (
                      <option key={chVal} value={chVal}>{getChannelLabel(chVal)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">消费时间</label>
                  <input
                    type="datetime-local"
                    value={quickSpendModal.when.replace(' ', 'T').slice(0, 16)}
                    onChange={e =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        when: e.target.value.replace('T', ' ')
                      })
                    }
                    className="w-full px-3 py-2 font-mono bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">备注说明 (可选)</label>
                  <input
                    type="text"
                    value={quickSpendModal.note}
                    onChange={e =>
                      setQuickSpendModal({
                        ...quickSpendModal,
                        note: e.target.value
                      })
                    }
                    placeholder="如：支付宝充值/网购"
                    className="w-full px-3 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setQuickSpendModal(null)}
                className="px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg min-h-[40px]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleQuickSpendSubmit}
                className="flex-1 sm:flex-initial px-5 py-2.5 text-xs font-bold text-white bg-slate-900 dark:bg-white dark:text-slate-900 rounded-lg hover:bg-slate-800 min-h-[40px]"
              >
                确认记录
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tier Reward Claiming Modal */}
      {tierRewardModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveTierRewards}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">登记活动阶梯收益</h3>
                  <p className="text-2xs text-slate-400 truncate">{tierRewardModal.activity.name}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTierRewardModal(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1.5 shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 text-xs min-w-0">
              {tierRewardModal.tiers.map((tier, idx) => (
                <div
                  key={tier.id || idx}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white font-mono">
                      满 ¥{tier.target} · {tier.rewardName}
                    </span>
                    <span className="text-2xs text-slate-400">预估 ¥{tier.estimatedReward || 0}</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block text-3xs text-slate-500 mb-1">领取状态</label>
                      <select
                        value={tier.rewardStatus}
                        onChange={e => {
                          const nextStatus = e.target.value as ActivityTier['rewardStatus'];
                          const updated = [...tierRewardModal.tiers];
                          const nextActual =
                            nextStatus !== 'unconfirmed' && !updated[idx].actualReward
                              ? updated[idx].estimatedReward || 0
                              : updated[idx].actualReward;
                          const nextType =
                            nextStatus !== 'unconfirmed' &&
                            (updated[idx].rewardType === 'other' ||
                              (updated[idx].rewardType === 'lottery' && nextActual > 0))
                              ? 'cashback'
                              : updated[idx].rewardType;
                          updated[idx] = {
                            ...updated[idx],
                            rewardStatus: nextStatus,
                            rewardType: nextType,
                            actualReward: nextActual,
                            receivedDate:
                              nextStatus !== 'unconfirmed' && !updated[idx].receivedDate
                                ? getLocalDateString()
                                : updated[idx].receivedDate
                          };
                          setTierRewardModal({ ...tierRewardModal, tiers: updated });
                        }}
                        className="w-full px-2 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      >
                        <option value="unconfirmed">待达成/未领取</option>
                        <option value="confirmed">已达成待入账</option>
                        <option value="claimed">已到账领取</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-3xs text-slate-500 mb-1">奖励类型 (拾零同步)</label>
                      <select
                        value={tier.rewardType || 'cashback'}
                        onChange={e => {
                          const updated = [...tierRewardModal.tiers];
                          updated[idx] = {
                            ...updated[idx],
                            rewardType: e.target.value as ActivityTier['rewardType']
                          };
                          setTierRewardModal({ ...tierRewardModal, tiers: updated });
                        }}
                        className="w-full px-2 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      >
                        <option value="cashback">现金/刷卡金</option>
                        <option value="voucher">立减金/红包</option>
                        <option value="points">积分奖励</option>
                        <option value="lottery">仅抽奖资格</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-3xs text-slate-500 mb-1">实际收益金额 (元)</label>
                      <NumericInput
                        min={0}
                        value={tier.actualReward || 0}
                        onValueChange={val => {
                          const updated = [...tierRewardModal.tiers];
                          updated[idx] = {
                            ...updated[idx],
                            actualReward: val,
                            rewardType:
                              val > 0 && updated[idx].rewardType === 'other'
                                ? 'cashback'
                                : updated[idx].rewardType
                          };
                          setTierRewardModal({ ...tierRewardModal, tiers: updated });
                        }}
                        className="w-full px-2 py-2 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="block text-3xs text-slate-500 mb-1">到账/确认日期</label>
                      <input
                        type="date"
                        value={tier.receivedDate || ''}
                        onChange={e => {
                          const updated = [...tierRewardModal.tiers];
                          updated[idx] = {
                            ...updated[idx],
                            receivedDate: e.target.value
                          };
                          setTierRewardModal({ ...tierRewardModal, tiers: updated });
                        }}
                        className="w-full px-2 py-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setTierRewardModal(null)}
                className="px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg min-h-[40px]"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-initial px-5 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg min-h-[40px]"
              >
                保存收益状态
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Milestone Activity Modal */}
      {editingMilestone && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveMilestoneEdit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">修改阶梯达标活动规则</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingMilestone(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 text-xs min-w-0">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">活动名称</label>
                <input
                  type="text"
                  required
                  value={editingMilestone.name}
                  onChange={e => setEditingMilestone({ ...editingMilestone, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">发卡银行</label>
                  <input
                    type="text"
                    value={editingMilestone.bank || ''}
                    onChange={e => setEditingMilestone({ ...editingMilestone, bank: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">主卡种体系</label>
                  <select
                    value={editingMilestone.cardType || 'credit'}
                    onChange={e => setEditingMilestone({ ...editingMilestone, cardType: e.target.value as CardType })}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="credit">信用卡 (独立统计)</option>
                    <option value="debit">储蓄卡/借记卡 (独立统计)</option>
                    <option value="digital_cny">数字人民币 (独立统计)</option>
                    <option value="any">通用/跨卡种</option>
                  </select>
                </div>
              </div>

              {/* Multi-select Payment Channels */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                    指定支付渠道 <span className="font-normal text-slate-400">(支持多选，不限则选“不限渠道”)</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(() => {
                    const currentChs = getActivityChannels(editingMilestone);
                    const isAny = currentChs.includes('any');
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setEditingMilestone({
                              ...editingMilestone,
                              channel: 'any',
                              channels: ['any']
                            })
                          }
                          className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                            isAny
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          不限渠道
                        </button>
                        {PAYMENT_CHANNEL_OPTIONS.map(opt => {
                          const selected = !isAny && currentChs.includes(opt.value);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                const next = toggleChannelSelection(currentChs, opt.value);
                                setEditingMilestone({
                                  ...editingMilestone,
                                  channels: next,
                                  channel: next.includes('any') ? 'any' : next[0]
                                });
                              }}
                              className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                                selected
                                  ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {selected ? `✓ ${opt.label}` : opt.label}
                            </button>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Explicit Combo Cross-Card Allowance */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                  组合活动特别说明：允许同时计入以下卡种消费
                  <span className="font-normal text-slate-400 ml-1">(不勾选则严格按主卡种独立统计)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {(['credit', 'debit', 'digital_cny'] as CardType[]).map(ct => {
                    const checked = editingMilestone.includedCardTypes?.includes(ct) || false;
                    return (
                      <label key={ct} className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const cur = editingMilestone.includedCardTypes || [];
                            const next = e.target.checked
                              ? Array.from(new Set([...cur, ct]))
                              : cur.filter(x => x !== ct);
                            setEditingMilestone({ ...editingMilestone, includedCardTypes: next });
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{CARD_TYPE_LABELS[ct]}</span>
                      </label>
                    );
                  })}
                </div>
                <label className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(editingMilestone.excludeFromRecommend)}
                    onChange={e =>
                      setEditingMilestone({ ...editingMilestone, excludeFromRecommend: e.target.checked })
                    }
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>不参与「用卡推荐」（仅记录活动进度与收益，适用于储蓄卡快捷达标等专项追踪）</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">开始日期</label>
                  <input
                    type="date"
                    value={editingMilestone.start}
                    onChange={e => setEditingMilestone({ ...editingMilestone, start: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">结束日期</label>
                  <input
                    type="date"
                    value={editingMilestone.end}
                    onChange={e => setEditingMilestone({ ...editingMilestone, end: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">当前累计已消费 (元)</label>
                  <NumericInput
                    min={0}
                    value={editingMilestone.currentSpend ?? 0}
                    onValueChange={val =>
                      setEditingMilestone({ ...editingMilestone, currentSpend: val })
                    }
                    className="w-full px-3 py-2 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-medium">
                    活动规则说明与注意事项 <span className="text-2xs font-normal text-slate-400">(支持回车换行，展示于活动卡面备忘)</span>
                  </label>
                </div>
                <p className="text-3xs text-slate-500 dark:text-slate-400 mb-1.5 leading-relaxed">
                  用途：仅用于备忘官方规则防踩坑（不直接参与数值计算）。建议分条填写：① 报名/领券路径；② 单笔最低金额及排除项（如转账/红包/缴费）；③ 名额限制与达标后领奖途径/有效期。
                </p>
                <textarea
                  rows={4}
                  value={editingMilestone.notes || ''}
                  onChange={e => setEditingMilestone({ ...editingMilestone, notes: e.target.value })}
                  placeholder={'示例：\n报名路径：银行App搜索“快捷支付”报名\n限制条件：单笔满10元计入，不含转账、缴费与零钱通充值\n领奖方式：达标次日10点起活动页领立减金，7天有效'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white leading-relaxed resize-y"
                />
              </div>

              {/* Tiers list editor */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-medium">阶梯档位设置</label>
                  <button
                    type="button"
                    onClick={() => {
                      const currentTiers = editingMilestone.tiers || [];
                      const lastTarget = currentTiers.length > 0 ? currentTiers[currentTiers.length - 1].target + 3000 : 5000;
                      setEditingMilestone({
                        ...editingMilestone,
                        tiers: [
                          ...currentTiers,
                          {
                            id: `tier-${Date.now()}`,
                            target: lastTarget,
                            rewardName: '新档位奖励',
                            estimatedReward: 15,
                            rewardStatus: 'unconfirmed',
                            actualReward: 0,
                            receivedDate: '',
                            rewardType: 'cashback',
                            points: 0
                          }
                        ]
                      });
                    }}
                    className="text-2xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    + 增加阶梯档位
                  </button>
                </div>

                <div className="space-y-2">
                  {editingMilestone.tiers.map((tier, idx) => (
                    <div key={tier.id || idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                      <span className="text-2xs font-mono text-slate-400 w-6 shrink-0">#{idx + 1}</span>
                      <div className="w-24 shrink-0">
                        <NumericInput
                          min={0}
                          value={tier.target}
                          onValueChange={val => {
                            const updated = [...editingMilestone.tiers];
                            updated[idx] = { ...updated[idx], target: val };
                            setEditingMilestone({ ...editingMilestone, tiers: updated });
                          }}
                          placeholder="满额(元)"
                          className="w-full px-2 py-1 font-mono text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </div>
                      <div className="w-20 shrink-0 sm:order-4">
                        <NumericInput
                          min={0}
                          value={tier.estimatedReward}
                          onValueChange={val => {
                            const updated = [...editingMilestone.tiers];
                            updated[idx] = { ...updated[idx], estimatedReward: val };
                            setEditingMilestone({ ...editingMilestone, tiers: updated });
                          }}
                          placeholder="价值(元)"
                          className="w-full px-2 py-1 font-mono text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </div>
                      {editingMilestone.tiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const updated = editingMilestone.tiers.filter((_, i) => i !== idx);
                            setEditingMilestone({ ...editingMilestone, tiers: updated });
                          }}
                          className="text-slate-400 hover:text-rose-500 p-1 ml-auto sm:ml-0 shrink-0 sm:order-5"
                        >
                          ✕
                        </button>
                      )}
                      <div className="w-full sm:w-auto sm:flex-1 min-w-0 sm:order-3">
                        <input
                          type="text"
                          value={tier.rewardName}
                          onChange={e => {
                            const updated = [...editingMilestone.tiers];
                            updated[idx] = { ...updated[idx], rewardName: e.target.value };
                            setEditingMilestone({ ...editingMilestone, tiers: updated });
                          }}
                          placeholder="奖励名称 (如 15元 / 抽奖1次)"
                          className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setEditingMilestone(null)}
                className="px-4 py-2.5 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-initial px-4 py-2.5 min-h-[40px] text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg"
              >
                保存规则修改
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Combo Activity Modal */}
      {editingCombo && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <form
            onSubmit={handleSaveComboEdit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">修改组合连击活动规则</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCombo(null)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-3 text-xs min-w-0">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">活动名称</label>
                <input
                  type="text"
                  required
                  value={editingCombo.name}
                  onChange={e => setEditingCombo({ ...editingCombo, name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">发卡银行</label>
                  <input
                    type="text"
                    value={editingCombo.bank || ''}
                    onChange={e => setEditingCombo({ ...editingCombo, bank: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">主卡种体系</label>
                  <select
                    value={editingCombo.cardType || 'credit'}
                    onChange={e => setEditingCombo({ ...editingCombo, cardType: e.target.value as CardType })}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="credit">信用卡 (独立统计)</option>
                    <option value="debit">储蓄卡/借记卡 (独立统计)</option>
                    <option value="digital_cny">数字人民币 (独立统计)</option>
                    <option value="any">通用/跨卡种</option>
                  </select>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                  组合活动特别说明：允许同时计入以下卡种
                  <span className="font-normal text-slate-400 ml-1">(不勾选则严格按主卡种独立统计)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {(['credit', 'debit', 'digital_cny'] as CardType[]).map(ct => {
                    const checked = editingCombo.includedCardTypes?.includes(ct) || false;
                    return (
                      <label key={ct} className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const cur = editingCombo.includedCardTypes || [];
                            const next = e.target.checked
                              ? Array.from(new Set([...cur, ct]))
                              : cur.filter(x => x !== ct);
                            setEditingCombo({ ...editingCombo, includedCardTypes: next });
                          }}
                          className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                        />
                        <span>{CARD_TYPE_LABELS[ct]}</span>
                      </label>
                    );
                  })}
                </div>
                <label className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={Boolean(editingCombo.excludeFromRecommend)}
                    onChange={e =>
                      setEditingCombo({ ...editingCombo, excludeFromRecommend: e.target.checked })
                    }
                    className="rounded border-slate-300 text-purple-600 focus:ring-purple-500"
                  />
                  <span>不参与「用卡推荐」（仅记录活动进度与收益）</span>
                </label>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                  指定支付渠道 <span className="font-normal text-slate-400">(支持多选)</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(() => {
                    const currentChs = editingCombo.channels && editingCombo.channels.length > 0 ? editingCombo.channels : ['any'];
                    const isAny = currentChs.includes('any');
                    return (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditingCombo({ ...editingCombo, channels: ['any'] })}
                          className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                            isAny
                              ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          不限渠道
                        </button>
                        {PAYMENT_CHANNEL_OPTIONS.map(opt => {
                          const selected = !isAny && currentChs.includes(opt.value);
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setEditingCombo({
                                  ...editingCombo,
                                  channels: toggleChannelSelection(currentChs, opt.value)
                                })
                              }
                              className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                                selected
                                  ? 'bg-purple-600 text-white border-purple-600 font-bold'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {selected ? `✓ ${opt.label}` : opt.label}
                            </button>
                          );
                        })}
                      </>
                    );
                  })()}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">
                  活动总说明与注意事项 <span className="text-2xs font-normal text-slate-400">(支持回车换行，备忘报名/排除项)</span>
                </label>
                <textarea
                  rows={3}
                  value={editingCombo.notes || ''}
                  onChange={e => setEditingCombo({ ...editingCombo, notes: e.target.value })}
                  placeholder="可分行填写报名入口、排除商户及达标领奖方式..."
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white leading-relaxed resize-y"
                />
              </div>

              {/* Combo rules editor */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">各阶段打卡规则明细</label>
                <div className="space-y-3">
                  {editingCombo.rules.map((rule, idx) => (
                    <div key={rule.id || idx} className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">阶段 {idx + 1}: {rule.name}</span>
                        <span className="text-2xs text-slate-400 font-mono">{rule.type}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-3xs text-slate-400">门槛金额 (元)</label>
                          <NumericInput
                            min={0}
                            value={rule.amount}
                            onValueChange={val => {
                              const updated = [...editingCombo.rules];
                              updated[idx] = { ...updated[idx], amount: val };
                              setEditingCombo({ ...editingCombo, rules: updated });
                            }}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-3xs text-slate-400">奖励数值 (积分/现金)</label>
                          <NumericInput
                            min={0}
                            value={rule.reward}
                            onValueChange={val => {
                              const updated = [...editingCombo.rules];
                              updated[idx] = { ...updated[idx], reward: val };
                              setEditingCombo({ ...editingCombo, rules: updated });
                            }}
                            className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-3xs text-slate-400">规则说明 (支持换行)</label>
                        <textarea
                          rows={2}
                          value={rule.notes || ''}
                          onChange={e => {
                            const updated = [...editingCombo.rules];
                            updated[idx] = { ...updated[idx], notes: e.target.value };
                            setEditingCombo({ ...editingCombo, rules: updated });
                          }}
                          className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded resize-y"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setEditingCombo(null)}
                className="px-4 py-2.5 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-initial px-4 py-2.5 min-h-[40px] text-xs font-bold text-white bg-purple-600 hover:bg-purple-500 rounded-lg"
              >
                保存组合规则
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Activity Modal */}
      {isNewActivityOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/60 backdrop-blur-xs">
          <form
            onSubmit={handleCreateActivity}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-lg w-full shadow-2xl animate-in fade-in zoom-in-95 max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-4 sm:px-6 pt-4 pb-3 shrink-0">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">添加新达标活动</h3>
              <button
                type="button"
                onClick={() => setIsNewActivityOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold p-1.5"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-4 min-w-0">
            {/* Quick Templates */}
            <div>
              <label className="block text-2xs font-semibold text-slate-500 mb-1">选择预设模板</label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddPresetTemplate('debit_quickpay')}
                  className="px-2.5 py-1 text-2xs font-medium rounded-lg bg-cyan-50 dark:bg-cyan-950 text-cyan-700 dark:text-cyan-300 border border-cyan-200 dark:border-cyan-800"
                >
                  储蓄卡快捷支付达标 (不推荐)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPresetTemplate('alipay')}
                  className="px-2.5 py-1 text-2xs font-medium rounded-lg bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800"
                >
                  支付宝快捷支付满额
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPresetTemplate('bocom')}
                  className="px-2.5 py-1 text-2xs font-medium rounded-lg bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                >
                  满5000/8000抽奖
                </button>
                <button
                  type="button"
                  onClick={() => handleAddPresetTemplate('points')}
                  className="px-2.5 py-1 text-2xs font-medium rounded-lg bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800"
                >
                  多倍积分达标
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">活动名称</label>
                <input
                  type="text"
                  required
                  value={newActivityName}
                  onChange={e => setNewActivityName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">发卡银行 / 机构</label>
                  <input
                    type="text"
                    value={newActivityBank}
                    onChange={e => setNewActivityBank(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">主卡种体系</label>
                  <select
                    value={newActivityCardType}
                    onChange={e => setNewActivityCardType(e.target.value as CardType)}
                    className="w-full px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                  >
                    <option value="credit">信用卡 (独立统计)</option>
                    <option value="debit">储蓄卡/借记卡 (独立统计)</option>
                    <option value="digital_cny">数字人民币 (独立统计)</option>
                    <option value="any">通用/跨卡种</option>
                  </select>
                </div>
              </div>

              {/* Multi-select Payment Channels */}
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                    指定支付渠道 <span className="font-normal text-slate-400">(支持多选，如支付宝+微信+抖音)</span>
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNewActivityChannels(['any'])}
                    className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                      newActivityChannels.includes('any')
                        ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-bold'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    不限渠道
                  </button>
                  {PAYMENT_CHANNEL_OPTIONS.map(opt => {
                    const selected = !newActivityChannels.includes('any') && newActivityChannels.includes(opt.value);
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setNewActivityChannels(prev => toggleChannelSelection(prev, opt.value))}
                        className={`px-2.5 py-1 text-2xs rounded-lg border transition-colors ${
                          selected
                            ? 'bg-indigo-600 text-white border-indigo-600 font-bold'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {selected ? `✓ ${opt.label}` : opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="text-2xs font-semibold text-slate-700 dark:text-slate-300">
                  组合活动特别说明：允许同时计入以下卡种消费
                  <span className="font-normal text-slate-400 ml-1">(不勾选则严格按主卡种独立统计)</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {(['credit', 'debit', 'digital_cny'] as CardType[]).map(ct => {
                    const checked = newActivityIncludedCardTypes.includes(ct);
                    return (
                      <label key={ct} className="inline-flex items-center gap-1.5 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const next = e.target.checked
                              ? Array.from(new Set([...newActivityIncludedCardTypes, ct]))
                              : newActivityIncludedCardTypes.filter(x => x !== ct);
                            setNewActivityIncludedCardTypes(next);
                          }}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        <span>{CARD_TYPE_LABELS[ct]}</span>
                      </label>
                    );
                  })}
                </div>
                <label className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700 flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newActivityExcludeRecommend}
                    onChange={e => setNewActivityExcludeRecommend(e.target.checked)}
                    className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>不参与「用卡推荐」（仅记录活动进度与收益，适合储蓄卡快捷达标等专项记录）</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">开始日期</label>
                  <input
                    type="date"
                    value={newActivityStart}
                    onChange={e => setNewActivityStart(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">结束日期</label>
                  <input
                    type="date"
                    value={newActivityEnd}
                    onChange={e => setNewActivityEnd(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-700 dark:text-slate-300 font-medium">
                    活动规则说明与注意事项 <span className="text-2xs font-normal text-slate-400">(支持回车换行，展示于活动卡面)</span>
                  </label>
                </div>
                <p className="text-3xs text-slate-500 dark:text-slate-400 mb-1.5 leading-relaxed">
                  用途：仅用于备忘官方细则防踩坑（不直接参与数值计算）。建议填写：① 报名/领券路径；② 单笔门槛与排除项（如转账/红包/缴费）；③ 名额限制及达标后领奖途径/有效期。
                </p>
                <textarea
                  rows={4}
                  value={newActivityNotes}
                  onChange={e => setNewActivityNotes(e.target.value)}
                  placeholder={'示例：\n报名路径：银行App活动专区报名参与\n限制条件：单笔满10元计入，不含转账、缴费与零钱通充值\n领奖方式：达标后在活动页领立减金，7天有效'}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white leading-relaxed resize-y"
                />
              </div>

              {/* Tiers Editor */}
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-medium mb-1">阶梯奖励设置</label>
                <div className="space-y-2">
                  {newActivityTiers.map((tier, idx) => (
                    <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 sm:p-0 rounded-lg bg-slate-50 sm:bg-transparent dark:bg-slate-800/60 sm:dark:bg-transparent border border-slate-200 sm:border-0 dark:border-slate-700">
                      <span className="text-2xs text-slate-400 font-mono w-9 shrink-0">档位{idx + 1}</span>
                      <NumericInput
                        min={0}
                        placeholder="门槛(元)"
                        value={tier.target}
                        onValueChange={val => {
                          const updated = [...newActivityTiers];
                          updated[idx] = { ...updated[idx], target: val };
                          setNewActivityTiers(updated);
                        }}
                        className="w-24 shrink-0 px-2 py-1.5 font-mono text-xs bg-white sm:bg-slate-50 dark:bg-slate-900 sm:dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      <NumericInput
                        min={0}
                        placeholder="折合价值(元)"
                        value={tier.estimatedReward}
                        onValueChange={val => {
                          const updated = [...newActivityTiers];
                          updated[idx] = { ...updated[idx], estimatedReward: val };
                          setNewActivityTiers(updated);
                        }}
                        className="w-20 shrink-0 sm:order-4 px-2 py-1.5 font-mono text-xs bg-white sm:bg-slate-50 dark:bg-slate-900 sm:dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                      {newActivityTiers.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setNewActivityTiers(newActivityTiers.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-500 p-1 ml-auto sm:ml-0 shrink-0 sm:order-5"
                        >
                          ✕
                        </button>
                      )}
                      <input
                        type="text"
                        placeholder="奖励说明"
                        value={tier.rewardName}
                        onChange={e => {
                          const updated = [...newActivityTiers];
                          updated[idx] = { ...updated[idx], rewardName: e.target.value };
                          setNewActivityTiers(updated);
                        }}
                        className="w-full sm:w-auto sm:flex-1 min-w-0 sm:order-3 px-2 py-1.5 text-xs bg-white sm:bg-slate-50 dark:bg-slate-900 sm:dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg"
                      />
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setNewActivityTiers([
                        ...newActivityTiers,
                        { target: 10000, rewardName: '额外大礼', estimatedReward: 50 }
                      ])
                    }
                    className="text-2xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    + 增加阶梯档位
                  </button>
                </div>
              </div>
            </div>
            </div>

            <div className="flex items-center justify-end gap-2 px-4 sm:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setIsNewActivityOpen(false)}
                className="px-4 py-2.5 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                取消
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-initial px-4 py-2.5 min-h-[40px] text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-lg"
              >
                确认创建
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
