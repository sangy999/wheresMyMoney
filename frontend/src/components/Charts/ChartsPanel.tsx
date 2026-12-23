import { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { t, translateCategory } from '../../utils/translations';
import Chart from 'chart.js/auto';

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function useChartColors() {
  const { currentTheme } = useApp();
  const [colors, setColors] = useState(() => readChartColors());

  useEffect(() => {
    setColors(readChartColors());
  }, [currentTheme]);

  return colors;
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
    expenseFill: cssVar('--error-bg'),
    income: cssVar('--success'),
    accent: cssVar('--accent-primary'),
    savings: cssVar('--chart-3'),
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

function useNarrowScreen() {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  return narrow;
}

export default function ChartsPanel({ mode = 'full' }: { mode?: 'overview' | 'full' }) {
  const { data, currentLanguage } = useApp();

  if (!data) return null;

  return (
    <div className="charts-panel">
      {mode === 'full' && (
        <h2 className="section-title">{t('chartsGraphs', currentLanguage)}</h2>
      )}
      <div className="charts-content">
        <ChartsContent mode={mode} />
      </div>
    </div>
  );
}

function ChartsContent({ mode }: { mode: 'overview' | 'full' }) {
  const { data } = useApp();

  if (!data) return null;

  return (
    <div className="charts">
      <ExpenseChart />
      <TrendChart />
      {mode === 'full' && (
        <>
          <MerchantChart />
          <SavingsRateChart />
          <CumulativeCashFlowChart />
        </>
      )}
    </div>
  );
}

function ExpenseChart() {
  const { data, currentLanguage } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const narrow = useNarrowScreen();
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current || !data) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = Object.keys(data.expenses_by_category).map(cat => translateCategory(cat, currentLanguage));
    const values = Object.values(data.expenses_by_category);

    chartRef.current = new Chart(canvasRef.current, {
      type: 'pie',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: values.map((_, index) => colors.pie[index % colors.pie.length])
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: narrow ? 'bottom' : 'right', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const label = context.label || '';
                const value = context.parsed || 0;
                const total = context.dataset.data.reduce((a: any, b: any) => a + b, 0);
                const percentage = ((value / total) * 100).toFixed(1);
                return `${label}: €${value.toFixed(2)} (${percentage}%)`;
              }
            }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [data, currentLanguage, narrow, colors]);

  return (
    <div className="chart-container">
      <h3>{t('expensesByCategory', currentLanguage)}</h3>
      <canvas ref={canvasRef} id="expenseChart"></canvas>
    </div>
  );
}

function TrendChart() {
  const { data, currentLanguage } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current || !data) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const months = [...new Set([
      ...Object.keys(data.monthly_trends.expenses),
      ...Object.keys(data.monthly_trends.income)
    ])].sort();

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels: months,
        datasets: [{
          label: t('expenses', currentLanguage),
          data: months.map(m => data.monthly_trends.expenses[m] || 0),
          borderColor: colors.expense,
          backgroundColor: `${colors.expense}22`,
          tension: 0.4,
          fill: true
        }, {
          label: t('income', currentLanguage),
          data: months.map(m => data.monthly_trends.income[m] || 0),
          borderColor: colors.income,
          backgroundColor: `${colors.income}22`,
          tension: 0.4,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const y = context.parsed.y ?? 0;
                return `${context.dataset.label}: €${y.toFixed(2)}`;
              }
            }
          }
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0)
            },
            grid: { color: colors.grid }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [data, currentLanguage, colors]);

  return (
    <div className="chart-container">
      <h3>{t('monthlyTrends', currentLanguage)}</h3>
      <canvas ref={canvasRef} id="trendChart"></canvas>
    </div>
  );
}

function MerchantChart() {
  const { data, currentLanguage } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current || !data) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const labels = Object.keys(data.top_expense_merchants).slice(0, 10);
    const values = Object.values(data.top_expense_merchants).slice(0, 10);

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: t('amountSpent', currentLanguage),
          data: values,
          backgroundColor: colors.accent
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => '€' + (context.parsed.y ?? 0).toFixed(2)
            }
          }
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: true,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0)
            },
            grid: { color: colors.grid }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [data, currentLanguage, colors]);

  return (
    <div className="chart-container">
      <h3>{t('topExpenseMerchants', currentLanguage)}</h3>
      <canvas ref={canvasRef} id="merchantChart"></canvas>
    </div>
  );
}

function SavingsRateChart() {
  const { data, currentLanguage } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current || !data) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const months = Object.keys(data.monthly_stats).sort();
    const savingsRates: (number | null)[] = [];
    const netBalances: number[] = [];

    months.forEach(month => {
      const stats = data.monthly_stats[month];
      const netBalance = stats.income - stats.expenses;
      netBalances.push(netBalance);

      if (stats.income === 0) {
        savingsRates.push(null);
      } else {
        savingsRates.push(((stats.income - stats.expenses) / stats.income) * 100);
      }
    });

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels: months,
        datasets: [{
          label: t('savingsRate', currentLanguage),
          data: savingsRates,
          borderColor: colors.savings,
          backgroundColor: `${colors.savings}22`,
          tension: 0.4,
          fill: true,
          pointRadius: 5,
          pointHoverRadius: 7
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const index = context.dataIndex;
                const value = context.parsed.y;
                const netBalance = netBalances[index];

                if (value === null) return t('noIncomeData', currentLanguage);

                const sign = netBalance >= 0 ? '+' : '';
                return [
                  `${t('savingsRate', currentLanguage)}: ${value.toFixed(1)}%`,
                  `${t('amountSaved', currentLanguage)}: ${sign}€${netBalance.toFixed(2)}`
                ];
              }
            }
          }
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: false,
            ticks: {
              color: colors.text,
              callback: (value) => Number(value).toFixed(0) + '%'
            },
            grid: { color: colors.grid },
            title: {
              display: true,
              text: t('savingsRate', currentLanguage),
              color: colors.text
            }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [data, currentLanguage, colors]);

  return (
    <div className="chart-container">
      <h3>{t('savingsRateOverTime', currentLanguage)}</h3>
      <canvas ref={canvasRef} id="savingsRateChart"></canvas>
    </div>
  );
}

function CumulativeCashFlowChart() {
  const { data, currentLanguage } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current || !data) return;

    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const months = Object.keys(data.monthly_stats).sort();
    let cumulativeTotal = 0;
    const cumulativeFlow: number[] = [];
    const monthlyDifferences: number[] = [];

    months.forEach((month, index) => {
      const stats = data.monthly_stats[month];
      const monthlyNetBalance = stats.income - stats.expenses;
      cumulativeTotal += monthlyNetBalance;
      cumulativeFlow.push(cumulativeTotal);

      if (index === 0) {
        monthlyDifferences.push(monthlyNetBalance);
      } else {
        monthlyDifferences.push(cumulativeFlow[index] - cumulativeFlow[index - 1]);
      }
    });

    chartRef.current = new Chart(canvasRef.current, {
      type: 'line',
      data: {
        labels: months,
        datasets: [{
          label: t('cumulativeCashFlowLabel', currentLanguage),
          data: cumulativeFlow,
          borderColor: colors.flow,
          backgroundColor: `${colors.flow}22`,
          tension: 0.4,
          fill: true,
          pointRadius: 4,
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { position: 'top', labels: { color: colors.text } },
          tooltip: {
            callbacks: {
              label: (context) => {
                const index = context.dataIndex;
                const cumulativeValue = context.parsed.y ?? 0;
                const monthlyDiff = monthlyDifferences[index];

                const cumulativeSign = cumulativeValue >= 0 ? '+' : '';
                const diffSign = monthlyDiff >= 0 ? '+' : '';

                return [
                  `${t('cumulative', currentLanguage)}: ${cumulativeSign}€${cumulativeValue.toFixed(2)}`,
                  `${t('monthlyChange', currentLanguage)}: ${diffSign}€${monthlyDiff.toFixed(2)}`
                ];
              }
            }
          }
        },
        scales: {
          x: axisStyle(colors),
          y: {
            beginAtZero: false,
            ticks: {
              color: colors.text,
              callback: (value) => '€' + Number(value).toFixed(0)
            },
            grid: { color: colors.grid },
            title: {
              display: true,
              text: `${t('cumulativeCashFlowLabel', currentLanguage)} (€)`,
              color: colors.text
            }
          }
        }
      }
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
      }
    };
  }, [data, currentLanguage, colors]);

  return (
    <div className="chart-container">
      <h3>{t('cumulativeCashFlow', currentLanguage)}</h3>
      <canvas ref={canvasRef} id="cumulativeCashFlowChart"></canvas>
    </div>
  );
}
