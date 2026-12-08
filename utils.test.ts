import { describe, it, expect } from 'vitest';
import {
  calculateMonthStats,
  calculateBalancesChain,
  roundCurrency,
  sanitizeAttendance,
  sanitizeCashAdvances,
  sanitizeSettlements,
  sanitizeStartDate,
} from './utils';
import { AttendanceRecord } from './types';

describe('calculateMonthStats', () => {
  const baseSalary = 30000;
  const freeAbsents = 2;
  const july2026 = new Date(2026, 6, 15); // July has 31 days
  const actualToday = new Date(2026, 6, 15); // July 15, 2026
  const defaultStart = '2026-01';

  it('calculates stats correctly for no absences (all days present/auto-present up to today)', () => {
    const attendance: AttendanceRecord = {};
    const stats = calculateMonthStats(july2026, attendance, baseSalary, freeAbsents, actualToday, defaultStart);
    
    // Up to July 15, there are 15 days of auto-presence. Future days are unmarked (0).
    expect(stats.totalDays).toBe(31);
    expect(stats.daysWorked).toBe(15);
    expect(stats.absentDays).toBe(0);
    expect(stats.deductibleAbsents).toBe(0);
    expect(stats.dailyRate).toBeCloseTo(30000 / 31, 2);
    expect(stats.finalSalary).toBeCloseTo((15 * 30000) / 31, 2);
  });

  it('handles absences within allowed paid leaves', () => {
    // 2 absences marked before today
    const attendance: AttendanceRecord = {
      '2026-07-05': 'ABSENT',
      '2026-07-10': 'ABSENT',
    };
    
    const stats = calculateMonthStats(july2026, attendance, baseSalary, freeAbsents, actualToday, defaultStart);
    
    // Worked days: 15 (past/today) - 2 (absences) = 13 days
    expect(stats.daysWorked).toBe(13);
    expect(stats.absentDays).toBe(2);
    expect(stats.deductibleAbsents).toBe(0); // 2 allowed leaves fully cover it
    // Payable days: 13 (worked) + 2 (paid leaves) = 15 days
    expect(stats.finalSalary).toBeCloseTo((15 * 30000) / 31, 2);
  });

  it('handles absences exceeding allowed paid leaves', () => {
    // 3 absences marked before today (allowed leaves is 2)
    const attendance: AttendanceRecord = {
      '2026-07-05': 'ABSENT',
      '2026-07-10': 'ABSENT',
      '2026-07-12': 'ABSENT',
    };
    
    const stats = calculateMonthStats(july2026, attendance, baseSalary, freeAbsents, actualToday, defaultStart);
    
    // Worked days: 15 - 3 = 12 days
    expect(stats.daysWorked).toBe(12);
    expect(stats.absentDays).toBe(3);
    expect(stats.deductibleAbsents).toBe(1); // 3 - 2 = 1 charged absence
    // Payable days: 12 (worked) + 2 (paid leaves) = 14 days
    expect(stats.finalSalary).toBeCloseTo((14 * 30000) / 31, 2);
  });

  it('counts explicit future presence or absence', () => {
    const attendance: AttendanceRecord = {
      '2026-07-20': 'PRESENT', // future present
      '2026-07-25': 'ABSENT',  // future absent (exceeds allowed since we have no other leaves)
    };
    
    const stats = calculateMonthStats(july2026, attendance, baseSalary, 0, actualToday, defaultStart);
    
    // Worked days: 15 (auto-present for past/today) + 1 (explicit future present) = 16 days
    expect(stats.daysWorked).toBe(16);
    expect(stats.absentDays).toBe(1);
    expect(stats.deductibleAbsents).toBe(1); // 0 allowed leaves
    expect(stats.finalSalary).toBeCloseTo((16 * 30000) / 31, 2);
  });

  it('returns zero stats if baseSalary is 0', () => {
    const stats = calculateMonthStats(july2026, {}, 0, freeAbsents, actualToday, defaultStart);
    expect(stats.dailyRate).toBe(0);
    expect(stats.finalSalary).toBe(0);
  });

  it('returns zero stats if the month is before effectiveStartDate', () => {
    const june2026 = new Date(2026, 5, 15);
    const stats = calculateMonthStats(june2026, {}, baseSalary, freeAbsents, actualToday, '2026-07');
    expect(stats.daysWorked).toBe(0);
    expect(stats.finalSalary).toBe(0);
  });
});

describe('calculateBalancesChain', () => {
  const baseSalary = 30000;
  const freeAbsents = 2;
  const actualToday = new Date(2026, 6, 15); // July 15, 2026
  const defaultStart = '2026-01';

  it('returns 0 values if there is no historical data', () => {
    const targetDate = new Date(2026, 6, 1); // July 2026
    const res = calculateBalancesChain(targetDate, {}, [], {}, baseSalary, freeAbsents, actualToday, '2026-07');
    
    expect(res.outstandingBalance).toBe(0);
    expect(res.currentMonthPayouts).toBe(0);
    expect(res.unsettledMonths).toEqual([]);
  });

  it('calculates outstanding balances correctly across multiple months', () => {
    const attendance: AttendanceRecord = {};
    const cashAdvances = [
      { id: '1', amount: 2000, date: '2026-05-10', description: 'May advance', type: 'ADVANCE' as const },
      { id: '2', amount: 1000, date: '2026-06-05', description: 'June advance', type: 'ADVANCE' as const },
      { id: '3', amount: 5000, date: '2026-06-12', description: 'Part payout of May', type: 'PAYOUT' as const },
      { id: '4', amount: 4000, date: '2026-07-04', description: 'July payout', type: 'PAYOUT' as const }
    ];

    const settlements = {
      '2026-06': 40000
    };

    const targetDate = new Date(2026, 6, 1); // July 2026
    const res = calculateBalancesChain(targetDate, attendance, cashAdvances, settlements, baseSalary, freeAbsents, actualToday, '2026-05');

    expect(res.outstandingBalance).toBe(12000);
    expect(res.currentMonthPayouts).toBe(4000);
    expect(res.unsettledMonths).toEqual(['2026-05']);
  });

  it('ignores months prior to effectiveStartDate in calculation chain', () => {
    const cashAdvances = [
      { id: '1', amount: 2000, date: '2026-05-10', description: 'May advance', type: 'ADVANCE' as const },
      { id: '2', amount: 1000, date: '2026-06-05', description: 'June advance', type: 'ADVANCE' as const }
    ];

    const targetDate = new Date(2026, 6, 1); // July 2026
    const res = calculateBalancesChain(targetDate, {}, cashAdvances, {}, baseSalary, freeAbsents, actualToday, '2026-06');

    expect(res.outstandingBalance).toBe(29000);
    expect(res.unsettledMonths).toEqual(['2026-06']);
  });

  it('correctly calculates remaining outstanding after partial current month payouts', () => {
    const cashAdvances = [
      { id: '1', amount: 10000, date: '2026-05-10', description: 'May advance', type: 'ADVANCE' as const },
      { id: '2', amount: 4000, date: '2026-06-05', description: 'June partial payout', type: 'PAYOUT' as const }
    ];

    const targetDate = new Date(2026, 5, 1); // June 2026
    const res = calculateBalancesChain(targetDate, {}, cashAdvances, {}, baseSalary, freeAbsents, actualToday, '2026-05');

    // May gross accrued: 30000 - 10000 advance = 20000 carried into June
    expect(res.outstandingBalance).toBe(20000);
    expect(res.currentMonthPayouts).toBe(4000);
    const netRemainingOutstanding = Math.max(0, res.outstandingBalance - res.currentMonthPayouts);
    expect(netRemainingOutstanding).toBe(16000);
  });

  it('rounds past month finalSalary consistently when carrying forward fractional salary', () => {
    // Nov 2026 has 30 days. With baseSalary=12345, freeAbsents=2, and 3 absences -> 29 payable days.
    // Raw finalSalary = 29 * (12345 / 30) = 11933.5, which UI/settlements round to 11934.
    // Partial settlement of 11334 should carry forward exactly 600 (not 599.5).
    const attendance: AttendanceRecord = {
      '2026-11-02': 'ABSENT',
      '2026-11-10': 'ABSENT',
      '2026-11-20': 'ABSENT',
    };
    const settlements = { '2026-11': 11334 };
    const decToday = new Date(2026, 11, 13);
    const decTarget = new Date(2026, 11, 1);

    const res = calculateBalancesChain(decTarget, attendance, [], settlements, 12345, 2, decToday, '2026-11');
    expect(res.outstandingBalance).toBe(600);
  });

  it('prevents IEEE-754 drift when clearing carried-forward outstanding with decimal payouts', () => {
    const attendance: AttendanceRecord = {};
    const cashAdvances = [
      { id: '1', amount: 11400, date: '2026-11-10', description: 'Nov advance', type: 'ADVANCE' as const },
      { id: '2', amount: 100.1, date: '2026-12-05', description: 'Dec part 1', type: 'PAYOUT' as const },
      { id: '3', amount: 200.2, date: '2026-12-08', description: 'Dec part 2', type: 'PAYOUT' as const },
      { id: '4', amount: 299.7, date: '2026-12-13', description: 'Dec final', type: 'PAYOUT' as const },
    ];
    const decToday = new Date(2026, 11, 13);
    const decTarget = new Date(2026, 11, 1);

    const res = calculateBalancesChain(decTarget, attendance, cashAdvances, {}, 12000, 2, decToday, '2026-11');
    expect(res.outstandingBalance).toBe(600);
    expect(res.currentMonthPayouts).toBe(600);
    expect(res.effectiveCurrentMonthPayouts).toBe(600);
    expect(roundCurrency(Math.max(0, res.outstandingBalance - res.currentMonthPayouts))).toBe(0);
  });

  it('carries forward negative balance when advances exceed accrued salary', () => {
    const cashAdvances = [
      { id: '1', amount: 35000, date: '2026-05-10', description: 'Large advance', type: 'ADVANCE' as const },
    ];
    const targetDate = new Date(2026, 5, 1); // June 2026
    const res = calculateBalancesChain(targetDate, {}, cashAdvances, { '2026-05': 0 }, baseSalary, freeAbsents, actualToday, '2026-05');

    // May salary = 30000 - 35000 advance = -5000 carried into June
    expect(res.outstandingBalance).toBe(-5000);
    expect(res.effectiveCurrentMonthPayouts).toBe(0);
  });

  it('caps effectiveCurrentMonthPayouts at positive outstandingBalance if past month was settled', () => {
    const cashAdvances = [
      { id: '1', amount: 600, date: '2026-06-13', description: 'Orphaned payout', type: 'PAYOUT' as const },
    ];
    // May 2026 was settled fully (30000 paid for 30000 accrued)
    const targetDate = new Date(2026, 5, 1); // June 2026
    const res = calculateBalancesChain(targetDate, {}, cashAdvances, { '2026-05': 30000 }, baseSalary, freeAbsents, actualToday, '2026-05');

    expect(res.outstandingBalance).toBe(0);
    expect(res.currentMonthPayouts).toBe(600);
    expect(res.effectiveCurrentMonthPayouts).toBe(0);
  });

  it('computes earliestUnsettledNetDue in single pass and stops before future months even when target month has no data', () => {
    const cashAdvances = [
      { id: '1', amount: 1000, date: '2026-05-10', description: 'May advance', type: 'ADVANCE' as const },
      { id: '2', amount: 5000, date: '2026-09-01', description: 'Future advance', type: 'ADVANCE' as const },
    ];
    // Target is July 2026 (no data in July), September has data
    const targetDate = new Date(2026, 6, 1);
    const res = calculateBalancesChain(targetDate, {}, cashAdvances, {}, baseSalary, freeAbsents, actualToday, '2026-05');

    // May (30000 - 1000 = 29000) + June (30000) = 59000; Sept must not be included
    expect(res.outstandingBalance).toBe(59000);
    expect(res.unsettledMonths).toEqual(['2026-05', '2026-06']);
    expect(res.earliestUnsettledNetDue).toBe(29000);
  });
});

describe('sanitizers', () => {
  it('filters malformed entries from attendance, cashAdvances, settlements, and startDate', () => {
    expect(sanitizeAttendance({ '2026-07-01': 'ABSENT', bad: 'PRESENT', '2026-07-02': 'INVALID' })).toEqual({
      '2026-07-01': 'ABSENT',
    });

    expect(
      sanitizeCashAdvances([
        { id: '1', amount: 500, date: '2026-07-05', description: 'ok', type: 'PAYOUT' },
        { id: '', amount: 500, date: '2026-07-05' },
        { id: '2', amount: -10, date: '2026-07-05' },
        { id: '3', amount: 100, date: 'bad-date' },
        null,
      ])
    ).toEqual([
      { id: '1', amount: 500, date: '2026-07-05', description: 'ok', type: 'PAYOUT' },
    ]);

    expect(sanitizeSettlements({ '2026-06': 1000, '2026-05': -5, bad: 100 })).toEqual({
      '2026-06': 1000,
    });

    expect(sanitizeStartDate('2026-05')).toBe('2026-05');
    expect(sanitizeStartDate('invalid')).toBe('');
  });
});
