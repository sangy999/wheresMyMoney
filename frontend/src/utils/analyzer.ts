import { Transaction, ManualEntry, AnalyzedData, MonthlyStats } from '../types';
import { parseDate, formatMonth, generateTransactionId } from './csvParser';
import {
  isAllocationOutflow,
  isNeutralCategory,
  isRealIncomeTransaction,
  isSpendingTransaction,
} from './cashflow';

export function getManualEntriesAsTransactions(manualEntries: ManualEntry[]): Transaction[] {
  return manualEntries.map(entry => ({
    date: parseDate(entry.date),
    dateStr: entry.date,
    amount: entry.amount,
    beneficiary: '',
    details: entry.description,
    type: entry.type,
    category: 'Manual Additions',
    isManual: true,
    manualEntryId: entry.id
  }));
}

function emptyMonthlyStats(): MonthlyStats {
  return {
    income: 0,
    expenses: 0,
    allocated: 0,
    netBalance: 0,
    transactionCount: 0,
    expenseCount: 0,
    incomeCount: 0,
    expenseCategories: {},
    incomeCategories: {},
    expenseTransactions: {},
    incomeTransactions: {}
  };
}

function ensureMonth(monthlyStats: Record<string, MonthlyStats>, month: string): MonthlyStats {
  if (!monthlyStats[month]) {
    monthlyStats[month] = emptyMonthlyStats();
  }
  return monthlyStats[month];
}

export function analyzeData(
  csvTransactions: Transaction[],
  manualEntries: ManualEntry[],
  ignoredTransactionIds: Set<string>
): AnalyzedData {
  // Get manual entries as transactions
  const manualTransactions = getManualEntriesAsTransactions(manualEntries);
  
  // Merge CSV and manual transactions
  const allTransactions = [...csvTransactions, ...manualTransactions];
  
  // Filter out ignored transactions for calculations only
  const nonIgnoredTransactions = allTransactions.filter(t => {
    const id = generateTransactionId(t);
    return !ignoredTransactionIds.has(id);
  });
  
  // Spending and real income exclude savings/investment moves and opening balance.
  const expenses = nonIgnoredTransactions.filter(isSpendingTransaction);
  const income = nonIgnoredTransactions.filter(isRealIncomeTransaction);
  const allocations = nonIgnoredTransactions.filter(isAllocationOutflow);
  
  // Keep all transactions (including ignored) for display purposes
  const allDebits = allTransactions.filter(t => t.type === 'D');
  const allCredits = allTransactions.filter(t => t.type === 'K');
  
  // Calculate totals
  const totalExpenses = expenses.reduce((sum, t) => sum + t.amount, 0);
  const totalIncome = income.reduce((sum, t) => sum + t.amount, 0);
  const totalAllocated = allocations.reduce((sum, t) => sum + t.amount, 0);
  const netBalance = totalIncome - totalExpenses;
  
  // Category breakdown (manual entries are always in "Manual Additions", never "Other")
  // Debit/credit category maps keep Savings, Investments, and Deposits so filters can still target them.
  const expenseByCategory: Record<string, number> = {};
  nonIgnoredTransactions.filter(t => t.type === 'D').forEach(t => {
    // Ensure manual entries are never counted in "Other" - they belong to "Manual Additions"
    if (t.isManual && t.category !== 'Manual Additions') {
      t.category = 'Manual Additions';
    }
    expenseByCategory[t.category] = (expenseByCategory[t.category] || 0) + t.amount;
  });
  
  const incomeByCategory: Record<string, number> = {};
  nonIgnoredTransactions.filter(t => t.type === 'K').forEach(t => {
    // Ensure manual entries are never counted in "Other" - they belong to "Manual Additions"
    if (t.isManual && t.category !== 'Manual Additions') {
      t.category = 'Manual Additions';
    }
    incomeByCategory[t.category] = (incomeByCategory[t.category] || 0) + t.amount;
  });
  
  // Monthly trends
  const monthlyExpenses: Record<string, number> = {};
  const monthlyIncome: Record<string, number> = {};
  const monthlyStats: Record<string, MonthlyStats> = {};
  
  // Process spending for calculations (only non-ignored)
  expenses.forEach(t => {
    const month = formatMonth(t.date);
    monthlyExpenses[month] = (monthlyExpenses[month] || 0) + t.amount;
    const stats = ensureMonth(monthlyStats, month);
    stats.expenses += t.amount;
    stats.expenseCount++;
    stats.transactionCount++;
    
    // Track expenses by category (for calculations)
    if (!stats.expenseCategories[t.category]) {
      stats.expenseCategories[t.category] = 0;
    }
    stats.expenseCategories[t.category] += t.amount;
  });

  allocations.forEach(t => {
    const month = formatMonth(t.date);
    const stats = ensureMonth(monthlyStats, month);
    stats.allocated += t.amount;
    stats.transactionCount++;
    if (!stats.expenseCategories[t.category]) {
      stats.expenseCategories[t.category] = 0;
    }
    stats.expenseCategories[t.category] += t.amount;
  });

  nonIgnoredTransactions.filter(t => isNeutralCategory(t.category)).forEach(t => {
    const month = formatMonth(t.date);
    const stats = ensureMonth(monthlyStats, month);
    stats.transactionCount++;
    const bucket = t.type === 'D' ? stats.expenseCategories : stats.incomeCategories;
    if (!bucket[t.category]) {
      bucket[t.category] = 0;
    }
    bucket[t.category] += t.amount;
  });
  
  // Process all debits (including ignored) for display
  allDebits.forEach(t => {
    const month = formatMonth(t.date);
    const stats = ensureMonth(monthlyStats, month);
    
    // Track expenses by category (for display - includes all transactions)
    if (!stats.expenseTransactions[t.category]) {
      stats.expenseTransactions[t.category] = [];
    }
    stats.expenseTransactions[t.category].push({
      date: t.dateStr,
      beneficiary: t.beneficiary,
      details: t.details,
      amount: t.amount,
      isManual: t.isManual || false,
      manualEntryId: t.manualEntryId || null
    });
  });
  
  // Process income for calculations (only non-ignored)
  income.forEach(t => {
    const month = formatMonth(t.date);
    monthlyIncome[month] = (monthlyIncome[month] || 0) + t.amount;
    const stats = ensureMonth(monthlyStats, month);
    stats.income += t.amount;
    stats.incomeCount++;
    stats.transactionCount++;
    
    // Track income by category (for calculations)
    if (!stats.incomeCategories[t.category]) {
      stats.incomeCategories[t.category] = 0;
    }
    stats.incomeCategories[t.category] += t.amount;
  });
  
  // Process all credits (including ignored) for display
  allCredits.forEach(t => {
    const month = formatMonth(t.date);
    const stats = ensureMonth(monthlyStats, month);
    
    // Track income by category (for display - includes all transactions)
    if (!stats.incomeTransactions[t.category]) {
      stats.incomeTransactions[t.category] = [];
    }
    stats.incomeTransactions[t.category].push({
      date: t.dateStr,
      beneficiary: t.beneficiary,
      details: t.details,
      amount: t.amount,
      isManual: t.isManual || false,
      manualEntryId: t.manualEntryId || null
    });
  });
  
  // Calculate net balance for each month
  Object.keys(monthlyStats).forEach(month => {
    monthlyStats[month].netBalance = monthlyStats[month].income - monthlyStats[month].expenses;
  });
  
  // Top merchants
  const merchantTotals: Record<string, number> = {};
  expenses.forEach(t => {
    const merchant = t.beneficiary || 'Unknown';
    merchantTotals[merchant] = (merchantTotals[merchant] || 0) + t.amount;
  });
  
  const topMerchants = Object.entries(merchantTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .reduce((obj, [merchant, amount]) => {
      obj[merchant] = amount;
      return obj;
    }, {} as Record<string, number>);
  
  return {
    summary: {
      total_expenses: totalExpenses,
      total_income: totalIncome,
      total_allocated: totalAllocated,
      net_balance: netBalance,
      transaction_count: allTransactions.length,
      expense_count: expenses.length,
      income_count: income.length
    },
    expenses_by_category: expenseByCategory,
    income_by_category: incomeByCategory,
    monthly_trends: {
      expenses: monthlyExpenses,
      income: monthlyIncome
    },
    monthly_stats: monthlyStats,
    top_expense_merchants: topMerchants
  };
}
