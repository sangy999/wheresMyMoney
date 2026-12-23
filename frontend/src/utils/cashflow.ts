import { Transaction } from '../types';

const ALLOCATION_CATEGORIES = new Set(['Savings', 'Investments', 'Deposits']);
const NEUTRAL_CATEGORIES = new Set(['Credit card']);

export function isAllocationCategory(category: string): boolean {
  return ALLOCATION_CATEGORIES.has(category);
}

export function isNeutralCategory(category: string): boolean {
  return NEUTRAL_CATEGORIES.has(category);
}

function transactionText(transaction: Transaction): string {
  return `${transaction.beneficiary} ${transaction.details}`
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isDividendIncome(transaction: Transaction): boolean {
  return transaction.type === 'K' && transactionText(transaction).includes('DIVIDEND');
}

export function isSpendingTransaction(transaction: Transaction): boolean {
  return transaction.type === 'D'
    && !isAllocationCategory(transaction.category)
    && !isNeutralCategory(transaction.category);
}

export function isAllocationOutflow(transaction: Transaction): boolean {
  return transaction.type === 'D' && isAllocationCategory(transaction.category);
}

export function isRealIncomeTransaction(transaction: Transaction): boolean {
  if (transaction.type !== 'K') return false;
  if (transaction.category === 'Opening Balance') return false;
  if (transaction.category === 'Savings' || transaction.category === 'Deposits') return false;
  if (isNeutralCategory(transaction.category)) return false;
  if (transaction.category === 'Investments') return isDividendIncome(transaction);
  return true;
}
