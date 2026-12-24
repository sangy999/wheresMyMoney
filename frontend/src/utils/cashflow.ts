import { Transaction } from '../types';
import { generateTransactionId } from './csvParser';
import {
  accountKey,
  findMappedAllocationIds,
  findMappedOwnAccountIds,
} from './transferPairs';

const ALLOCATION_CATEGORIES = new Set(['Savings', 'Investments', 'Deposits']);
const NEUTRAL_CATEGORIES = new Set(['Credit card', 'Own accounts']);

export function isAllocationCategory(category: string): boolean {
  return ALLOCATION_CATEGORIES.has(category);
}

export function isNeutralCategory(category: string): boolean {
  return NEUTRAL_CATEGORIES.has(category);
}

export function categoryHintKey(category: string): string | null {
  if (category === 'Transfers') return 'transfersHint';
  if (isNeutralCategory(category)) return 'neutralMoveHint';
  if (isAllocationCategory(category)) return 'allocationHint';
  return null;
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

export interface AccountWealth {
  key: string;
  iban: string | null;
  label: string;
  closing: number | null;
  setAside: number;
}

export interface CurrentWealth {
  closing: number | null;
  setAside: number;
  ownAccounts: number;
  owned: number | null;
  accounts: AccountWealth[];
}

function isParkedAllocationCredit(transaction: Transaction): boolean {
  return transaction.type === 'K'
    && isAllocationCategory(transaction.category)
    && !(transaction.category === 'Investments' && isDividendIncome(transaction));
}

function accountLabel(transactions: Transaction[], key: string): { iban: string | null; label: string } {
  const iban = transactions.find(transaction => transaction.accountIban)?.accountIban ?? null;
  if (iban) return { iban, label: iban };
  const sourceName = transactions.find(transaction => transaction.sourceName)?.sourceName;
  return { iban: null, label: sourceName || key };
}

function isAllocationDestination(
  transactions: Transaction[],
  mappedAllocationIds: Set<string>
): boolean {
  const receivedMapped = transactions.some(transaction =>
    isParkedAllocationCredit(transaction) && mappedAllocationIds.has(generateTransactionId(transaction))
  );
  if (receivedMapped) return true;

  const unpairedDebits = transactions.filter(transaction =>
    isAllocationOutflow(transaction) && !mappedAllocationIds.has(generateTransactionId(transaction))
  );
  const unpairedCredits = transactions.filter(transaction =>
    isParkedAllocationCredit(transaction) && !mappedAllocationIds.has(generateTransactionId(transaction))
  );
  const hasSpending = transactions.some(isSpendingTransaction);
  return unpairedCredits.length > 0 && unpairedDebits.length === 0 && !hasSpending;
}

function accountClosing(transactions: Transaction[], allowMissingOpening: boolean): number | null {
  let opening = 0;
  let hasOpening = false;
  let credits = 0;
  let debits = 0;

  for (const transaction of transactions) {
    if (transaction.category === 'Opening Balance') {
      opening += transaction.amount;
      hasOpening = true;
      continue;
    }
    if (transaction.type === 'K') credits += transaction.amount;
    else debits += transaction.amount;
  }

  if (hasOpening) return opening + credits - debits;
  return allowMissingOpening ? credits - debits : null;
}

function accountSetAside(
  transactions: Transaction[],
  mappedAllocationIds: Set<string>
): number {
  const destination = isAllocationDestination(transactions, mappedAllocationIds);
  let setAside = 0;

  for (const transaction of transactions) {
    const id = generateTransactionId(transaction);
    if (mappedAllocationIds.has(id)) continue;

    if (isAllocationOutflow(transaction)) {
      setAside += transaction.amount;
      continue;
    }

    if (!destination && isParkedAllocationCredit(transaction)) {
      setAside -= transaction.amount;
    }
  }

  return setAside;
}

export function computeCurrentWealth(transactions: Transaction[]): CurrentWealth {
  const csvTransactions = transactions.filter(transaction => !transaction.isManual);
  const manualTransactions = transactions.filter(transaction => transaction.isManual);
  const mappedAllocationIds = findMappedAllocationIds(csvTransactions);
  const mappedOwnAccountIds = findMappedOwnAccountIds(csvTransactions);

  const grouped = new Map<string, Transaction[]>();
  for (const transaction of csvTransactions) {
    const key = accountKey(transaction);
    const group = grouped.get(key) ?? [];
    group.push(transaction);
    grouped.set(key, group);
  }

  const hasOpening = csvTransactions.some(transaction => transaction.category === 'Opening Balance');
  const accounts: AccountWealth[] = Array.from(grouped.entries()).map(([key, group]) => {
    const { iban, label } = accountLabel(group, key);
    return {
      key,
      iban,
      label,
      closing: accountClosing(group, hasOpening),
      setAside: accountSetAside(group, mappedAllocationIds),
    };
  }).sort((left, right) => left.label.localeCompare(right.label));

  let ownAccounts = 0;
  for (const transaction of csvTransactions) {
    if (transaction.category !== 'Own accounts' || transaction.type !== 'D') continue;
    if (mappedOwnAccountIds.has(generateTransactionId(transaction))) continue;
    ownAccounts += transaction.amount;
  }

  let manualNet = 0;
  for (const transaction of manualTransactions) {
    manualNet += transaction.type === 'K' ? transaction.amount : -transaction.amount;
  }

  const closing = hasOpening
    ? accounts.reduce((sum, account) => sum + (account.closing ?? 0), 0) + manualNet
    : null;
  const setAside = accounts.reduce((sum, account) => sum + account.setAside, 0);

  return {
    closing,
    setAside,
    ownAccounts,
    owned: closing === null ? null : closing + setAside + ownAccounts,
    accounts,
  };
}
