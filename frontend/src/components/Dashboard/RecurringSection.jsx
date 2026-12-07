import { useState } from 'react';
import styles from './RecurringSection.module.css';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export default function RecurringSection({
  payments = [],
  currentMonth = '',
  categories = { expense: [] },
  onAddRecurring,
  onToggleRecurring,
  onDeleteRecurring
}) {
  const { user } = useAuth();
  const { t, translateCategory } = useLanguage();
  const currency = user?.currency || 'PLN';

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('Loans');
  const [dayOfMonth, setDayOfMonth] = useState('10');
  const [chargeNow, setChargeNow] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const expenseCategories = (categories?.expense || []).map(c => typeof c === 'object' ? c.name : c);
  if (!expenseCategories.includes('Loans')) expenseCategories.unshift('Loans');

  const activeMonthlyTotal = payments
    .filter(p => p.isActive)
    .reduce((acc, p) => acc + Number(p.amount || 0), 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim() || !amount || Number(amount) <= 0) return;

    setSubmitting(true);
    try {
      await onAddRecurring({
        title: title.trim(),
        amount: Number(amount),
        category,
        dayOfMonth: Number(dayOfMonth) || 1,
        chargeNow
      });
      setTitle('');
      setAmount('');
      setCategory('Loans');
      setDayOfMonth('10');
      setChargeNow(true);
      setIsModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (id) => {
    if (window.confirm(t('recurring_delete_confirm'))) {
      onDeleteRecurring(id);
    }
  };

  return (
    <section className={styles.section}>
      <div className={styles.headerRow}>
        <div className={styles.titleLeft}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#f43f5e" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
          <h3 className={styles.title}>{t('recurring_title')}</h3>
          <span className={styles.countBadge}>{payments.length}</span>
          {activeMonthlyTotal > 0 && (
            <span className={styles.totalPill}>
              {t('recurring_monthly_total')}: -{activeMonthlyTotal.toFixed(0)} {currency}
            </span>
          )}
        </div>

        <button
          type="button"
          className={styles.addBtn}
          onClick={() => setIsModalOpen(true)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          <span>{t('recurring_add_btn')}</span>
        </button>
      </div>

      {payments.length === 0 ? (
        <div className={styles.emptyBanner}>
          <span>{t('recurring_empty')}</span>
        </div>
      ) : (
        <div className={styles.grid}>
          {payments.map((item) => {
            const isCharged = item.lastChargedMonth === currentMonth;
            return (
              <div
                key={item.id}
                className={`${styles.card} ${!item.isActive ? styles.cardPaused : ''}`}
              >
                <div className={styles.cardTop}>
                  <div className={styles.nameWrap}>
                    <span className={styles.catBadge}>{translateCategory(item.category)}</span>
                    <span className={styles.itemTitle}>{item.title}</span>
                  </div>

                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.iconBtn}
                      onClick={() => onToggleRecurring(item.id)}
                      title={t('recurring_pause_tooltip')}
                    >
                      {item.isActive ? (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <rect x="6" y="4" width="4" height="16" />
                          <rect x="14" y="4" width="4" height="16" />
                        </svg>
                      ) : (
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <polygon points="5 3 19 12 5 21 5 3" />
                        </svg>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`${styles.iconBtn} ${styles.deleteBtn}`}
                      onClick={() => handleDelete(item.id)}
                      title={t('delete_tx_tooltip')}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className={styles.cardMid}>
                  <span className={styles.amount}>
                    -{Number(item.amount).toFixed(2)} <small>{currency}</small>
                  </span>
                  {!item.isActive ? (
                    <span className={`${styles.statusBadge} ${styles.statusPaused}`}>
                      {t('recurring_status_paused')}
                    </span>
                  ) : isCharged ? (
                    <span className={`${styles.statusBadge} ${styles.statusCharged}`}>
                      {t('recurring_status_charged')}
                    </span>
                  ) : (
                    <span className={`${styles.statusBadge} ${styles.statusScheduled}`}>
                      {t('recurring_status_scheduled')}
                    </span>
                  )}
                </div>

                <div className={styles.cardMeta}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span>
                    {t('recurring_day_prefix')} {item.dayOfMonth}{t('recurring_day_suffix')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal for adding new Fixed Expense / Loan */}
      {isModalOpen && (
        <div className={styles.overlay} onClick={(e) => { if (e.target === e.currentTarget) setIsModalOpen(false); }}>
          <div className={styles.modal}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>{t('recurring_modal_title')}</h3>
              <button type="button" className={styles.closeBtn} onClick={() => setIsModalOpen(false)}>✕</button>
            </div>

            <form className={styles.modalForm} onSubmit={handleCreate}>
              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('recurring_name_label')}</label>
                <input
                  type="text"
                  className={styles.input}
                  placeholder={t('recurring_name_placeholder')}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className={styles.fieldRow}>
                <div className={styles.fieldGroup}>
                  <label className={styles.label}>{t('recurring_amount_label')} ({currency})</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    className={styles.input}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>

                <div className={styles.fieldGroup}>
                  <label className={styles.label}>{t('recurring_day_label')}</label>
                  <input
                    type="number"
                    min="1"
                    max="28"
                    className={styles.input}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.label}>{t('category_label')}</label>
                <select
                  className={styles.input}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateCategory(cat)}
                    </option>
                  ))}
                </select>
              </div>

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={chargeNow}
                  onChange={(e) => setChargeNow(e.target.checked)}
                />
                <span>{t('recurring_charge_now')}</span>
              </label>

              <div className={styles.modalFooter}>
                <button type="button" className={styles.cancelBtn} onClick={() => setIsModalOpen(false)}>
                  {t('btn_cancel')}
                </button>
                <button type="submit" className={styles.submitBtn} disabled={submitting}>
                  {submitting ? '...' : t('recurring_add_btn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
