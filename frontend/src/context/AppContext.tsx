import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';
import { AnalyzedData, ManualEntry, FilterState, Language, Theme, Transaction, CustomCategory } from '../types';
import { analyzeData, getManualEntriesAsTransactions } from '../utils/analyzer';
import { parseCSVRow, generateTransactionId, recategorizeTransactions, formatDateForInput, parseDate } from '../utils/csvParser';
import { resolveTheme } from '../utils/theme';
import { matchesManualEntry, matchesTransaction } from '../utils/filters';
import Papa from 'papaparse';

interface AppContextType {
  // State
  data: AnalyzedData | null;
  originalData: AnalyzedData | null;
  allTransactions: Transaction[] | null;
  visibleTransactions: Transaction[];
  manualEntries: ManualEntry[];
  customCategories: CustomCategory[];
  ignoredTransactions: Set<string>;
  currentLanguage: Language;
  currentTheme: Theme;
  filterState: FilterState;
  isLoading: boolean;
  error: string | null;
  editingManualEntryId: string | null;
  fileName: string | null;
  
  // Actions
  loadCSV: (file: File) => Promise<void>;
  addManualEntry: (entry: Omit<ManualEntry, 'id'>) => void;
  updateManualEntry: (id: string, entry: Omit<ManualEntry, 'id'>) => void;
  deleteManualEntry: (id: string) => void;
  addCustomCategory: (category: Omit<CustomCategory, 'id'>) => void;
  updateCustomCategory: (id: string, category: Omit<CustomCategory, 'id'>) => void;
  deleteCustomCategory: (id: string) => void;
  toggleIgnoreTransaction: (transaction: Transaction) => void;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: Theme) => void;
  updateFilterState: (updates: Partial<FilterState>) => void;
  resetFilters: () => void;
  applyFilters: () => void;
  setEditingManualEntryId: (id: string | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within AppProvider');
  return context;
};

function mergeSelectedCategories(selected: string[], available: string[], previouslyKnown: string[]): string[] {
  const kept = selected.filter(category => available.includes(category) || previouslyKnown.includes(category));
  const added = available.filter(category => !previouslyKnown.includes(category) && !kept.includes(category));
  return [...kept, ...added];
}

function rememberCategories(previouslyKnown: string[], available: string[]): string[] {
  return Array.from(new Set([...previouslyKnown, ...available]));
}

const STORAGE_KEYS = {
  LANGUAGE: 'language',
  THEME: 'theme',
  MANUAL_ENTRIES: 'manualEntries',
  IGNORED_TRANSACTIONS: 'ignoredTransactions',
  CUSTOM_CATEGORIES: 'customCategories',
};

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AnalyzedData | null>(null);
  const [originalData, setOriginalData] = useState<AnalyzedData | null>(null);
  const [allTransactions, setAllTransactions] = useState<Transaction[] | null>(null);
  const [visibleTransactions, setVisibleTransactions] = useState<Transaction[]>([]);
  const rawTransactionsRef = useRef<Transaction[] | null>(null);
  const knownExpenseCategoriesRef = useRef<string[]>([]);
  const knownIncomeCategoriesRef = useRef<string[]>([]);
  const [manualEntries, setManualEntries] = useState<ManualEntry[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.MANUAL_ENTRIES);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return [];
      }
    }
    return [];
  });
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.CUSTOM_CATEGORIES);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return [];
      }
    }
    return [];
  });
  const [ignoredTransactions, setIgnoredTransactions] = useState<Set<string>>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.IGNORED_TRANSACTIONS);
    if (saved) {
      try {
        return new Set(JSON.parse(saved));
      } catch {
        return new Set();
      }
    }
    return new Set();
  });
  const [currentLanguage, setCurrentLanguage] = useState<Language>(() => {
    return (localStorage.getItem(STORAGE_KEYS.LANGUAGE) || 'en') as Language;
  });
  const [currentTheme, setCurrentTheme] = useState<Theme>(() => {
    return resolveTheme(localStorage.getItem(STORAGE_KEYS.THEME));
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingManualEntryId, setEditingManualEntryId] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  
  const [filterState, setFilterState] = useState<FilterState>({
    dateFrom: '',
    dateTo: '',
    filterExpenses: true,
    filterIncome: true,
    amountMin: null,
    amountMax: null,
    selectedExpenseCategories: [],
    selectedIncomeCategories: [],
  });

  // Save manual entries to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MANUAL_ENTRIES, JSON.stringify(manualEntries));
  }, [manualEntries]);

  // Save custom categories to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CUSTOM_CATEGORIES, JSON.stringify(customCategories));
  }, [customCategories]);

  // Save ignored transactions to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.IGNORED_TRANSACTIONS, JSON.stringify(Array.from(ignoredTransactions)));
  }, [ignoredTransactions]);

  // Save language to localStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.LANGUAGE, currentLanguage);
  }, [currentLanguage]);

  // Save theme to localStorage and apply to document
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.THEME, currentTheme);
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, [currentTheme]);

  const loadCSV = useCallback(async (file: File) => {
    setIsLoading(true);
    setError(null);
    setFileName(file.name);
    
    try {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          try {
            const transactions: Transaction[] = [];
            for (const row of results.data as Record<string, string>[]) {
              const transaction = parseCSVRow(row, customCategories);
              if (transaction) {
                transactions.push(transaction);
              }
            }
            
            rawTransactionsRef.current = transactions;
            const recategorizedTransactions = recategorizeTransactions(transactions, customCategories);
            setAllTransactions(recategorizedTransactions);
            const analyzed = analyzeData(recategorizedTransactions, manualEntries, ignoredTransactions);
            setOriginalData(analyzed);
            setData(analyzed);
            
            const dates = [
              ...recategorizedTransactions.map(transaction => transaction.date),
              ...manualEntries.map(entry => parseDate(entry.date)),
            ].sort((a, b) => a.getTime() - b.getTime());

            const expenseKeys = Object.keys(analyzed.expenses_by_category);
            const incomeKeys = Object.keys(analyzed.income_by_category);
            knownExpenseCategoriesRef.current = expenseKeys;
            knownIncomeCategoriesRef.current = incomeKeys;

            setFilterState({
              dateFrom: dates.length > 0 ? formatDateForInput(dates[0]) : '',
              dateTo: dates.length > 0 ? formatDateForInput(dates[dates.length - 1]) : '',
              filterExpenses: true,
              filterIncome: true,
              amountMin: null,
              amountMax: null,
              selectedExpenseCategories: expenseKeys,
              selectedIncomeCategories: incomeKeys,
            });
          } catch (err) {
            console.error('Analysis error:', err);
            setError('errorAnalyzingData');
          } finally {
            setIsLoading(false);
          }
        },
        error: (err) => {
          console.error('Parse error:', err);
          setError('errorParsingCSV');
          setIsLoading(false);
        }
      });
    } catch (err) {
      console.error('Error:', err);
      setError('errorReadingFile');
      setIsLoading(false);
    }
  }, [manualEntries, ignoredTransactions, customCategories]);

  const applyFilters = useCallback(() => {
    if (!allTransactions || !originalData) return;

    const filtered = allTransactions.filter(transaction => matchesTransaction(transaction, filterState));
    const filteredManualEntries = manualEntries.filter(entry => matchesManualEntry(entry, filterState));
    const visible = [
      ...filtered,
      ...getManualEntriesAsTransactions(filteredManualEntries),
    ].sort((a, b) => b.date.getTime() - a.date.getTime());

    setVisibleTransactions(visible);
    setData(analyzeData(filtered, filteredManualEntries, ignoredTransactions));
  }, [allTransactions, originalData, manualEntries, ignoredTransactions, filterState]);

  // Re-categorize transactions when custom categories change
  useEffect(() => {
    if (rawTransactionsRef.current && rawTransactionsRef.current.length > 0) {
      // Re-categorize transactions when custom categories change
      const recategorizedTransactions = recategorizeTransactions(rawTransactionsRef.current, customCategories);
      setAllTransactions(recategorizedTransactions);
      // Immediately update originalData to ensure statistics refresh
      const analyzed = analyzeData(recategorizedTransactions, manualEntries, ignoredTransactions);
      setOriginalData(analyzed);
      const expenseKeys = Object.keys(analyzed.expenses_by_category);
      const incomeKeys = Object.keys(analyzed.income_by_category);
      setFilterState(prev => ({
        ...prev,
        selectedExpenseCategories: mergeSelectedCategories(
          prev.selectedExpenseCategories,
          expenseKeys,
          knownExpenseCategoriesRef.current
        ),
        selectedIncomeCategories: mergeSelectedCategories(
          prev.selectedIncomeCategories,
          incomeKeys,
          knownIncomeCategoriesRef.current
        ),
      }));
      knownExpenseCategoriesRef.current = rememberCategories(knownExpenseCategoriesRef.current, expenseKeys);
      knownIncomeCategoriesRef.current = rememberCategories(knownIncomeCategoriesRef.current, incomeKeys);
    }
  }, [customCategories, manualEntries, ignoredTransactions]);

  // Update originalData when transactions, manual entries, or ignored transactions change
  useEffect(() => {
    if (allTransactions && (!rawTransactionsRef.current || rawTransactionsRef.current.length === 0)) {
      // Only update if we don't have raw transactions (e.g., initial load or manual entries change)
      const analyzed = analyzeData(allTransactions, manualEntries, ignoredTransactions);
      setOriginalData(analyzed);
    }
  }, [allTransactions, manualEntries, ignoredTransactions]);

  // Re-apply filters when dependencies change
  useEffect(() => {
    if (allTransactions && originalData) {
      applyFilters();
    }
  }, [filterState, manualEntries, ignoredTransactions, allTransactions, originalData, applyFilters]);

  const addManualEntry = useCallback((entry: Omit<ManualEntry, 'id'>) => {
    const newEntry: ManualEntry = {
      ...entry,
      id: Date.now().toString(),
    };
    setManualEntries(prev => [...prev, newEntry]);
  }, []);

  const updateManualEntry = useCallback((id: string, entry: Omit<ManualEntry, 'id'>) => {
    setManualEntries(prev => prev.map(e => e.id === id ? { ...entry, id } : e));
    setEditingManualEntryId(null);
  }, []);

  const setEditingManualEntryIdHandler = useCallback((id: string | null) => {
    setEditingManualEntryId(id);
  }, []);

  const deleteManualEntry = useCallback((id: string) => {
    setManualEntries(prev => prev.filter(e => e.id !== id));
  }, []);

  const addCustomCategory = useCallback((category: Omit<CustomCategory, 'id'>) => {
    const newCategory: CustomCategory = {
      ...category,
      id: Date.now().toString(),
    };
    setCustomCategories(prev => [...prev, newCategory]);
  }, []);

  const updateCustomCategory = useCallback((id: string, category: Omit<CustomCategory, 'id'>) => {
    setCustomCategories(prev => prev.map(c => c.id === id ? { ...category, id } : c));
  }, []);

  const deleteCustomCategory = useCallback((id: string) => {
    setCustomCategories(prev => prev.filter(c => c.id !== id));
  }, []);

  const toggleIgnoreTransaction = useCallback((transaction: Transaction) => {
    const id = generateTransactionId(transaction);
    setIgnoredTransactions(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const updateFilterState = useCallback((updates: Partial<FilterState>) => {
    setFilterState(prev => ({ ...prev, ...updates }));
  }, []);

  const resetFilters = useCallback(() => {
    if (!originalData) return;
    knownExpenseCategoriesRef.current = Object.keys(originalData.expenses_by_category);
    knownIncomeCategoriesRef.current = Object.keys(originalData.income_by_category);
    
    // Calculate date range from all data
    const allDates: Date[] = [];
    if (allTransactions) {
      allDates.push(...allTransactions.map(t => t.date));
    }
    manualEntries.forEach(entry => {
      allDates.push(new Date(entry.date));
    });
    
    if (allDates.length > 0) {
      allDates.sort((a, b) => a.getTime() - b.getTime());
      const minDate = allDates[0];
      const maxDate = allDates[allDates.length - 1];
      
      setFilterState({
        dateFrom: formatDateForInput(minDate),
        dateTo: formatDateForInput(maxDate),
        filterExpenses: true,
        filterIncome: true,
        amountMin: null,
        amountMax: null,
        selectedExpenseCategories: Object.keys(originalData.expenses_by_category),
        selectedIncomeCategories: Object.keys(originalData.income_by_category),
      });
    } else {
      setFilterState({
        dateFrom: '',
        dateTo: '',
        filterExpenses: true,
        filterIncome: true,
        amountMin: null,
        amountMax: null,
        selectedExpenseCategories: Object.keys(originalData.expenses_by_category),
        selectedIncomeCategories: Object.keys(originalData.income_by_category),
      });
    }
  }, [originalData, allTransactions, manualEntries]);

  return (
    <AppContext.Provider
      value={{
        data,
        originalData,
        allTransactions,
        visibleTransactions,
        manualEntries,
        customCategories,
        ignoredTransactions,
        currentLanguage,
        currentTheme,
        filterState,
        isLoading,
        error,
        editingManualEntryId,
        fileName,
        loadCSV,
        addManualEntry,
        updateManualEntry,
        deleteManualEntry,
        addCustomCategory,
        updateCustomCategory,
        deleteCustomCategory,
        toggleIgnoreTransaction,
        setLanguage: setCurrentLanguage,
        setTheme: setCurrentTheme,
        updateFilterState,
        resetFilters,
        applyFilters,
        setEditingManualEntryId: setEditingManualEntryIdHandler,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

