/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { useCardBenefit } from '../context/CardBenefitContext';
import { getLocalDateString } from '../utils/engine';
import { Download, Upload, RefreshCw, Copy, Check, AlertCircle, ChevronDown, ChevronUp, FileJson } from 'lucide-react';

interface DataSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DataSyncModal: React.FC<DataSyncModalProps> = ({ isOpen, onClose }) => {
  const { exportJsonData, importJsonData, clearAllData, state } = useCardBenefit();

  const [activeTab, setActiveTab] = useState<'export' | 'import' | 'reset'>(() => {
    return state.rules.length === 0 ? 'import' : 'export';
  });
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState<{ success?: boolean; message?: string } | null>(null);
  const [hasCopied, setHasCopied] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);

  // Sync default tab if state changed
  React.useEffect(() => {
    if (state.rules.length === 0) {
      setActiveTab('import');
    }
  }, [state.rules.length]);

  if (!isOpen) return null;

  const exportedJson = exportJsonData();

  const handleCopy = () => {
    navigator.clipboard.writeText(exportedJson);
    setHasCopied(true);
    setTimeout(() => setHasCopied(false), 2000);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([exportedJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `card-recommender-backup-${getLocalDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = () => {
    if (!importText.trim()) {
      setImportStatus({ success: false, message: '请粘贴有效的卡片JSON内容或选择本地文件' });
      return;
    }
    const result = importJsonData(importText);
    setImportStatus(result);
    if (result.success) {
      setTimeout(() => {
        onClose();
        setImportStatus(null);
        setImportText('');
      }, 1200);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = event => {
      const content = event.target?.result as string;
      setImportText(content);
      setImportStatus(null);
    };
    reader.readAsText(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-xl w-full shadow-2xl animate-in fade-in zoom-in-95 flex flex-col max-h-[88dvh] overflow-hidden">
        {/* Pinned Modal Header & Tabs */}
        <div className="p-4 sm:p-5 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                数据备份、导入与同步
              </h2>
              <p className="text-2xs sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                兼容 card-recommender-backup.json 与 拾零账本 (PocketGains)
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-sm font-semibold p-1.5 -mr-1 shrink-0"
              aria-label="关闭"
            >
              ✕
            </button>
          </div>

          {/* Equal-width 3-tab grid (zero horizontal overflow on mobile) */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
            <button
              onClick={() => setActiveTab('export')}
              className={`flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'export'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>导出备份</span>
            </button>
            <button
              onClick={() => setActiveTab('import')}
              className={`flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'import'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>导入恢复</span>
            </button>
            <button
              onClick={() => setActiveTab('reset')}
              className={`flex items-center justify-center gap-1 px-2 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                activeTab === 'reset'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              <span>重置清空</span>
            </button>
          </div>
        </div>

        {/* Scrollable Middle Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 min-w-0 space-y-4">
          {/* Tab 1: Export */}
          {activeTab === 'export' && (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-base font-bold font-mono text-slate-900 dark:text-white">{state.rules.length}</div>
                  <div className="text-3xs text-slate-500">用卡规则</div>
                </div>
                <div>
                  <div className="text-base font-bold font-mono text-indigo-600 dark:text-indigo-400">{state.activities.length + state.rewardActivities.length}</div>
                  <div className="text-3xs text-slate-500">达标/组合</div>
                </div>
                <div>
                  <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">{state.feedback.length}</div>
                  <div className="text-3xs text-slate-500">实测流水</div>
                </div>
              </div>

              {/* Primary Export Buttons right at top — zero scrolling needed */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  onClick={handleDownloadFile}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 rounded-xl hover:bg-slate-800 transition-colors shadow-xs active:scale-98"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>下载 .json 备份文件</span>
                </button>
                <button
                  onClick={handleCopy}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 rounded-xl transition-colors active:scale-98"
                >
                  {hasCopied ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                  <span>{hasCopied ? '已复制完整 JSON！' : '一键复制 JSON 文本'}</span>
                </button>
              </div>

              {/* Collapsible Raw JSON Preview */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowRawJson(prev => !prev)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800/40 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center justify-between hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    <FileJson className="w-3.5 h-3.5 text-slate-400" />
                    <span>{showRawJson ? '收起 JSON 源码预览' : '查看导出 JSON 源码（可选）'}</span>
                  </span>
                  {showRawJson ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showRawJson && (
                  <textarea
                    readOnly
                    value={exportedJson}
                    rows={8}
                    className="w-full p-3 font-mono text-2xs bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-300 resize-none focus:outline-hidden break-all"
                  />
                )}
              </div>
            </div>
          )}

          {/* Tab 2: Import */}
          {activeTab === 'import' && (
            <div className="space-y-3">
              <label className="w-full cursor-pointer flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] text-xs font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-dashed border-indigo-300 dark:border-indigo-700 hover:bg-indigo-100 dark:hover:bg-indigo-950 rounded-xl transition-colors">
                <Upload className="w-4 h-4 shrink-0" />
                <span>选择手机/电脑本地 .json 备份文件</span>
                <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="hidden" />
              </label>

              <div>
                <div className="flex items-center justify-between text-2xs text-slate-500 dark:text-slate-400 mb-1">
                  <span>或直接粘贴备份 JSON 文本：</span>
                  {importText && (
                    <button
                      type="button"
                      onClick={() => {
                        setImportText('');
                        setImportStatus(null);
                      }}
                      className="text-rose-500 hover:underline"
                    >
                      清空已贴入文本
                    </button>
                  )}
                </div>
                <textarea
                  value={importText}
                  onChange={e => setImportText(e.target.value)}
                  placeholder="在此粘贴包含 rules / activities / bankAssetActivities 的 JSON 内容..."
                  rows={6}
                  className="w-full p-3 font-mono text-2xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl text-slate-800 dark:text-slate-300 focus:outline-hidden focus:ring-1 focus:ring-indigo-500 resize-none break-all"
                />
              </div>

              {importStatus && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                    importStatus.success
                      ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                  }`}
                >
                  {importStatus.success ? <Check className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                  <span>{importStatus.message}</span>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Reset / Clear */}
          {activeTab === 'reset' && (
            <div className="space-y-3 py-1">
              <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-950 bg-rose-50/50 dark:bg-rose-950/20 space-y-3">
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-rose-900 dark:text-rose-300">
                    清空所有本地数据（恢复纯净空白卡包）
                  </h4>
                  <p className="text-2xs text-rose-700/80 dark:text-rose-400 leading-relaxed">
                    清空现有全部用卡规则、达标活动与流水账本，恢复初始空白状态（建议清空前先切换到“导出备份”下载 JSON）。
                  </p>
                </div>
                <button
                  onClick={() => {
                    if (window.confirm('确认清空所有规则与流水数据吗？清空后将恢复纯净空白卡包。')) {
                      clearAllData();
                      onClose();
                    }
                  }}
                  className="w-full py-2.5 min-h-[42px] text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-colors"
                >
                  确认清空为纯净卡包
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pinned Bottom Action Footer */}
        <div className="p-4 sm:px-5 sm:py-3.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end gap-2 shrink-0 pb-[calc(0.85rem+env(safe-area-inset-bottom))] sm:pb-3.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[40px] text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
          >
            关闭
          </button>
          {activeTab === 'import' && (
            <button
              type="button"
              onClick={handleImportSubmit}
              className="flex-1 sm:flex-initial px-5 py-2.5 min-h-[40px] text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 rounded-xl transition-colors"
            >
              开始解析并导入
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
