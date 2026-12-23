import { Language, Transaction } from '../types';
import { generateTransactionId, formatMonth } from './csvParser';
import { isRealIncomeTransaction, isSpendingTransaction } from './cashflow';
import { merchantKey } from './habits';
import { translations } from './translations';

export interface MonthFlow {
  month: string;
  income: number;
  expenses: number;
  net: number;
  incomplete: boolean;
}

export interface CategoryMonthSeries {
  categories: string[];
  members: Record<string, string[]>;
  valuesByMonth: Record<string, number[]>;
}

export interface MerchantTotal {
  merchant: string;
  total: number;
  visits: number;
  average: number;
}

const MAX_CATEGORY_SERIES = 8;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function monthStartDate(month: string): string {
  return `${month}-01`;
}

export function monthEndDate(month: string): string {
  const [year, monthNum] = month.split('-').map(Number);
  const lastDay = new Date(year, monthNum, 0).getDate();
  return `${year}-${pad2(monthNum)}-${pad2(lastDay)}`;
}

export function clampMonthRange(
  month: string,
  dateFrom: string,
  dateTo: string
): { dateFrom: string; dateTo: string } {
  const start = monthStartDate(month);
  const end = monthEndDate(month);
  return {
    dateFrom: dateFrom && dateFrom > start ? dateFrom : start,
    dateTo: dateTo && dateTo < end ? dateTo : end,
  };
}

export function isIncompleteMonth(month: string, dateFrom: string, dateTo: string): boolean {
  const start = monthStartDate(month);
  const end = monthEndDate(month);
  if (dateFrom && dateFrom > start) return true;
  if (dateTo && dateTo < end) return true;
  return false;
}

export function formatMonthLabel(month: string, language: Language, incomplete = false): string {
  const [year, monthNum] = month.split('-');
  const names = translations[language].monthNames;
  const fallback = translations.en.monthNames;
  const list = Array.isArray(names) ? names : Array.isArray(fallback) ? fallback : [];
  const name = list[Number(monthNum) - 1] || month;
  const label = `${name} ${year}`;
  return incomplete ? `${label} *` : label;
}

export function activeTransactions(
  transactions: Transaction[],
  ignoredTransactions: Set<string>
): Transaction[] {
  return transactions.filter(transaction => !ignoredTransactions.has(generateTransactionId(transaction)));
}

export function listMonths(transactions: Transaction[]): string[] {
  return [...new Set(transactions.map(transaction => formatMonth(transaction.date)))].sort();
}

export function monthlyFlows(
  transactions: Transaction[],
  dateFrom: string,
  dateTo: string
): MonthFlow[] {
  const months = listMonths(transactions);
  const income: Record<string, number> = {};
  const expenses: Record<string, number> = {};

  for (const transaction of transactions) {
    const month = formatMonth(transaction.date);
    if (isRealIncomeTransaction(transaction)) {
      income[month] = (income[month] || 0) + transaction.amount;
    } else if (isSpendingTransaction(transaction)) {
      expenses[month] = (expenses[month] || 0) + transaction.amount;
    }
  }

  return months.map(month => {
    const monthIncome = income[month] || 0;
    const monthExpenses = expenses[month] || 0;
    return {
      month,
      income: monthIncome,
      expenses: monthExpenses,
      net: monthIncome - monthExpenses,
      incomplete: isIncompleteMonth(month, dateFrom, dateTo),
    };
  });
}

export function categoryMonthSeries(transactions: Transaction[]): CategoryMonthSeries {
  const expenses = transactions.filter(isSpendingTransaction);
  const months = listMonths(expenses);
  const totals: Record<string, number> = {};
  const byMonth: Record<string, Record<string, number>> = {};

  for (const transaction of expenses) {
    const month = formatMonth(transaction.date);
    totals[transaction.category] = (totals[transaction.category] || 0) + transaction.amount;
    if (!byMonth[month]) byMonth[month] = {};
    byMonth[month][transaction.category] = (byMonth[month][transaction.category] || 0) + transaction.amount;
  }

  const ranked = Object.keys(totals).sort((a, b) => totals[b] - totals[a] || a.localeCompare(b));
  const members: Record<string, string[]> = {};
  let categories: string[];

  if (ranked.length <= MAX_CATEGORY_SERIES) {
    categories = ranked;
    for (const category of categories) {
      members[category] = [category];
    }
  } else {
    const kept = ranked.filter(category => category !== 'Other').slice(0, MAX_CATEGORY_SERIES - 1);
    const collapsed = ranked.filter(category => !kept.includes(category));
    categories = [...kept, 'Other'];
    for (const category of kept) {
      members[category] = [category];
    }
    members.Other = collapsed;
  }

  const valuesByMonth: Record<string, number[]> = {};
  for (const month of months) {
    valuesByMonth[month] = categories.map(category => {
      const source = members[category] || [category];
      return source.reduce((sum, name) => sum + (byMonth[month]?.[name] || 0), 0);
    });
  }

  return { categories, members, valuesByMonth };
}

export function topMerchants(transactions: Transaction[], limit = 10): MerchantTotal[] {
  const totals = new Map<string, { total: number; visits: number }>();

  for (const transaction of transactions) {
    if (!isSpendingTransaction(transaction)) continue;
    if (transaction.category === 'Transfers') continue;
    const merchant = merchantKey(transaction);
    const current = totals.get(merchant) ?? { total: 0, visits: 0 };
    current.total += transaction.amount;
    current.visits += 1;
    totals.set(merchant, current);
  }

  return [...totals.entries()]
    .map(([merchant, stats]) => ({
      merchant,
      total: stats.total,
      visits: stats.visits,
      average: stats.visits > 0 ? stats.total / stats.visits : 0,
    }))
    .sort((a, b) => b.total - a.total || a.merchant.localeCompare(b.merchant))
    .slice(0, limit);
}

export function categoryColorMap(categories: string[], paletteSize: number): Record<string, number> {
  const known = [
    'Groceries',
    'Restaurants',
    'Gas/Fuel',
    'Transport',
    'Housing',
    'Utilities',
    'Telecom',
    'Subscriptions',
    'Shopping',
    'Clothing',
    'Kids',
    'Home',
    'Healthcare',
    'Personal Care',
    'Fitness',
    'Pets',
    'Insurance',
    'Education',
    'Travel',
    'Entertainment',
    'Charity',
    'Investments',
    'Savings',
    'Deposits',
    'Credit card',
    'Own accounts',
    'Cash',
    'Fees',
    'Transfers',
    'Other',
    'Manual Additions',
  ];

  const preferred = (category: string): number => {
    const knownIndex = known.indexOf(category);
    if (knownIndex >= 0) return knownIndex % paletteSize;
    let hash = 0;
    for (let i = 0; i < category.length; i++) {
      hash = ((hash << 5) - hash) + category.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % paletteSize;
  };

  const used = new Set<number>();
  const map: Record<string, number> = {};
  for (const category of categories) {
    let index = preferred(category);
    if (used.has(index)) {
      for (let offset = 1; offset < paletteSize; offset++) {
        const next = (index + offset) % paletteSize;
        if (!used.has(next)) {
          index = next;
          break;
        }
      }
    }
    used.add(index);
    map[category] = index;
  }
  return map;
}
