import { CsvSource, Transaction } from '../types';
import { generateTransactionId } from './csvParser';

const PAIR_DAY_WINDOW_MS = 24 * 60 * 60 * 1000;

function normalizeText(value: string): string {
  return value
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function transactionText(transaction: Transaction): string {
  return normalizeText(`${transaction.beneficiary} ${transaction.details}`);
}

export function isOpenBankingTopUp(transaction: Transaction): boolean {
  return /^OBA[A-Z0-9]+$/i.test(transaction.details.trim());
}

export function isOpenBankingDeposit(transaction: Transaction): boolean {
  if (transaction.type !== 'K') return false;
  const text = transactionText(transaction);
  return text.includes('OPEN BANKING DEPOSIT')
    || text.includes('OPEN BANKING TOP-UP')
    || text.includes('OPEN BANKING TOP UP');
}

function amountsMatch(left: Transaction, right: Transaction): boolean {
  return left.amount.toFixed(2) === right.amount.toFixed(2);
}

function datesClose(left: Transaction, right: Transaction): boolean {
  return Math.abs(left.date.getTime() - right.date.getTime()) <= PAIR_DAY_WINDOW_MS;
}

function pairScore(outgoing: Transaction, incoming: Transaction): number {
  const dayDiff = Math.abs(outgoing.date.getTime() - incoming.date.getTime()) / PAIR_DAY_WINDOW_MS;
  return (isOpenBankingTopUp(outgoing) ? 0 : 10) + dayDiff;
}

export interface TransferPairInfo {
  otherSourceName: string;
  otherTransactionId: string;
}

export function findInternalTransferPairs(transactions: Transaction[]): Map<string, string> {
  const deposits = transactions.filter(
    transaction => !transaction.isManual && transaction.sourceId && isOpenBankingDeposit(transaction)
  );
  const outgoing = transactions.filter(
    transaction => !transaction.isManual && transaction.sourceId && transaction.type === 'D'
  );

  const usedOutgoing = new Set<string>();
  const pairs = new Map<string, string>();

  const ranked = deposits.flatMap(deposit =>
    outgoing
      .filter(candidate =>
        candidate.sourceId !== deposit.sourceId
        && amountsMatch(candidate, deposit)
        && datesClose(candidate, deposit)
      )
      .map(candidate => ({ deposit, candidate, score: pairScore(candidate, deposit) }))
  ).sort((left, right) => left.score - right.score);

  for (const match of ranked) {
    const depositId = generateTransactionId(match.deposit);
    const outgoingId = generateTransactionId(match.candidate);
    if (pairs.has(depositId) || usedOutgoing.has(outgoingId)) continue;
    pairs.set(depositId, outgoingId);
    pairs.set(outgoingId, depositId);
    usedOutgoing.add(outgoingId);
  }

  return pairs;
}

export function applyInternalTransferPairs(transactions: Transaction[]): Transaction[] {
  const pairs = findInternalTransferPairs(transactions);
  if (pairs.size === 0) return transactions;

  return transactions.map(transaction => {
    if (!pairs.has(generateTransactionId(transaction))) return transaction;
    if (transaction.category === 'Own accounts') return transaction;
    return { ...transaction, category: 'Own accounts' };
  });
}

export function getTransferPairInfo(
  transaction: Transaction,
  allTransactions: Transaction[],
  sources: CsvSource[]
): TransferPairInfo | null {
  if (transaction.isManual || !transaction.sourceId) return null;

  const pairs = findInternalTransferPairs(allTransactions);
  const otherId = pairs.get(generateTransactionId(transaction));
  if (!otherId) return null;

  const other = allTransactions.find(candidate => generateTransactionId(candidate) === otherId);
  if (!other?.sourceId) return null;

  const otherSourceName = sources.find(source => source.id === other.sourceId)?.name
    ?? other.sourceName
    ?? '';

  return {
    otherSourceName,
    otherTransactionId: otherId,
  };
}
