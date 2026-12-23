import { Transaction } from '../types';
import { formatMonth, generateTransactionId, parseDate } from './csvParser';
import { isSpendingTransaction } from './cashflow';
import { DetectedSubscription, detectSubscriptions } from './subscriptions';

export interface DayBucket {
  total: number;
  count: number;
  days: number;
  avgPerDay: number;
}

export interface WeekdaySpend {
  weekday: number;
  total: number;
  count: number;
}

export interface RecurringMerchant {
  merchant: string;
  visits: number;
  months: number;
  total: number;
  average: number;
}

export interface HabitsAnalysis {
  expenseCount: number;
  totalSpend: number;
  weekday: DayBucket;
  weekend: DayBucket;
  byWeekday: WeekdaySpend[];
  busiestWeekday: number | null;
  recurringMerchants: RecurringMerchant[];
  detectedSubscriptions: DetectedSubscription[];
  expensesPerWeek: number;
  avgDaysBetweenSpendDays: number | null;
  activeDayShare: number;
  avgTicket: number;
  spanDays: number;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function daysInclusive(start: Date, end: Date): number {
  const ms = startOfDay(end).getTime() - startOfDay(start).getTime();
  return Math.round(ms / 86400000) + 1;
}

function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

export function merchantKey(transaction: Transaction): string {
  const beneficiary = transaction.beneficiary.trim();
  if (beneficiary) return beneficiary;
  const details = transaction.details.trim();
  if (details) return details;
  return 'Unknown';
}

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function emptyBucket(): DayBucket {
  return { total: 0, count: 0, days: 0, avgPerDay: 0 };
}

export function analyzeHabits(
  transactions: Transaction[],
  ignoredTransactions: Set<string>,
  dateFrom: string,
  dateTo: string
): HabitsAnalysis | null {
  const expenses = transactions.filter(transaction => {
    if (!isSpendingTransaction(transaction)) return false;
    return !ignoredTransactions.has(generateTransactionId(transaction));
  });

  if (expenses.length === 0) return null;

  const sorted = [...expenses].sort((a, b) => a.date.getTime() - b.date.getTime());
  const spanStart = dateFrom ? startOfDay(parseDate(dateFrom)) : startOfDay(sorted[0].date);
  const spanEnd = dateTo ? startOfDay(parseDate(dateTo)) : startOfDay(sorted[sorted.length - 1].date);
  const spanDays = Math.max(daysInclusive(spanStart, spanEnd), 1);

  const weekday = emptyBucket();
  const weekend = emptyBucket();
  const byWeekday: WeekdaySpend[] = Array.from({ length: 7 }, (_, weekdayIndex) => ({
    weekday: weekdayIndex,
    total: 0,
    count: 0,
  }));

  const spendDates = new Set<string>();
  const merchants = new Map<string, { visits: number; months: Set<string>; total: number }>();
  let totalSpend = 0;

  for (const expense of sorted) {
    totalSpend += expense.amount;
    spendDates.add(dateKey(expense.date));

    const index = mondayIndex(expense.date);
    byWeekday[index].total += expense.amount;
    byWeekday[index].count += 1;

    const bucket = isWeekend(expense.date) ? weekend : weekday;
    bucket.total += expense.amount;
    bucket.count += 1;

    const key = merchantKey(expense);
    const current = merchants.get(key) ?? { visits: 0, months: new Set<string>(), total: 0 };
    current.visits += 1;
    current.months.add(formatMonth(expense.date));
    current.total += expense.amount;
    merchants.set(key, current);
  }

  for (let cursor = new Date(spanStart); cursor.getTime() <= spanEnd.getTime(); cursor = addDays(cursor, 1)) {
    if (isWeekend(cursor)) {
      weekend.days += 1;
    } else {
      weekday.days += 1;
    }
  }

  weekday.avgPerDay = weekday.days > 0 ? weekday.total / weekday.days : 0;
  weekend.avgPerDay = weekend.days > 0 ? weekend.total / weekend.days : 0;

  let busiestWeekday: number | null = null;
  let busiestTotal = 0;
  for (const day of byWeekday) {
    if (day.total > busiestTotal) {
      busiestTotal = day.total;
      busiestWeekday = day.weekday;
    }
  }

  const recurringMerchants = [...merchants.entries()]
    .filter(([, stats]) => stats.visits >= 3 || stats.months.size >= 2)
    .map(([merchant, stats]) => ({
      merchant,
      visits: stats.visits,
      months: stats.months.size,
      total: stats.total,
      average: stats.total / stats.visits,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  const uniqueSpendDays = [...spendDates].sort();
  let avgDaysBetweenSpendDays: number | null = null;
  if (uniqueSpendDays.length >= 2) {
    let gapTotal = 0;
    for (let i = 1; i < uniqueSpendDays.length; i++) {
      gapTotal += daysInclusive(parseDate(uniqueSpendDays[i - 1]), parseDate(uniqueSpendDays[i])) - 1;
    }
    avgDaysBetweenSpendDays = gapTotal / (uniqueSpendDays.length - 1);
  }

  return {
    expenseCount: expenses.length,
    totalSpend,
    weekday,
    weekend,
    byWeekday,
    busiestWeekday,
    recurringMerchants,
    detectedSubscriptions: detectSubscriptions(expenses),
    expensesPerWeek: expenses.length / (spanDays / 7),
    avgDaysBetweenSpendDays,
    activeDayShare: uniqueSpendDays.length / spanDays,
    avgTicket: totalSpend / expenses.length,
    spanDays,
  };
}
