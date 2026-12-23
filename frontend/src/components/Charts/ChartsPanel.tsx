import { useEffect, useMemo, useRef } from 'react';
import Chart from 'chart.js/auto';
import type { ChartEvent, ActiveElement } from 'chart.js';
import { useApp } from '../../context/AppContext';
import { t, translateCategory } from '../../utils/translations';
import {
  activeTransactions,
  categoryColorMap,
  categoryMonthSeries,
  clampMonthRange,
  formatMonthLabel,
  monthlyFlows,
  topMerchants,
} from '../../utils/chartData';
import { isSpendingTransaction } from '../../utils/cashflow';

interface ChartsPanelProps {
  onShowActivity: () => void;
  onActivityQuery: (query: string) => void;
}

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function readChartColors() {
  return {
    pie: [
      cssVar('--chart-1'),
      cssVar('--chart-2'),
      cssVar('--chart-3'),
      cssVar('--chart-4'),
      cssVar('--chart-5'),
      cssVar('--chart-6'),
      cssVar('--chart-7'),
      cssVar('--chart-8'),
    ],
    expense: cssVar('--error'),
    income: cssVar('--success'),
    accent: cssVar('--accent-primary'),
    flow: cssVar('--chart-5'),
    text: cssVar('--text-secondary'),
    grid: cssVar('--border-color'),
  };
}

function axisStyle(colors: ReturnType<typeof readChartColors>) {
  return {
    ticks: { color: colors.text },
    grid: { color: colors.grid },
  };
}

function euro(value: number): string {
  return `€${value.toFixed(2)}`;
}

function signedEuro(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${euro(value)}`;
}

function pointerOnHover(event: ChartEvent, elements: ActiveElement[]) {
  const canvas = event.native?.target;
  if (canvas instanceof HTMLCanvasElement) {
    canvas.style.cursor = elements.length ? 'pointer' : 'default';
  }
}

export default function ChartsPanel({ onShowActivity, onActivityQuery }: ChartsPanelProps) {
  const { data, currentLanguage } = useApp();

  if (!data) return null;

  return (
    <div className="charts-panel">
      <h2 className="section-title">{t('chartsGraphs', currentLanguage)}</h2>
      <div className="charts-content">
        <ChartsContent onShowActivity={onShowActivity} onActivityQuery={onActivityQuery} />
      </div>
    </div>
  );
}

function ChartsContent({ onShowActivity, onActivityQuery }: ChartsPanelProps) {
  const {
    visibleTransactions,
    ignoredTransactions,
    filterState,
    currentLanguage,
  } = useApp();

  const transactions = useMemo(
    () => activeTransactions(visibleTransactions, ignoredTransactions),
    [visibleTransactions, ignoredTransactions]
  );
  const flows = useMemo(
    () => monthlyFlows(transactions, filterState.dateFrom, filterState.dateTo),
    [transactions, filterState.dateFrom, filterState.dateTo]
  );
  const hasExpenses = transactions.some(isSpendingTransaction);
  const hasIncomplete = flows.some(flow => flow.incomplete);

  if (flows.length === 0) {
    return <div className="no-transactions">{t('noChartData', currentLanguage)}</div>;
  }

  return (
    <div className="charts">
      <p className="chart-hint">{t('chartClickHint', currentLanguage)}</p>
      {hasIncomplete && (
        <p className="chart-note">{t('incompleteMonthNote', currentLanguage)}</p>
      )}
      <MonthlyCompareChart
        flows={flows}
        onShowActivity={onShowActivity}
        onActivityQuery={onActivityQuery}
      />
      {hasExpenses ? (
        <CategoryOverTimeChart
          transactions={transactions}
          flows={flows}
          onShowActivity={onShowActivity}
          onActivityQuery={onActivityQuery}
        />
      ) : (
        <div className="chart-container chart-wide">
          <h3>{t('expensesByCategoryOverTime', currentLanguage)}</h3>
          <div className="no-transactions">{t('noChartExpenses', currentLanguage)}</div>
        </div>
      )}
      <NetByMonthChart
        flows={flows}
        onShowActivity={onShowActivity}
        onActivityQuery={onActivityQuery}
      />
      {hasExpenses ? (
        <MerchantChart
          transactions={transactions}
          onShowActivity={onShowActivity}
          onActivityQuery={onActivityQuery}
        />
      ) : (
        <div className="chart-container">
          <h3>{t('topExpenseMerchants', currentLanguage)}</h3>
          <div className="no-transactions">{t('noChartExpenses', currentLanguage)}</div>
        </div>
      )}
    </div>
  );
}

function useMonthDrillDown(
  onShowActivity: () => void,
  onActivityQuery: (query: string) => void
) {
  const { filterState, updateFilterState } = useApp();

  return (month: string, extras?: { categories?: string[]; expensesOnly?: boolean }) => {
    const range = clampMonthRange(month, filterState.dateFrom, filterState.dateTo);
    updateFilterState({
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
      ...(extras?.expensesOnly
        ? { filterExpenses: true, filterIncome: false }
        : {}),
      ...(extras?.categories
        ? { selectedExpenseCategories: extras.categories }
        : {}),
    });
    onActivityQuery('');
    onShowActivity();
  };
}

function MonthlyCompareChart({
  flows,
  onShowActivity,
  onActivityQuery,
}: {
  flows: ReturnType<typeof monthlyFlows>;
  onShowActivity: () => void;
  onActivityQuery: (query: string) => void;
}) {
  const { currentLanguage, currentTheme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const drillMonth = useMonthDrillDown(onShowActivity, onActivityQuery);
  const drillRef = useRef(drillMonth);
  drillRef.current = drillMonth;

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const colors = readChartColors();
    const labels = flows.map(flow => formatMonthLabel(flow.month, currentLanguage, flow.incomplete));

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: t('income', currentLanguage),
            data: flows.map(flow => flow.income),
            backgroundColor: colors.income,
          },
          {
            label: t('expenses', currentLanguage),
            data: flows.map(flow => flow.expenses),
            backgroundColor: colors.expense,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onHover: pointerOnHover,
        onClick: (_event, elements) => {
          if (!elements.length) return;
          drillRef.current(flows[elements[0].index].month);
        },
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              afterBody: (items) => {
                const index = items[0]?.dataIndex ?? 0;
                const flow = flows[index];
                const lines = [`${t('netBalance', currentLanguage).replace(':', '')}: ${signedEuro(flow.net)}`];
                if (index > 0) {
                  const prev = flows[index - 1];
                  lines.push(`${t('vsPreviousMonth', currentLanguage)}: ${signedEuro(flow.expenses - prev.expenses)}`);
                }
                if (flow.incomplete) {
                  lines.push(t('incompleteMonth', currentLanguage));
                }
                return lines;
              },
              label: (context) => `${context.dataset.label}: ${euro(context.parsed.y ?? 0)}`,
            },
          },
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0),
            },
            grid: { color: colors.grid },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [flows, currentLanguage, currentTheme]);

  return (
    <div className="chart-container chart-wide">
      <h3>{t('monthlyTrends', currentLanguage)}</h3>
      <div className="chart-canvas-wrap">
        <canvas ref={canvasRef} id="trendChart"></canvas>
      </div>
    </div>
  );
}

function CategoryOverTimeChart({
  transactions,
  flows,
  onShowActivity,
  onActivityQuery,
}: {
  transactions: ReturnType<typeof activeTransactions>;
  flows: ReturnType<typeof monthlyFlows>;
  onShowActivity: () => void;
  onActivityQuery: (query: string) => void;
}) {
  const { currentLanguage, currentTheme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const drillMonth = useMonthDrillDown(onShowActivity, onActivityQuery);
  const drillRef = useRef(drillMonth);
  drillRef.current = drillMonth;
  const series = useMemo(() => categoryMonthSeries(transactions), [transactions]);

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const colors = readChartColors();
    const months = flows.map(flow => flow.month);
    const labels = flows.map(flow => formatMonthLabel(flow.month, currentLanguage, flow.incomplete));
    const colorMap = categoryColorMap(series.categories, colors.pie.length);

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: series.categories.map(category => ({
          label: translateCategory(category, currentLanguage),
          data: months.map(month => {
            const values = series.valuesByMonth[month];
            const index = series.categories.indexOf(category);
            return values ? values[index] : 0;
          }),
          backgroundColor: colors.pie[colorMap[category] ?? 0],
          stack: 'expenses',
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onHover: pointerOnHover,
        onClick: (_event, elements) => {
          if (!elements.length) return;
          const element = elements[0];
          const month = months[element.index];
          const category = series.categories[element.datasetIndex];
          drillRef.current(month, {
            categories: series.members[category] || [category],
            expensesOnly: true,
          });
        },
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => `${context.dataset.label}: ${euro(context.parsed.y ?? 0)}`,
            },
          },
        },
        scales: {
          x: { ...axisStyle(colors), stacked: true },
          y: {
            stacked: true,
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0),
            },
            grid: { color: colors.grid },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [flows, series, currentLanguage, currentTheme]);

  return (
    <div className="chart-container chart-wide">
      <h3>{t('expensesByCategoryOverTime', currentLanguage)}</h3>
      <div className="chart-canvas-wrap chart-canvas-tall">
        <canvas ref={canvasRef} id="categoryOverTimeChart"></canvas>
      </div>
    </div>
  );
}

function NetByMonthChart({
  flows,
  onShowActivity,
  onActivityQuery,
}: {
  flows: ReturnType<typeof monthlyFlows>;
  onShowActivity: () => void;
  onActivityQuery: (query: string) => void;
}) {
  const { currentLanguage, currentTheme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const drillMonth = useMonthDrillDown(onShowActivity, onActivityQuery);
  const drillRef = useRef(drillMonth);
  drillRef.current = drillMonth;

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const colors = readChartColors();
    const labels = flows.map(flow => formatMonthLabel(flow.month, currentLanguage, flow.incomplete));
    let running = 0;
    const cumulative = flows.map(flow => {
      running += flow.net;
      return running;
    });

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            type: 'bar',
            label: t('netByMonth', currentLanguage),
            data: flows.map(flow => flow.net),
            backgroundColor: flows.map(flow => (flow.net >= 0 ? colors.income : colors.expense)),
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: t('fileNet', currentLanguage),
            data: cumulative,
            borderColor: colors.flow,
            backgroundColor: colors.flow,
            tension: 0,
            pointRadius: 3,
            yAxisID: 'y1',
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onHover: pointerOnHover,
        onClick: (_event, elements) => {
          if (!elements.length) return;
          drillRef.current(flows[elements[0].index].month);
        },
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const value = context.parsed.y ?? 0;
                return `${context.dataset.label}: ${signedEuro(value)}`;
              },
              afterBody: (items) => {
                const index = items[0]?.dataIndex ?? 0;
                return flows[index].incomplete ? [t('incompleteMonth', currentLanguage)] : [];
              },
            },
          },
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0),
            },
            grid: { color: colors.grid },
            title: {
              display: true,
              text: t('netByMonth', currentLanguage),
              color: colors.text,
            },
          },
          y1: {
            beginAtZero: false,
            position: 'right',
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0),
            },
            grid: { drawOnChartArea: false },
            title: {
              display: true,
              text: t('fileNet', currentLanguage),
              color: colors.text,
            },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [flows, currentLanguage, currentTheme]);

  return (
    <div className="chart-container chart-wide">
      <h3>{t('netByMonth', currentLanguage)}</h3>
      <p className="chart-note">{t('fileNetNote', currentLanguage)}</p>
      <div className="chart-canvas-wrap">
        <canvas ref={canvasRef} id="netByMonthChart"></canvas>
      </div>
    </div>
  );
}

function MerchantChart({
  transactions,
  onShowActivity,
  onActivityQuery,
}: {
  transactions: ReturnType<typeof activeTransactions>;
  onShowActivity: () => void;
  onActivityQuery: (query: string) => void;
}) {
  const { currentLanguage, currentTheme } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const merchants = useMemo(() => topMerchants(transactions), [transactions]);
  const showActivityRef = useRef(onShowActivity);
  const queryRef = useRef(onActivityQuery);
  showActivityRef.current = onShowActivity;
  queryRef.current = onActivityQuery;

  useEffect(() => {
    if (!canvasRef.current) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    if (merchants.length === 0) return;

    const colors = readChartColors();

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels: merchants.map(merchant => merchant.merchant),
        datasets: [{
          label: t('amountSpent', currentLanguage),
          data: merchants.map(merchant => merchant.total),
          backgroundColor: colors.accent,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        onHover: pointerOnHover,
        onClick: (_event, elements) => {
          if (!elements.length) return;
          const merchant = merchants[elements[0].index];
          queryRef.current(merchant.merchant);
          showActivityRef.current();
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => merchants[items[0]?.dataIndex ?? 0]?.merchant || '',
              label: (context) => {
                const merchant = merchants[context.dataIndex];
                return [
                  `${t('amountSpent', currentLanguage)}: ${euro(merchant.total)}`,
                  `${merchant.visits} ${t('visits', currentLanguage)}`,
                  `${t('avgTicket', currentLanguage)}: ${euro(merchant.average)}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0),
            },
            grid: { color: colors.grid },
          },
          y: {
            ticks: {
              color: colors.text,
              autoSkip: false,
              callback: function(value) {
                const label = this.getLabelForValue(Number(value));
                return label.length > 28 ? `${label.slice(0, 27)}…` : label;
              },
            },
            grid: { color: colors.grid },
          },
        },
      },
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [merchants, currentLanguage, currentTheme]);

  const wrapHeight = Math.max(280, merchants.length * 36 + 48);

  return (
    <div className="chart-container chart-wide">
      <h3>{t('topExpenseMerchants', currentLanguage)}</h3>
      {merchants.length === 0 ? (
        <div className="no-transactions">{t('noChartExpenses', currentLanguage)}</div>
      ) : (
        <div className="chart-canvas-wrap" style={{ height: wrapHeight }}>
          <canvas ref={canvasRef} id="merchantChart"></canvas>
        </div>
      )}
    </div>
  );
}
