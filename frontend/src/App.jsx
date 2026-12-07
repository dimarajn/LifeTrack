import { useState, useEffect, useCallback } from 'react';
import styles from './App.module.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { api } from './api/client';
import Navbar from './components/Navbar/Navbar';
import Sidebar from './components/Navbar/Sidebar';
import AuthModal from './components/Auth/AuthModal';
import PeriodFilter from './components/Dashboard/PeriodFilter';
import SummaryCards from './components/Dashboard/SummaryCards';
import GoalsSection from './components/Dashboard/GoalsSection';
import RecurringSection from './components/Dashboard/RecurringSection';
import TransactionForm from './components/Dashboard/TransactionForm';
import ExpensesChart from './components/Dashboard/ExpensesChart';
import TransactionList from './components/Dashboard/TransactionList';
import CategoryModal from './components/Categories/CategoryModal';
import EditTransactionModal from './components/Dashboard/EditTransactionModal';

function formatLocalYMD(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function calculateDateRange(period, customDates) {
  const now = new Date();
  const todayStr = formatLocalYMD(now);

  if (period === 'day') {
    const day = customDates?.from || todayStr;
    return { from: day, to: day };
  }

  if (period === 'this_week') {
    const dayOfWeek = now.getDay() || 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayOfWeek + 1);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return {
      from: formatLocalYMD(monday),
      to: formatLocalYMD(sunday)
    };
  }

  if (period === 'this_month') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      from: formatLocalYMD(firstDay),
      to: formatLocalYMD(lastDay)
    };
  }

  if (period === 'custom_range') {
    return {
      from: customDates?.from || todayStr,
      to: customDates?.to || todayStr
    };
  }

  return { from: null, to: null };
}

function MainApp() {
  const { user, isAuthenticated, loading: authLoading } = useAuth();
  const { t } = useLanguage();
  const [serverMessage, setServerMessage] = useState('');
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState(null);
  const [categories, setCategories] = useState({ income: [], expense: [] });
  const [goals, setGoals] = useState([]);
  const [recurringPayments, setRecurringPayments] = useState([]);
  const [recurringMonth, setRecurringMonth] = useState('');

  const [selectedPeriod, setSelectedPeriod] = useState('this_month');
  const [activeRange, setActiveRange] = useState(() => calculateDateRange('this_month'));

  const [isNewTxModalOpen, setIsNewTxModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [activeSection, setActiveSection] = useState('overview');

  const handleNavigateSection = (sectionId) => {
    setActiveSection(sectionId);
    if (sectionId === 'overview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const el = document.getElementById(`section-${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  useEffect(() => {
    api.getStatus()
      .then(res => setServerMessage(res.message))
      .catch(() => setServerMessage(t('server_offline')));
  }, [t]);

  const loadDashboardData = useCallback(async (range = activeRange) => {
    if (!isAuthenticated) return;
    try {
      const queryParams = new URLSearchParams();
      if (range.from) queryParams.append('from', range.from);
      if (range.to) queryParams.append('to', range.to);
      const queryString = queryParams.toString();

      const recurringRes = await api.getRecurring();
      setRecurringPayments(recurringRes?.payments || []);
      setRecurringMonth(recurringRes?.currentMonth || '');

      const [txList, statsData, catsData, goalsData] = await Promise.all([
        api.getTransactions(queryString),
        api.getStats(queryString),
        api.getCategories(),
        api.getGoals()
      ]);
      setTransactions(txList);
      setStats(statsData);
      setCategories(catsData);
      setGoals(goalsData);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
  }, [isAuthenticated, activeRange]);

  useEffect(() => {
    loadDashboardData(activeRange);
  }, [loadDashboardData, activeRange]);

  const handleInstantCurrencyConvert = (newCurrency, rate) => {
    if (!rate || rate === 1) return;
    const round2 = (v) => Math.round(Number(v) * rate * 100) / 100;

    setTransactions(prev =>
      prev.map(tx => ({ ...tx, amount: Math.max(0.01, round2(tx.amount)) }))
    );

    setGoals(prev =>
      prev.map(g => ({
        ...g,
        targetAmount: Math.max(0.01, round2(g.targetAmount)),
        currentAmount: round2(g.currentAmount)
      }))
    );

    setRecurringPayments(prev =>
      prev.map(p => ({ ...p, amount: Math.max(0.01, round2(p.amount)) }))
    );

    setStats(prev => {
      if (!prev) return prev;
      const newBreakdown = {};
      if (prev.categoryBreakdown) {
        for (const [k, v] of Object.entries(prev.categoryBreakdown)) {
          newBreakdown[k] = round2(v);
        }
      }
      const totalIncome = round2(prev.totalIncome || 0);
      const totalExpense = round2(prev.totalExpense || 0);
      return {
        ...prev,
        totalIncome,
        totalExpense,
        balance: Math.round((totalIncome - totalExpense) * 100) / 100,
        categoryBreakdown: newBreakdown
      };
    });
  };

  const handlePeriodChange = (period, customDates) => {
    const range = calculateDateRange(period, customDates);
    setSelectedPeriod(period);
    setActiveRange(range);
    loadDashboardData(range);
  };

  const handleAddTransaction = async (newTx) => {
    await api.createTransaction(newTx);
    await loadDashboardData(activeRange);
  };

  const handleDeleteTransaction = async (id) => {
    await api.deleteTransaction(id);
    await loadDashboardData(activeRange);
  };

  const handleEditTransaction = (tx) => {
    setEditingTransaction(tx);
  };

  const handleSaveEdit = async () => {
    await loadDashboardData(activeRange);
  };

  const handleExportCsv = async () => {
    setIsExporting(true);
    try {
      const queryParams = new URLSearchParams();
      if (activeRange.from) queryParams.append('from', activeRange.from);
      if (activeRange.to) queryParams.append('to', activeRange.to);
      await api.downloadCsv(queryParams.toString());
    } catch (err) {
      console.error('Failed to export CSV:', err);
      alert('Nie udało się wyeksportować pliku CSV');
    } finally {
      setIsExporting(false);
    }
  };

  const handleAddCategory = async (newCat) => {
    await api.createCategory(newCat);
    const updatedCategories = await api.getCategories();
    setCategories(updatedCategories);
  };

  const handleDeleteCategory = async (id) => {
    await api.deleteCategory(id);
    const updatedCategories = await api.getCategories();
    setCategories(updatedCategories);
  };

  const handleAddGoal = async (newGoal) => {
    const initialAmt = Number(newGoal.currentAmount) || 0;
    if (initialAmt > 0) {
      setStats(prev => {
        if (!prev) return prev;
        const nextExpense = Math.round(((prev.totalExpense || 0) + initialAmt) * 100) / 100;
        const nextBalance = Math.round(((prev.totalIncome || 0) - nextExpense) * 100) / 100;
        return {
          ...prev,
          totalExpense: nextExpense,
          balance: nextBalance,
          categoryBreakdown: {
            ...(prev.categoryBreakdown || {}),
            Savings: Math.round((((prev.categoryBreakdown || {}).Savings || 0) + initialAmt) * 100) / 100
          }
        };
      });
    }
    await api.createGoal(newGoal);
    await loadDashboardData(activeRange);
  };

  const handleDepositGoal = async (id, amount) => {
    const numAmt = Number(amount) || 0;
    if (numAmt !== 0) {
      setGoals(prev =>
        prev.map(g => g.id === id ? { ...g, currentAmount: Math.max(0, g.currentAmount + numAmt) } : g)
      );
      setStats(prev => {
        if (!prev) return prev;
        const nextExpense = Math.max(0, Math.round(((prev.totalExpense || 0) + numAmt) * 100) / 100);
        const nextBalance = Math.round(((prev.totalIncome || 0) - nextExpense) * 100) / 100;
        return {
          ...prev,
          totalExpense: nextExpense,
          balance: nextBalance,
          categoryBreakdown: {
            ...(prev.categoryBreakdown || {}),
            Savings: Math.max(0, Math.round((((prev.categoryBreakdown || {}).Savings || 0) + numAmt) * 100) / 100)
          }
        };
      });
    }
    await api.depositGoal(id, amount);
    await loadDashboardData(activeRange);
  };

  const handleDeleteGoal = async (id) => {
    await api.deleteGoal(id);
    await loadDashboardData(activeRange);
  };

  const handleAddRecurring = async (item) => {
    await api.createRecurring(item);
    await loadDashboardData(activeRange);
  };

  const handleToggleRecurring = async (id) => {
    await api.toggleRecurring(id);
    await loadDashboardData(activeRange);
  };

  const handleDeleteRecurring = async (id) => {
    await api.deleteRecurring(id);
    await loadDashboardData(activeRange);
  };

  if (authLoading) {
    return <div className={styles.loadingSpinner}>{t('loading_app')}</div>;
  }

  if (!isAuthenticated) {
    return (
      <div className={styles.authShell}>
        <Navbar
          serverMessage={serverMessage}
          onOpenCategories={() => setIsCategoryModalOpen(true)}
          onExportCsv={handleExportCsv}
          isExporting={isExporting}
          onInstantConvert={handleInstantCurrencyConvert}
        />
        <AuthModal />
      </div>
    );
  }

  return (
    <div className={styles.appShell}>
      <Sidebar
        activeSection={activeSection}
        onNavigate={handleNavigateSection}
        onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
        onOpenCategories={() => setIsCategoryModalOpen(true)}
        onExportCsv={handleExportCsv}
        isExporting={isExporting}
      />

      <main className={styles.mainContent}>
        <Navbar
          serverMessage={serverMessage}
          onOpenCategories={() => setIsCategoryModalOpen(true)}
          onExportCsv={handleExportCsv}
          isExporting={isExporting}
          onInstantConvert={handleInstantCurrencyConvert}
        />

        <div id="section-overview" className={styles.sectionAnchor}>
          <PeriodFilter
            selectedPeriod={selectedPeriod}
            onSelectPeriod={handlePeriodChange}
            onOpenNewTransaction={() => setIsNewTxModalOpen(true)}
          />

          <SummaryCards stats={stats} />
        </div>

        <div id="section-goals" className={styles.sectionAnchor}>
          <GoalsSection
            goals={goals}
            onAddGoal={handleAddGoal}
            onDepositGoal={handleDepositGoal}
            onDeleteGoal={handleDeleteGoal}
          />

          <RecurringSection
            payments={recurringPayments}
            currentMonth={recurringMonth}
            categories={categories}
            onAddRecurring={handleAddRecurring}
            onToggleRecurring={handleToggleRecurring}
            onDeleteRecurring={handleDeleteRecurring}
          />
        </div>

        <div className={styles.dashboardGrid}>
          <div id="section-analytics" className={styles.analyticsCol}>
            <ExpensesChart
              categoryBreakdown={stats?.categoryBreakdown}
              categories={categories}
              stats={stats}
            />
          </div>
          <div id="section-operations" className={styles.operationsCol}>
            <TransactionList
              transactions={transactions}
              categories={categories}
              onDeleteTransaction={handleDeleteTransaction}
              onEditTransaction={handleEditTransaction}
            />
          </div>
        </div>

        <TransactionForm
          isOpen={isNewTxModalOpen}
          onClose={() => setIsNewTxModalOpen(false)}
          categories={categories}
          onAddTransaction={handleAddTransaction}
          onOpenCategories={() => setIsCategoryModalOpen(true)}
        />

        <CategoryModal
          isOpen={isCategoryModalOpen}
          onClose={() => setIsCategoryModalOpen(false)}
          categories={categories}
          onAddCategory={handleAddCategory}
          onDeleteCategory={handleDeleteCategory}
        />

        <EditTransactionModal
          transaction={editingTransaction}
          isOpen={!!editingTransaction}
          onClose={() => setEditingTransaction(null)}
          categories={categories}
          onSave={handleSaveEdit}
        />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <MainApp />
      </AuthProvider>
    </LanguageProvider>
  );
}
