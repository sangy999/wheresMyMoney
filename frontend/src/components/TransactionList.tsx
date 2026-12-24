import { useApp } from '../context/AppContext';
import { t, translateCategory } from '../utils/translations';
import { Transaction } from '../types';
import { generateTransactionId } from '../utils/csvParser';
import { getDuplicateInfo } from '../utils/duplicates';
import { getTransferPairInfo } from '../utils/transferPairs';

interface TransactionListProps {
  transactions: Transaction[];
  emptyLabel?: string;
}

export default function TransactionList({ transactions, emptyLabel }: TransactionListProps) {
  const {
    ignoredTransactions,
    toggleIgnoreTransaction,
    currentLanguage,
    allTransactions,
    sources,
    splitDuplicateKeys,
    splitDuplicate,
    collapseDuplicate,
  } = useApp();

  if (transactions.length === 0) {
    return <div className="no-transactions">{emptyLabel || t('noTransactions', currentLanguage)}</div>;
  }

  return (
    <div className="activity-list">
      {transactions.map((transaction, index) => {
        const id = generateTransactionId(transaction);
        const isIgnored = ignoredTransactions.has(id);
        const isIncome = transaction.type === 'K';
        const title = transaction.beneficiary || transaction.details || t('manualAdditions', currentLanguage);
        const sourceLabel = transaction.isManual
          ? t('manualSource', currentLanguage)
          : transaction.sourceName;
        const duplicateInfo = allTransactions
          ? getDuplicateInfo(transaction, allTransactions, sources, splitDuplicateKeys)
          : null;
        const pairInfo = allTransactions
          ? getTransferPairInfo(transaction, allTransactions, sources)
          : null;

        return (
          <article key={`${id}-${index}`} className={`activity-row ${isIgnored ? 'ignored' : ''}`}>
            <div className="activity-main">
              <div className="activity-title">{title}</div>
              <div className="activity-meta">
                <span>{transaction.dateStr}</span>
                <span>{translateCategory(transaction.category, currentLanguage)}</span>
                {sourceLabel && <span className="source-tag">{sourceLabel}</span>}
                {transaction.details && transaction.beneficiary && (
                  <span className="activity-details">{transaction.details}</span>
                )}
              </div>
              {pairInfo && (
                <div className="duplicate-meta">
                  <span>
                    {t('mappedWith', currentLanguage)} {pairInfo.otherSourceName}
                  </span>
                </div>
              )}
              {duplicateInfo && (
                <div className="duplicate-meta">
                  <span>
                    {t('alsoIn', currentLanguage)} {duplicateInfo.otherSourceNames.join(', ')}
                  </span>
                  {duplicateInfo.isSplit ? (
                    <button
                      type="button"
                      className="text-btn duplicate-btn"
                      onClick={() => collapseDuplicate(duplicateInfo.key)}
                    >
                      {t('countAsOne', currentLanguage)}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="text-btn duplicate-btn"
                      onClick={() => splitDuplicate(duplicateInfo.key)}
                    >
                      {t('countSeparately', currentLanguage)}
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className={`activity-amount ${isIncome ? 'positive' : 'negative'}`}>
              {isIncome ? '+' : '-'}€{transaction.amount.toFixed(2)}
            </div>
            <button
              type="button"
              className={`ignore-btn ${isIgnored ? 'unignore' : ''}`}
              onClick={() => toggleIgnoreTransaction(transaction)}
            >
              {isIgnored ? t('unignore', currentLanguage) : t('ignore', currentLanguage)}
            </button>
          </article>
        );
      })}
    </div>
  );
}
