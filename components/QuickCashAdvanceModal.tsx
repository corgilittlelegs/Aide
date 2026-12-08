import React, { useState, useMemo, useEffect, useRef } from 'react';
import { X, Banknote, Trash2, Plus, AlertCircle, Calendar } from 'lucide-react';
import { CashAdvance } from '../types';
import { roundCurrency } from '../utils';

interface QuickCashAdvanceModalProps {
  dateStr: string; // YYYY-MM-DD
  cashAdvances: CashAdvance[];
  outstandingBalance: number;
  today: Date;
  effectiveStartDate: string;
  onClose: () => void;
  onAddAdvance: (amount: number, date: string, description: string, type: 'ADVANCE' | 'PAYOUT') => void;
  onDeleteAdvance: (id: string) => void;
}

export const QuickCashAdvanceModal: React.FC<QuickCashAdvanceModalProps> = ({
  dateStr,
  cashAdvances,
  outstandingBalance,
  today,
  effectiveStartDate,
  onClose,
  onAddAdvance,
  onDeleteAdvance,
}) => {
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [txType, setTxType] = useState<'ADVANCE' | 'PAYOUT'>('ADVANCE');
  const [error, setError] = useState<string | null>(null);
  const [isClosing, setIsClosing] = useState<boolean>(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    closeTimerRef.current = setTimeout(() => {
      onClose();
    }, 200); // match 0.2s duration of fade-out / zoom-out
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  const maxAllowedPayout = roundCurrency(outstandingBalance);

  useEffect(() => {
    if (maxAllowedPayout <= 0 && txType === 'PAYOUT') {
      setTxType('ADVANCE');
    }
  }, [maxAllowedPayout, txType]);

  // Format YYYY-MM-DD to readable date
  const readableDate = useMemo(() => {
    try {
      const parts = dateStr.split('-');
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      return d.toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateStr;
    }
  }, [dateStr]);

  // Filter existing advances for this specific date
  const existingAdvances = useMemo(() => {
    return cashAdvances.filter((adv) => adv.date === dateStr);
  }, [cashAdvances, dateStr]);

  const todayStr = useMemo(() => {
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, '0');
    const d = String(today.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [today]);

  const isFutureDate = dateStr > todayStr;
  const isBeforeStart = dateStr.slice(0, 7) < effectiveStartDate;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isClosing) return;
    setError(null);

    if (isFutureDate) {
      setError('Cannot record advances or payouts on a future date.');
      return;
    }

    if (isBeforeStart) {
      setError('Cannot record advances or payouts before your tracker start month.');
      return;
    }

    const parsedAmount = roundCurrency(parseFloat(amount));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(txType === 'PAYOUT' ? 'Please enter a valid payout amount.' : 'Please enter a valid cash advance amount.');
      return;
    }

    if (txType === 'PAYOUT' && parsedAmount > maxAllowedPayout) {
      setError(`Payout amount cannot exceed the remaining outstanding balance of ₹${maxAllowedPayout.toLocaleString()}.`);
      return;
    }

    onAddAdvance(parsedAmount, dateStr, description.trim() || (txType === 'PAYOUT' ? 'Outstanding Balance Payout' : 'Cash Advance'), txType);
    setAmount('');
    setDescription('');
    handleClose();
  };

  return (
    <div className={`fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto ${isClosing ? 'animate-fade-out' : 'animate-fade-in'}`}>
      {/* Backdrop click close */}
      <div className="fixed inset-0" onClick={handleClose}></div>

      {/* Modal Container */}
      <div
        role="dialog"
        aria-modal="true"
        className={`relative bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden flex flex-col z-10 ${isClosing ? 'animate-zoom-out' : 'animate-zoom-in'}`}
      >

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
          <div className="flex items-center gap-2">
            <div className="bg-amber-50 dark:bg-amber-950/40 p-1.5 rounded-lg text-amber-600 dark:text-amber-400">
              <Banknote className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-white">Quick Cash Advance</h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">Record wages paid in advance</p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-850 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          
          {/* Selected Date Indicator */}
          <div className="flex items-center gap-2 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100/50 dark:border-indigo-950 rounded-xl p-3 text-xs sm:text-sm font-semibold text-indigo-700 dark:text-indigo-300">
            <Calendar className="w-4.5 h-4.5 text-indigo-500" />
            <span>{readableDate}</span>
          </div>

          {/* List of Existing Advances for this Date */}
          {existingAdvances.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Existing Advances on this Day
              </h4>
              <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                {existingAdvances.map((adv) => (
                  <div
                    key={adv.id}
                    className="flex items-center justify-between bg-slate-50 dark:bg-slate-850/55 border border-slate-150 dark:border-slate-800/80 rounded-lg p-2.5 text-xs font-medium"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-slate-800 dark:text-slate-200">₹{adv.amount.toLocaleString()}</p>
                        <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase tracking-wider ${adv.type === 'PAYOUT' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'}`}>
                          {adv.type === 'PAYOUT' ? 'Payout' : 'Advance'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500">{adv.description}</p>
                    </div>
                    <button
                      onClick={() => onDeleteAdvance(adv.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-md transition-colors cursor-pointer"
                      title="Delete advance"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* New Advance Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {maxAllowedPayout > 0 && (
              <div>
                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
                  Transaction Type
                </label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setTxType('ADVANCE')}
                    className={`py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${txType === 'ADVANCE' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-350'}`}
                  >
                    Cash Advance
                  </button>
                  <button
                    type="button"
                    onClick={() => setTxType('PAYOUT')}
                    className={`py-1.5 text-xs font-bold rounded-md transition-all cursor-pointer ${txType === 'PAYOUT' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-350'}`}
                  >
                    Outstanding Payout
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 font-medium">
                  {txType === 'ADVANCE'
                    ? "This amount will be deducted from the current month's accrued salary."
                    : `This amount will pay off part or all of the ₹${maxAllowedPayout.toLocaleString()} remaining outstanding balance.`}
                </p>
              </div>
            )}

            <div>
              <label htmlFor="quick-advance-amount" className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                {txType === 'PAYOUT' ? 'Payout Amount (₹)' : 'Advance Amount (₹)'}
              </label>
              <div className="relative rounded-lg shadow-2xs">
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
                  <span className="text-slate-400 dark:text-slate-500 text-sm">₹</span>
                </div>
                <input
                  type="number"
                  name="amount"
                  id="quick-advance-amount"
                  required
                  min="1"
                  step="any"
                  placeholder="e.g. 500"
                  className="block w-full rounded-lg bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 pl-7 pr-3 py-2 text-slate-800 dark:text-white placeholder:text-slate-455 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-xs sm:text-sm font-medium"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label htmlFor="quick-advance-desc" className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                Description (Optional)
              </label>
              <input
                type="text"
                name="description"
                id="quick-advance-desc"
                placeholder="e.g. For festival, emergency, etc."
                className="block w-full rounded-lg bg-white dark:bg-slate-900 border border-slate-250 dark:border-slate-800 px-3 py-2 text-slate-800 dark:text-white placeholder:text-slate-455 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 outline-none transition-all text-xs sm:text-sm font-medium"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {error && (
              <div className="flex items-start gap-1.5 text-rose-600 dark:text-rose-400 text-xs mt-1 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/50 rounded-lg p-2.5 font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Footer Buttons */}
            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-850 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isClosing || isFutureDate || isBeforeStart}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-600 text-white rounded-lg text-xs font-semibold shadow-2xs hover:scale-[1.02] active:scale-[0.98] disabled:scale-100 transition-all cursor-pointer disabled:cursor-not-allowed flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{txType === 'PAYOUT' ? 'Add Payout' : 'Add Advance'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
