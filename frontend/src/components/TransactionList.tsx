import { useApp } from '../context/AppContext';
import { t, translateCategory } from '../utils/translations';
import { Transaction } from '../types';
import { generateTransactionId } from '../utils/csvParser';

interface TransactionListProps {
  transactions: Transaction[];
  emptyLabel?: string;
}

export default function TransactionList({ transactions, emptyLabel }: TransactionListProps) {
  const { ignoredTransactions, toggleIgnoreTransaction, currentLanguage } = useApp();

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

        return (
          <article key={`${id}-${index}`} className={`activity-row ${isIgnored ? 'ignored' : ''}`}>
            <div className="activity-main">
              <div className="activity-title">{title}</div>
              <div className="activity-meta">
                <span>{transaction.dateStr}</span>
                <span>{translateCategory(transaction.category, currentLanguage)}</span>
                {transaction.details && transaction.beneficiary && (
                  <span className="activity-details">{transaction.details}</span>
                )}
              </div>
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
