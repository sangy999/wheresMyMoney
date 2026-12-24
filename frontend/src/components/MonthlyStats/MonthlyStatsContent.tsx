import { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { categoryHintKey, isAllocationCategory, isNeutralCategory } from '../../utils/cashflow';
import { t, translateCategory, translations, sortCategoriesByOrder, EXPENSE_CATEGORY_ORDER, INCOME_CATEGORY_ORDER } from '../../utils/translations';
import { Transaction } from '../../types';
import { generateTransactionId } from '../../utils/csvParser';
import Tooltip from '../Tooltip';

export default function MonthlyStatsContent() {
  const { data, currentLanguage } = useApp();

  if (!data) return null;

  const months = Object.keys(data.monthly_stats).sort();
  const maxExpenses = Math.max(...months.map(month => data.monthly_stats[month].expenses), 1);

  const formatMonthName = (monthStr: string) => {
    const [year, month] = monthStr.split('-');
    const monthNum = parseInt(month);
    const monthNumPadded = monthNum.toString().padStart(2, '0');
    const monthNames = translations[currentLanguage].monthNames as string[];
    if (monthNames && Array.isArray(monthNames)) {
      return `${monthNames[monthNum - 1]} (${monthNumPadded}) ${year}`;
    }
    // Fallback to English if current language doesn't have monthNames
    const enMonthNames = translations['en'].monthNames as string[];
    return `${enMonthNames[monthNum - 1]} (${monthNumPadded}) ${year}`;
  };

  return (
    <div className="monthly-stats-section">
      <div className="monthly-stats-grid">
        {months.map((month) => {
          const stats = data.monthly_stats[month];
          return (
            <MonthCard
              key={month}
              month={month}
              stats={stats}
              formatMonthName={formatMonthName}
              maxExpenses={maxExpenses}
            />
          );
        })}
      </div>
    </div>
  );
}

function MonthCard({ month, stats, formatMonthName, maxExpenses }: { month: string; stats: any; formatMonthName: (m: string) => string; maxExpenses: number }) {
  const [isOpen, setIsOpen] = useState(false);
  const { currentLanguage } = useApp();
  const netBalanceClass = stats.netBalance >= 0 ? 'positive' : 'negative';
  const spendWidth = `${Math.max((stats.expenses / maxExpenses) * 100, 4)}%`;

  const expenseCategories = sortCategoriesByOrder(
    Object.entries(stats.expenseCategories || {}).filter(([category]) =>
      !isAllocationCategory(category) && !isNeutralCategory(category)
    ),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const neutralDebitCategories = sortCategoriesByOrder(
    Object.entries(stats.expenseCategories || {}).filter(([category]) => isNeutralCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const setAsideCategories = sortCategoriesByOrder(
    Object.entries(stats.expenseCategories || {}).filter(([category]) => isAllocationCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const incomeCategories = sortCategoriesByOrder(
    Object.entries(stats.incomeCategories || {}).filter(([category]) => !isNeutralCategory(category)),
    INCOME_CATEGORY_ORDER,
    (item) => item[0]
  );
  const neutralCreditCategories = sortCategoriesByOrder(
    Object.entries(stats.incomeCategories || {}).filter(([category]) => isNeutralCategory(category)),
    INCOME_CATEGORY_ORDER,
    (item) => item[0]
  );

  return (
    <div className="month-card">
      <Tooltip block placement="bottom" text={t('monthExpandHint', currentLanguage)}>
        <div className="month-header" onClick={() => setIsOpen(!isOpen)}>
          <div className="month-header-copy">
            <span>{formatMonthName(month)}</span>
            <div className="spend-bar-track">
              <div className="spend-bar-fill" style={{ width: spendWidth }} />
            </div>
          </div>
          <span className="expand-icon">{isOpen ? '▲' : '▼'}</span>
        </div>
      </Tooltip>
      <div className="month-stats-container">
        <div className="month-stat">
          <span className="month-label">{t('income', currentLanguage)}</span>
          <span className="month-value positive">€{stats.income.toFixed(2)}</span>
        </div>
        <div className="month-stat">
          <span className="month-label">{t('expenses', currentLanguage)}</span>
          <span className="month-value negative">€{stats.expenses.toFixed(2)}</span>
        </div>
        <div className="month-stat">
          <Tooltip help text={t('setAsideHint', currentLanguage)}>
            <span className="month-label">{t('setAside', currentLanguage)}</span>
          </Tooltip>
          <span className="month-value">€{(stats.allocated || 0).toFixed(2)}</span>
        </div>
        <div className="month-stat">
          <Tooltip help text={t('netBalanceHint', currentLanguage)}>
            <span className="month-label">{t('netBalance', currentLanguage)}</span>
          </Tooltip>
          <span className={`month-value ${netBalanceClass}`}>€{stats.netBalance.toFixed(2)}</span>
        </div>
        <div className="month-stat">
          <span className="month-label">{t('transactions', currentLanguage)}</span>
          <span className="month-value">{stats.transactionCount}</span>
        </div>
      </div>
      {isOpen && (
        <div className="month-details">
          {expenseCategories.length > 0 && (
            <div className="category-section">
              <h4 className="category-title">{t('expenseCategories', currentLanguage)}</h4>
              {expenseCategories.map(([category, amount]) => (
                <CategoryItem
                  key={category}
                  category={category}
                  amount={amount as number}
                  total={stats.expenses}
                  transactions={stats.expenseTransactions[category] || []}
                  type="expense"
                />
              ))}
            </div>
          )}
          {(neutralDebitCategories.length > 0 || neutralCreditCategories.length > 0) && (
            <div className="category-section">
              {neutralDebitCategories.map(([category, amount]) => (
                <CategoryItem
                  key={category}
                  category={category}
                  amount={amount as number}
                  total={amount as number}
                  transactions={stats.expenseTransactions[category] || []}
                  type="expense"
                />
              ))}
              {neutralCreditCategories.map(([category, amount]) => (
                <CategoryItem
                  key={`${category}-credit`}
                  category={category}
                  amount={amount as number}
                  total={amount as number}
                  transactions={stats.incomeTransactions[category] || []}
                  type="income"
                />
              ))}
            </div>
          )}
          {setAsideCategories.length > 0 && (
            <div className="category-section">
              <h4 className="category-title">
                <Tooltip help text={t('setAsideHint', currentLanguage)}>{t('setAside', currentLanguage)}</Tooltip>
              </h4>
              {setAsideCategories.map(([category, amount]) => (
                <CategoryItem
                  key={category}
                  category={category}
                  amount={amount as number}
                  total={stats.allocated || 0}
                  transactions={stats.expenseTransactions[category] || []}
                  type="expense"
                />
              ))}
            </div>
          )}
          {incomeCategories.length > 0 && (
            <div className="category-section">
              <h4 className="category-title">{t('incomeCategories', currentLanguage)}</h4>
              {incomeCategories.map(([category, amount]) => (
                <CategoryItem
                  key={category}
                  category={category}
                  amount={amount as number}
                  total={stats.income}
                  transactions={stats.incomeTransactions[category] || []}
                  type="income"
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function CategoryItem({ category, amount, total, transactions, type }: any) {
  const [isOpen, setIsOpen] = useState(false);
  const { ignoredTransactions, toggleIgnoreTransaction, currentLanguage } = useApp();
  const percentage = total > 0 ? ((amount / total) * 100).toFixed(1) : '0.0';
  const hintKey = categoryHintKey(category);
  const categoryHint = hintKey ? t(hintKey, currentLanguage) : '';

  return (
    <div className="category-item-wrapper">
      <Tooltip block text={categoryHint}>
        <div className="category-item" onClick={() => setIsOpen(!isOpen)}>
          <span className="category-name">{translateCategory(category, currentLanguage)}</span>
        <span className={`category-amount ${type === 'income' ? 'positive' : ''}`}>
          €{amount.toFixed(2)}
        </span>
        <span className="category-percentage">{percentage}%</span>
        <span className="category-expand-icon">{isOpen ? '▼' : '▶'}</span>
        </div>
      </Tooltip>
      {isOpen && (
        <div className="category-transactions">
          {transactions.length > 0 ? (
            <div className="transactions-list">
              {transactions.map((trans: any, idx: number) => {
                const transObj: Transaction = {
                  date: new Date(trans.date),
                  dateStr: trans.date,
                  amount: trans.amount,
                  beneficiary: trans.beneficiary || '',
                  details: trans.details || '',
                  type: type === 'expense' ? 'D' : 'K',
                  category,
                  isManual: trans.isManual || false,
                  manualEntryId: trans.manualEntryId || null
                };
                const id = generateTransactionId(transObj);
                const isIgnored = ignoredTransactions.has(id);
                return (
                  <TransactionItem
                    key={idx}
                    transaction={trans}
                    type={type}
                    isIgnored={isIgnored}
                    onToggleIgnore={() => toggleIgnoreTransaction(transObj)}
                  />
                );
              })}
            </div>
          ) : (
            <div className="no-transactions">{t('noTransactions', currentLanguage)}</div>
          )}
        </div>
      )}
    </div>
  );
}

function TransactionItem({ transaction, type, isIgnored, onToggleIgnore }: any) {
  const { currentLanguage } = useApp();
  return (
    <div className={`transaction-item ${isIgnored ? 'ignored' : ''}`}>
      <div className="transaction-header">
        <span className="transaction-date">{transaction.date}</span>
        <span className={`transaction-amount ${type === 'income' ? 'positive' : ''}`}>
          €{transaction.amount.toFixed(2)}
        </span>
      </div>
      <div className="transaction-beneficiary">{transaction.beneficiary || 'N/A'}</div>
      <div className="transaction-details">{transaction.details || ''}</div>
      <div className="transaction-actions">
        <Tooltip align="end" text={t(isIgnored ? 'unignoreHint' : 'ignoreHint', currentLanguage)}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleIgnore();
            }}
            className={`ignore-btn ${isIgnored ? 'unignore' : ''}`}
          >
            {isIgnored ? t('unignore', currentLanguage) : t('ignore', currentLanguage)}
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

