import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode, useRef } from 'react';
import { AnalyzedData, ManualEntry, FilterState, Language, Theme, Transaction, CustomCategory, CsvSource } from '../types';
import { analyzeData, getManualEntriesAsTransactions } from '../utils/analyzer';
import { parseCSVRows, generateTransactionId, recategorizeTransactions, formatDateForInput, parseDate } from '../utils/csvParser';
import { collapseCrossFileDuplicates } from '../utils/duplicates';
import { applyInternalTransferPairs } from '../utils/transferPairs';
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
  sources: CsvSource[];
  splitDuplicateKeys: Set<string>;
  
  // Actions
  loadCSV: (file: File) => Promise<void>;
  loadCSVs: (files: File[]) => Promise<void>;
  removeSource: (sourceId: string) => void;
  splitDuplicate: (key: string) => void;
  collapseDuplicate: (key: string) => void;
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

function parseCsvFile(file: File, customCategories: CustomCategory[]): Promise<Transaction[]> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const transactions: Transaction[] = [];
          for (const row of results.data as Record<string, string>[]) {
            transactions.push(...parseCSVRows(row, customCategories));
          }
          resolve(transactions);
        } catch (err) {
          reject(err);
        }
      },
      error: (err) => {
        reject(err);
      }
    });
  });
}

function collectDates(transactions: Transaction[], manualEntries: ManualEntry[]): Date[] {
  return [
    ...transactions.map(transaction => transaction.date),
    ...manualEntries.map(entry => parseDate(entry.date)),
  ].sort((a, b) => a.getTime() - b.getTime());
}

const STORAGE_KEYS = {
  LANGUAGE: 'language',
  THEME: 'theme',
  MANUAL_ENTRIES: 'manualEntries',
  IGNORED_TRANSACTIONS: 'ignoredTransactions',
  CUSTOM_CATEGORIES: 'customCategories',
};

const EMPTY_FILTER_STATE: FilterState = {
  dateFrom: '',
  dateTo: '',
  filterExpenses: true,
  filterIncome: true,
  amountMin: null,
  amountMax: null,
  selectedExpenseCategories: [],
  selectedIncomeCategories: [],
  selectedSourceIds: [],
};

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AnalyzedData | null>(null);
  const [originalData, setOriginalData] = useState<AnalyzedData | null>(null);
  const [allTransactions, setAllTransactions] = useState<Transaction[] | null>(null);
  const [visibleTransactions, setVisibleTransactions] = useState<Transaction[]>([]);
  const rawTransactionsRef = useRef<Transaction[] | null>(null);
  const sourcesRef = useRef<CsvSource[]>([]);
  const knownExpenseCategoriesRef = useRef<string[]>([]);
  const knownIncomeCategoriesRef = useRef<string[]>([]);
  const [sources, setSources] = useState<CsvSource[]>([]);
  const [splitDuplicateKeys, setSplitDuplicateKeys] = useState<Set<string>>(new Set());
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
  
  const [filterState, setFilterState] = useState<FilterState>(EMPTY_FILTER_STATE);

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

  const applyLoadedTransactions = useCallback((
    transactions: Transaction[],
    nextSources: CsvSource[],
    options: { resetFilters: boolean; addedSourceIds: string[] }
  ) => {
    rawTransactionsRef.current = transactions;
    sourcesRef.current = nextSources;
    setSources(nextSources);

    const recategorizedTransactions = applyInternalTransferPairs(
      recategorizeTransactions(transactions, customCategories)
    );
    setAllTransactions(recategorizedTransactions);

    const collapsed = collapseCrossFileDuplicates(
      recategorizedTransactions,
      nextSources.map(source => source.id),
      splitDuplicateKeys
    );
    const analyzed = analyzeData(collapsed, manualEntries, ignoredTransactions);
    setOriginalData(analyzed);
    setData(analyzed);

    const dates = collectDates(recategorizedTransactions, manualEntries);
    const expenseKeys = Object.keys(analyzed.expenses_by_category);
    const incomeKeys = Object.keys(analyzed.income_by_category);

    if (options.resetFilters) {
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
        selectedSourceIds: nextSources.map(source => source.id),
      });
      return;
    }

    setFilterState(prev => ({
      ...prev,
      dateFrom: dates.length > 0 ? formatDateForInput(dates[0]) : '',
      dateTo: dates.length > 0 ? formatDateForInput(dates[dates.length - 1]) : '',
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
      selectedSourceIds: Array.from(new Set([
        ...prev.selectedSourceIds.filter(sourceId => nextSources.some(source => source.id === sourceId)),
        ...options.addedSourceIds,
      ])),
    }));
    knownExpenseCategoriesRef.current = rememberCategories(knownExpenseCategoriesRef.current, expenseKeys);
    knownIncomeCategoriesRef.current = rememberCategories(knownIncomeCategoriesRef.current, incomeKeys);
  }, [customCategories, ignoredTransactions, manualEntries, splitDuplicateKeys]);

  const loadCSVs = useCallback(async (files: File[]) => {
    const csvFiles = files.filter(file => file.name.toLowerCase().endsWith('.csv'));
    if (csvFiles.length === 0) {
      setError('pleaseSelectFile');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      let nextSources = [...sourcesRef.current];
      let nextTransactions = [...(rawTransactionsRef.current ?? [])];
      const addedSourceIds: string[] = [];
      const hadSources = nextSources.length > 0;

      for (const file of csvFiles) {
        const parsed = await parseCsvFile(file, customCategories);
        const existing = nextSources.find(source => source.name === file.name);
        const sourceId = existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        if (existing) {
          nextTransactions = nextTransactions.filter(transaction => transaction.sourceId !== existing.id);
        } else {
          nextSources = [...nextSources, { id: sourceId, name: file.name }];
          addedSourceIds.push(sourceId);
        }

        nextTransactions.push(
          ...parsed.map(transaction => ({
            ...transaction,
            sourceId,
            sourceName: file.name,
          }))
        );
      }

      applyLoadedTransactions(nextTransactions, nextSources, {
        resetFilters: !hadSources,
        addedSourceIds,
      });
    } catch (err) {
      console.error('Parse error:', err);
      setError('errorParsingCSV');
    } finally {
      setIsLoading(false);
    }
  }, [applyLoadedTransactions, customCategories]);

  const loadCSV = useCallback(async (file: File) => {
    await loadCSVs([file]);
  }, [loadCSVs]);

  const removeSource = useCallback((sourceId: string) => {
    const nextSources = sourcesRef.current.filter(source => source.id !== sourceId);
    const nextTransactions = (rawTransactionsRef.current ?? []).filter(transaction => transaction.sourceId !== sourceId);

    if (nextSources.length === 0) {
      rawTransactionsRef.current = null;
      sourcesRef.current = [];
      setSources([]);
      setAllTransactions(null);
      setOriginalData(null);
      setData(null);
      setVisibleTransactions([]);
      setSplitDuplicateKeys(new Set());
      setFilterState(EMPTY_FILTER_STATE);
      knownExpenseCategoriesRef.current = [];
      knownIncomeCategoriesRef.current = [];
      return;
    }

    applyLoadedTransactions(nextTransactions, nextSources, {
      resetFilters: false,
      addedSourceIds: [],
    });
  }, [applyLoadedTransactions]);

  const splitDuplicate = useCallback((key: string) => {
    setSplitDuplicateKeys(prev => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const collapseDuplicate = useCallback((key: string) => {
    setSplitDuplicateKeys(prev => {
      const next = new Set(prev);
      next.delete(key);
      return next;
    });
  }, []);

  const applyFilters = useCallback(() => {
    if (!allTransactions || !originalData) return;

    const filtered = allTransactions.filter(transaction => matchesTransaction(transaction, filterState));
    const collapsed = collapseCrossFileDuplicates(
      filtered,
      sources.map(source => source.id),
      splitDuplicateKeys
    );
    const filteredManualEntries = manualEntries.filter(entry => matchesManualEntry(entry, filterState));
    const visible = [
      ...collapsed,
      ...getManualEntriesAsTransactions(filteredManualEntries),
    ].sort((a, b) => b.date.getTime() - a.date.getTime());

    setVisibleTransactions(visible);
    setData(analyzeData(collapsed, filteredManualEntries, ignoredTransactions));
  }, [allTransactions, originalData, manualEntries, ignoredTransactions, filterState, sources, splitDuplicateKeys]);

  // Re-categorize transactions when custom categories change
  useEffect(() => {
    if (rawTransactionsRef.current && rawTransactionsRef.current.length > 0) {
      // Re-categorize transactions when custom categories change
      const recategorizedTransactions = applyInternalTransferPairs(
        recategorizeTransactions(rawTransactionsRef.current, customCategories)
      );
      setAllTransactions(recategorizedTransactions);
      // Immediately update originalData to ensure statistics refresh
      const collapsed = collapseCrossFileDuplicates(
        recategorizedTransactions,
        sourcesRef.current.map(source => source.id),
        splitDuplicateKeys
      );
      const analyzed = analyzeData(collapsed, manualEntries, ignoredTransactions);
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
  }, [customCategories, manualEntries, ignoredTransactions, splitDuplicateKeys]);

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
        selectedSourceIds: sources.map(source => source.id),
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
        selectedSourceIds: sources.map(source => source.id),
      });
    }
  }, [originalData, allTransactions, manualEntries, sources]);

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
        sources,
        splitDuplicateKeys,
        loadCSV,
        loadCSVs,
        removeSource,
        splitDuplicate,
        collapseDuplicate,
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
