export interface Transaction {
  date: Date;
  dateStr: string;
  amount: number;
  beneficiary: string;
  details: string;
  type: 'D' | 'K';
  category: string;
  isManual: boolean;
  manualEntryId?: string;
  sourceId?: string;
  sourceName?: string;
  accountIban?: string;
}

export interface CsvSource {
  id: string;
  name: string;
}

export interface ManualEntry {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: 'D' | 'K';
}

export interface CustomCategory {
  id: string;
  name: string;
  keywords: string[];
  type: 'D' | 'K'; // 'D' for expense, 'K' for income
}

export interface MonthlyStats {
  income: number;
  expenses: number;
  allocated: number;
  netBalance: number;
  transactionCount: number;
  expenseCount: number;
  incomeCount: number;
  expenseCategories: Record<string, number>;
  incomeCategories: Record<string, number>;
  expenseTransactions: Record<string, TransactionDisplay[]>;
  incomeTransactions: Record<string, TransactionDisplay[]>;
}

export interface TransactionDisplay {
  date: string;
  beneficiary: string;
  details: string;
  amount: number;
  isManual: boolean;
  manualEntryId: string | null;
}

export interface AnalyzedData {
  summary: {
    total_expenses: number;
    total_income: number;
    total_allocated: number;
    net_balance: number;
    transaction_count: number;
    expense_count: number;
    income_count: number;
  };
  expenses_by_category: Record<string, number>;
  income_by_category: Record<string, number>;
  monthly_trends: {
    expenses: Record<string, number>;
    income: Record<string, number>;
  };
  monthly_stats: Record<string, MonthlyStats>;
  top_expense_merchants: Record<string, number>;
}

export interface FilterState {
  dateFrom: string;
  dateTo: string;
  filterExpenses: boolean;
  filterIncome: boolean;
  amountMin: number | null;
  amountMax: number | null;
  selectedExpenseCategories: string[];
  selectedIncomeCategories: string[];
  selectedSourceIds: string[];
}

export type Language = 'en' | 'lt';
export type Theme = 'light' | 'dark';

export interface Translations {
  [key: string]: string | string[] | Record<string, string>;
}

