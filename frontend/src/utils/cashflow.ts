import { Transaction } from '../types';

const ALLOCATION_CATEGORIES = new Set(['Savings', 'Investments', 'Deposits']);
const NEUTRAL_CATEGORIES = new Set(['Credit card', 'Own accounts']);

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

export interface CurrentWealth {
  closing: number | null;
  setAside: number;
  ownAccounts: number;
  owned: number | null;
}

export function computeCurrentWealth(transactions: Transaction[]): CurrentWealth {
  let opening = 0;
  let hasOpening = false;
  let credits = 0;
  let debits = 0;
  let setAside = 0;
  let ownAccounts = 0;

  for (const transaction of transactions) {
    if (transaction.category === 'Opening Balance') {
      opening += transaction.amount;
      hasOpening = true;
      continue;
    }

    if (transaction.type === 'K') credits += transaction.amount;
    else debits += transaction.amount;

    if (isAllocationCategory(transaction.category)) {
      const parkedReturn = transaction.type === 'K'
        && !(transaction.category === 'Investments' && isDividendIncome(transaction));
      setAside += transaction.type === 'D' ? transaction.amount : parkedReturn ? -transaction.amount : 0;
    }

    if (transaction.category === 'Own accounts') {
      ownAccounts += transaction.type === 'D' ? transaction.amount : -transaction.amount;
    }
  }

  const closing = hasOpening ? opening + credits - debits : null;
  return {
    closing,
    setAside,
    ownAccounts,
    owned: closing === null ? null : closing + setAside + ownAccounts,
  };
}
