import { FilterState, ManualEntry, Transaction } from '../types';
import { parseDate } from './csvParser';

export function matchesDateRange(date: Date, dateFrom: string, dateTo: string): boolean {
  if (dateFrom && date < parseDate(dateFrom)) return false;
  if (dateTo) {
    const end = parseDate(dateTo);
    end.setHours(23, 59, 59, 999);
    if (date > end) return false;
  }
  return true;
}

export function matchesTransaction(transaction: Transaction, filterState: FilterState): boolean {
  if (!matchesDateRange(transaction.date, filterState.dateFrom, filterState.dateTo)) return false;
  if (!filterState.filterExpenses && transaction.type === 'D') return false;
  if (!filterState.filterIncome && transaction.type === 'K') return false;
  if (filterState.amountMin !== null && Math.abs(transaction.amount) < filterState.amountMin) return false;
  if (filterState.amountMax !== null && Math.abs(transaction.amount) > filterState.amountMax) return false;

  if (transaction.type === 'D' && filterState.selectedExpenseCategories.length > 0) {
    if (!filterState.selectedExpenseCategories.includes(transaction.category)) return false;
  }
  if (transaction.type === 'K' && filterState.selectedIncomeCategories.length > 0) {
    if (!filterState.selectedIncomeCategories.includes(transaction.category)) return false;
  }

  if (transaction.sourceId && !filterState.selectedSourceIds.includes(transaction.sourceId)) {
    return false;
  }

  return true;
}

export function matchesManualEntry(entry: ManualEntry, filterState: FilterState): boolean {
  const entryDate = parseDate(entry.date);
  if (!matchesDateRange(entryDate, filterState.dateFrom, filterState.dateTo)) return false;
  if (!filterState.filterExpenses && entry.type === 'D') return false;
  if (!filterState.filterIncome && entry.type === 'K') return false;
  if (filterState.amountMin !== null && Math.abs(entry.amount) < filterState.amountMin) return false;
  if (filterState.amountMax !== null && Math.abs(entry.amount) > filterState.amountMax) return false;

  if (entry.type === 'D' && filterState.selectedExpenseCategories.length > 0) {
    if (!filterState.selectedExpenseCategories.includes('Manual Additions')) return false;
  }
  if (entry.type === 'K' && filterState.selectedIncomeCategories.length > 0) {
    if (!filterState.selectedIncomeCategories.includes('Manual Additions')) return false;
  }

  return true;
}

export function visibleSelectedCategories(selected: string[], available: string[]): string[] {
  return selected.filter(category => available.includes(category));
}

export function isNarrowedDateRange(
  dateFrom: string,
  dateTo: string,
  fullDateFrom: string,
  fullDateTo: string
): boolean {
  if (!dateFrom && !dateTo) return false;
  if (!fullDateFrom && !fullDateTo) return Boolean(dateFrom || dateTo);
  return dateFrom !== fullDateFrom || dateTo !== fullDateTo;
}

export function countActiveFilters(
  filterState: FilterState,
  expenseCategories: string[],
  incomeCategories: string[],
  fullDateFrom = '',
  fullDateTo = '',
  sourceIds: string[] = []
): number {
  let count = 0;
  if (isNarrowedDateRange(filterState.dateFrom, filterState.dateTo, fullDateFrom, fullDateTo)) count += 1;
  if (!filterState.filterExpenses || !filterState.filterIncome) count += 1;
  if (filterState.amountMin !== null || filterState.amountMax !== null) count += 1;

  const selectedExpenses = visibleSelectedCategories(filterState.selectedExpenseCategories, expenseCategories);
  const selectedIncome = visibleSelectedCategories(filterState.selectedIncomeCategories, incomeCategories);

  if (
    expenseCategories.length > 0 &&
    selectedExpenses.length > 0 &&
    selectedExpenses.length < expenseCategories.length
  ) {
    count += 1;
  }
  if (
    incomeCategories.length > 0 &&
    selectedIncome.length > 0 &&
    selectedIncome.length < incomeCategories.length
  ) {
    count += 1;
  }
  if (
    (expenseCategories.length > 0 && selectedExpenses.length === 0) ||
    (incomeCategories.length > 0 && selectedIncome.length === 0)
  ) {
    count += 1;
  }
  if (sourceIds.length > 0) {
    const selectedSources = filterState.selectedSourceIds.filter(sourceId => sourceIds.includes(sourceId));
    if (selectedSources.length !== sourceIds.length) {
      count += 1;
    }
  }
  return count;
}
