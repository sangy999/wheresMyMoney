import { useApp } from '../context/AppContext';
import { categoryHintKey, computeCurrentWealth, isAllocationCategory, isNeutralCategory } from '../utils/cashflow';
import { getManualEntriesAsTransactions } from '../utils/analyzer';
import { collapseCrossFileDuplicates } from '../utils/duplicates';
import { parseDate } from '../utils/csvParser';
import { matchesDateRange } from '../utils/filters';
import { Language, Transaction } from '../types';
import { t, translateCategory, sortCategoriesByOrder, EXPENSE_CATEGORY_ORDER } from '../utils/translations';
import TransactionList from './TransactionList';
import BankIcon from './BankIcon';
import Tooltip from './Tooltip';
import { bankFromAccount } from '../utils/bank';

function formatEuro(amount: number): string {
  return `€${amount.toFixed(2)}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function inclusiveDays(from: Date, to: Date): number {
  const ms = startOfDay(to).getTime() - startOfDay(from).getTime();
  return Math.max(1, Math.round(ms / 86400000) + 1);
}

function monthsTouched(from: Date, to: Date): number {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth()) + 1;
}

function lithuanianPlural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 9 && (mod100 < 12 || mod100 > 19)) return few;
  return many;
}

function periodUnitLabel(count: number, unit: 'days' | 'months', language: Language): string {
  if (language === 'lt') {
    const one = t(unit === 'days' ? 'periodDaysOne' : 'periodMonthsOne', language);
    const few = t(unit === 'days' ? 'periodDaysFew' : 'periodMonthsFew', language).replace('{count}', String(count));
    const many = t(unit === 'days' ? 'periodDaysMany' : 'periodMonthsMany', language).replace('{count}', String(count));
    return lithuanianPlural(count, one, few, many);
  }
  if (count === 1) return t(unit === 'days' ? 'periodDaysOne' : 'periodMonthsOne', language);
  return t(unit === 'days' ? 'periodDaysMany' : 'periodMonthsMany', language).replace('{count}', String(count));
}

function periodBounds(
  dateFrom: string,
  dateTo: string,
  transactions: Transaction[]
): { from: Date; to: Date } | null {
  if (dateFrom && dateTo) {
    return { from: parseDate(dateFrom), to: parseDate(dateTo) };
  }
  if (transactions.length === 0) return null;
  const times = transactions.map(transaction => transaction.date.getTime());
  return { from: new Date(Math.min(...times)), to: new Date(Math.max(...times)) };
}

function formatPeriodLabel(
  dateFrom: string,
  dateTo: string,
  transactions: Transaction[],
  language: Language
): string | null {
  const bounds = periodBounds(dateFrom, dateTo, transactions);
  if (!bounds) return null;
  const days = inclusiveDays(bounds.from, bounds.to);
  const months = monthsTouched(bounds.from, bounds.to);
  if (months >= 2 || days >= 28) {
    return periodUnitLabel(months, 'months', language);
  }
  return periodUnitLabel(days, 'days', language);
}

interface OverviewDashboardProps {
  onShowActivity: () => void;
}

export default function OverviewDashboard({ onShowActivity }: OverviewDashboardProps) {
  const {
    data,
    visibleTransactions,
    currentLanguage,
    updateFilterState,
    allTransactions,
    manualEntries,
    sources,
    splitDuplicateKeys,
    filterState,
  } = useApp();

  if (!data) return null;

  const keptPositive = data.summary.net_balance >= 0;
  const csvPeriodTransactions = (allTransactions ?? []).filter(transaction =>
    matchesDateRange(transaction.date, filterState.dateFrom, filterState.dateTo)
  );
  const periodLabel = formatPeriodLabel(
    '',
    '',
    csvPeriodTransactions.length > 0 ? csvPeriodTransactions : visibleTransactions,
    currentLanguage
  );
  const keptLabel = periodLabel
    ? t(keptPositive ? 'youKeptOverPeriod' : 'youOverspentOverPeriod', currentLanguage).replace('{period}', periodLabel)
    : t(keptPositive ? 'youKept' : 'youOverspent', currentLanguage);
  const wealthTransactions = [
    ...collapseCrossFileDuplicates(
      allTransactions ?? [],
      sources.map(source => source.id),
      splitDuplicateKeys
    ),
    ...getManualEntriesAsTransactions(manualEntries),
  ];
  const wealth = computeCurrentWealth(wealthTransactions);
  const ownedPositive = (wealth.owned ?? 0) >= 0;
  const categories = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) =>
      !isAllocationCategory(category) && !isNeutralCategory(category)
    ),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const setAside = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) => isAllocationCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const neutralMoves = sortCategoriesByOrder(
    Object.entries(data.expenses_by_category).filter(([category]) => isNeutralCategory(category)),
    EXPENSE_CATEGORY_ORDER,
    (item) => item[0]
  );
  const maxSpend = Math.max(...categories.map(([, amount]) => amount as number), 1);
  const recent = visibleTransactions.filter(transaction => transaction.type === 'D').slice(0, 8);

  const focusCategory = (category: string) => {
    updateFilterState({
      filterExpenses: true,
      filterIncome: false,
      selectedExpenseCategories: [category],
    });
    onShowActivity();
  };

  const spendBarHint = (category: string) => {
    const key = categoryHintKey(category);
    return key ? t(key, currentLanguage) : '';
  };

  return (
    <div className="overview">
      <section className="hero-panel">
        <div className="hero-split">
          <div className="hero-side">
            <p className="hero-kicker">
              <Tooltip help text={t('keptHint', currentLanguage)}>{keptLabel}</Tooltip>
            </p>
            <p className={`hero-amount ${keptPositive ? 'positive' : 'negative'}`}>
              {formatEuro(Math.abs(data.summary.net_balance))}
            </p>
            <div className="hero-metrics hero-metrics-period">
              <div>
                <Tooltip help text={t('spentHint', currentLanguage)}>
                  <span className="metric-label">{t('spentShort', currentLanguage)}</span>
                </Tooltip>
                <strong className="negative">{formatEuro(data.summary.total_expenses)}</strong>
              </div>
              <div>
                <Tooltip help text={t('incomeHint', currentLanguage)}>
                  <span className="metric-label">{t('incomeShort', currentLanguage)}</span>
                </Tooltip>
                <strong className="positive">{formatEuro(data.summary.total_income)}</strong>
              </div>
            </div>
          </div>
          <div className="hero-divider" aria-hidden="true" />
          <div className="hero-side">
            <p className="hero-kicker">
              <Tooltip help text={t('ownedHint', currentLanguage)}>{t('currentOwned', currentLanguage)}</Tooltip>
            </p>
            <p className={`hero-amount ${wealth.owned === null ? '' : ownedPositive ? 'positive' : 'negative'}`}>
              {wealth.owned === null ? '—' : formatEuro(wealth.owned)}
            </p>
            <div className="hero-metrics hero-metrics-wealth">
              <div>
                <Tooltip help text={t('setAsideHint', currentLanguage)}>
                  <span className="metric-label">{t('setAsideShort', currentLanguage)}</span>
                </Tooltip>
                <strong>{formatEuro(wealth.setAside)}</strong>
              </div>
              <div>
                <Tooltip help text={t('ownAccountsHint', currentLanguage)}>
                  <span className="metric-label">{t('ownAccountsShort', currentLanguage)}</span>
                </Tooltip>
                <strong>{formatEuro(wealth.ownAccounts)}</strong>
              </div>
              <div>
                <Tooltip help text={t('closingHint', currentLanguage)}>
                  <span className="metric-label">{t('closingBalance', currentLanguage)}</span>
                </Tooltip>
                <strong>{wealth.closing === null ? '—' : formatEuro(wealth.closing)}</strong>
              </div>
            </div>
            {wealth.accounts.length > 0 && (
              <div className="account-wealth">
                <p className="account-wealth-title">{t('accountWealth', currentLanguage)}</p>
                {wealth.accounts.map(account => (
                  <div key={account.key} className="account-wealth-row">
                    <span className="account-wealth-iban">
                      <BankIcon bank={bankFromAccount(account.iban, account.label)} />
                      {account.label}
                    </span>
                    <span>
                      <Tooltip help text={t('closingHint', currentLanguage)}>
                        {t('closingBalance', currentLanguage)}
                      </Tooltip>
                      {' '}
                      <strong>{account.closing === null ? '—' : formatEuro(account.closing)}</strong>
                    </span>
                    <span>
                      <Tooltip help text={t('setAsideHint', currentLanguage)}>
                        {t('setAsideShort', currentLanguage)}
                      </Tooltip>
                      {' '}
                      <strong>{formatEuro(account.setAside)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="overview-grid">
        <div className="panel-card">
          <h2 className="section-title">{t('whereItWent', currentLanguage)}</h2>
          {categories.length === 0 ? (
            <div className="no-transactions">{t('noTransactions', currentLanguage)}</div>
          ) : (
            <div className="spend-bars">
              {categories.map(([category, amount]) => {
                const value = amount as number;
                const width = `${Math.max((value / maxSpend) * 100, 4)}%`;
                const share = data.summary.total_expenses > 0
                  ? ((value / data.summary.total_expenses) * 100).toFixed(0)
                  : '0';
                return (
                  <div key={category}>
                    <Tooltip block text={spendBarHint(category)}>
                      <button
                        type="button"
                        className="spend-bar"
                        onClick={() => focusCategory(category)}
                      >
                        <div className="spend-bar-top">
                          <span>{translateCategory(category, currentLanguage)}</span>
                          <span>€{value.toFixed(2)} · {share}%</span>
                        </div>
                        <div className="spend-bar-track">
                          <div className="spend-bar-fill" style={{ width }} />
                        </div>
                      </button>
                    </Tooltip>
                  </div>
                );
              })}
            </div>
          )}
          {neutralMoves.length > 0 && (
            <div className="set-aside-block">
              <div className="spend-bars">
                {neutralMoves.map(([category, amount]) => {
                  const value = amount as number;
                  return (
                    <div key={category}>
                      <Tooltip block text={spendBarHint(category)}>
                        <button
                          type="button"
                          className="spend-bar"
                          onClick={() => focusCategory(category)}
                        >
                          <div className="spend-bar-top">
                            <span>{translateCategory(category, currentLanguage)}</span>
                            <span>€{value.toFixed(2)}</span>
                          </div>
                        </button>
                      </Tooltip>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {setAside.length > 0 && (
            <div className="set-aside-block">
              <h3 className="section-title">
                <Tooltip help text={t('setAsideHint', currentLanguage)}>{t('setAside', currentLanguage)}</Tooltip>
              </h3>
              <div className="spend-bars">
                {setAside.map(([category, amount]) => {
                  const value = amount as number;
                  return (
                    <div key={category}>
                      <Tooltip block text={spendBarHint(category)}>
                        <button
                          type="button"
                          className="spend-bar"
                          onClick={() => focusCategory(category)}
                        >
                          <div className="spend-bar-top">
                            <span>{translateCategory(category, currentLanguage)}</span>
                            <span>€{value.toFixed(2)}</span>
                          </div>
                        </button>
                      </Tooltip>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="panel-card">
          <div className="panel-card-header">
            <h2 className="section-title">{t('recentActivity', currentLanguage)}</h2>
            <button type="button" className="text-btn" onClick={onShowActivity}>
              {t('seeAllActivity', currentLanguage)}
            </button>
          </div>
          <TransactionList transactions={recent} />
        </div>
      </section>
    </div>
  );
}
