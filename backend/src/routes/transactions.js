const express = require('express');
const prisma = require('../lib/prisma');
const authenticateToken = require('../middleware/auth');

const router = express.Router();

// All transaction routes require authentication
router.use(authenticateToken);

// Helper to construct date range query
function buildDateFilter(from, to) {
  const dateFilter = {};
  if (from) {
    const fromDate = new Date(from);
    if (!isNaN(fromDate)) {
      if (from.length === 10) {
        fromDate.setUTCHours(0, 0, 0, 0);
      }
      dateFilter.gte = fromDate;
    }
  }
  if (to) {
    const toDate = new Date(to);
    if (!isNaN(toDate)) {
      // If only date string was passed without time, include full end of day
      if (to.length === 10) {
        toDate.setUTCHours(23, 59, 59, 999);
      }
      dateFilter.lte = toDate;
    }
  }
  return Object.keys(dateFilter).length > 0 ? dateFilter : undefined;
}

// Per-user lock to prevent concurrent Promise.all requests from duplicating backfilled goal transactions
const activeGoalSyncs = new Map();

// Helper to ensure pre-existing goals with currentAmount > 0 are reflected as Savings transactions
async function ensureGoalsSyncedWithTransactions(userId) {
  if (activeGoalSyncs.has(userId)) {
    return activeGoalSyncs.get(userId);
  }

  const syncPromise = (async () => {
    try {
      const goals = await prisma.goal.findMany({ where: { userId } });
      if (goals.length === 0) return;

      const savingsTxs = await prisma.transaction.findMany({
        where: { userId, category: 'Savings' },
        orderBy: { id: 'asc' }
      });

      for (const g of goals) {
        if (g.currentAmount > 0) {
          const matching = savingsTxs.filter(tx => (tx.comment || '').trim() === g.title.trim());
          if (matching.length === 0) {
            await prisma.transaction.create({
              data: {
                userId,
                type: 'expense',
                amount: g.currentAmount,
                category: 'Savings',
                comment: g.title.trim(),
                date: g.createdAt || new Date()
              }
            });
          } else if (matching.length > 1) {
            // Remove any accidental race duplicates that have identical date and amount as the first backfill
            const first = matching[0];
            const firstTime = new Date(first.date).getTime();
            const dupIds = matching
              .slice(1)
              .filter(tx => tx.amount === first.amount && new Date(tx.date).getTime() === firstTime)
              .map(tx => tx.id);
            if (dupIds.length > 0) {
              await prisma.transaction.deleteMany({ where: { id: { in: dupIds } } });
            }
          }
        }
      }
    } catch (e) {
      console.error('Goal sync helper warning:', e.message);
    } finally {
      activeGoalSyncs.delete(userId);
    }
  })();

  activeGoalSyncs.set(userId, syncPromise);
  return syncPromise;
}

// GET /api/transactions - Get transactions for current user with filtering
router.get('/', async (req, res) => {
  try {
    await ensureGoalsSyncedWithTransactions(req.user.id);
    const { type, limit, from, to } = req.query;

    const where = { userId: req.user.id };
    if (type) {
      where.type = type;
    }

    const dateFilter = buildDateFilter(from, to);
    if (dateFilter) {
      where.date = dateFilter;
    }

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { date: 'desc' },
      take: limit ? parseInt(limit) : undefined
    });

    res.json(transactions);
  } catch (error) {
    console.error('Fetch transactions error:', error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// GET /api/transactions/stats - Calculate stats & breakdown for current user with optional date filtering
router.get('/stats', async (req, res) => {
  try {
    await ensureGoalsSyncedWithTransactions(req.user.id);
    const { from, to } = req.query;

    const where = { userId: req.user.id };
    const dateFilter = buildDateFilter(from, to);
    if (dateFilter) {
      where.date = dateFilter;
    }

    const transactions = await prisma.transaction.findMany({
      where
    });

    let totalIncome = 0;
    let totalExpense = 0;
    const categoryBreakdown = {};

    transactions.forEach(t => {
      if (t.type === 'income') {
        totalIncome += t.amount;
      } else if (t.type === 'expense') {
        totalExpense += t.amount;
        categoryBreakdown[t.category] = (categoryBreakdown[t.category] || 0) + t.amount;
      }
    });

    const balance = totalIncome - totalExpense;

    res.json({
      totalIncome,
      totalExpense,
      balance,
      transactionCount: transactions.length,
      categoryBreakdown
    });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ error: 'Failed to calculate stats' });
  }
});

// GET /api/transactions/export/csv - Export transactions to CSV file
router.get('/export/csv', async (req, res) => {
  try {
    const { from, to } = req.query;
    const where = { userId: req.user.id };
    const dateFilter = buildDateFilter(from, to);
    if (dateFilter) where.date = dateFilter;

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { currency: true }
    });
    const currency = user?.currency || 'PLN';

    const transactions = await prisma.transaction.findMany({
      where,
      orderBy: { date: 'desc' }
    });

    // CSV Header with UTF-8 BOM so Excel displays Polish characters correctly
    let csv = '\uFEFF';
    csv += 'ID;Data;Typ;Kategoria;Kwota;Waluta;Komentarz\n';

    transactions.forEach(t => {
      const d = new Date(t.date).toISOString().replace('T', ' ').substring(0, 19);
      const typ = t.type === 'expense' ? 'Wydatek' : 'Przychód';
      const safeComment = (t.comment || '').replace(/"/g, '""');
      csv += `${t.id};"${d}";"${typ}";"${t.category}";${t.amount.toFixed(2)};"${currency}";"${safeComment}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="LifeTrack_Transactions_${new Date().toISOString().substring(0,10)}.csv"`);
    res.send(csv);
  } catch (error) {
    console.error('CSV export error:', error);
    res.status(500).json({ error: 'Failed to export CSV' });
  }
});

// POST /api/transactions - Create new transaction
router.post('/', async (req, res) => {
  try {
    const { type, amount, category, comment, date } = req.body;

    if (!type || amount === undefined || !category) {
      return res.status(400).json({ error: 'Type, amount, and category are required' });
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    const transaction = await prisma.transaction.create({
      data: {
        userId: req.user.id,
        type: type.toLowerCase(),
        amount: numAmount,
        category: category.trim(),
        comment: comment ? comment.trim() : null,
        date: date ? new Date(date) : new Date()
      }
    });

    // If user manually created a Savings transaction, sync with matching Goal (or single active Goal)
    if (category.trim() === 'Savings') {
      const userGoals = await prisma.goal.findMany({ where: { userId: req.user.id } });
      let targetGoal = null;
      if (comment && comment.trim()) {
        targetGoal = userGoals.find(g => g.title.trim().toLowerCase() === comment.trim().toLowerCase());
      }
      if (!targetGoal && userGoals.length === 1) {
        targetGoal = userGoals[0];
      }
      if (targetGoal) {
        const delta = type.toLowerCase() === 'expense' ? numAmount : -numAmount;
        await prisma.goal.update({
          where: { id: targetGoal.id },
          data: { currentAmount: Math.max(0, targetGoal.currentAmount + delta) }
        });
      }
    }

    res.status(201).json({
      message: 'Transaction recorded successfully!',
      data: transaction
    });
  } catch (error) {
    console.error('Create transaction error:', error);
    res.status(500).json({ error: 'Failed to create transaction' });
  }
});

// DELETE /api/transactions/:id - Delete a transaction
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    // Verify ownership
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId: req.user.id }
    });

    if (!transaction) {
      return res.status(404).json({ error: 'Transaction not found or unauthorized' });
    }

    // If this was a Savings transaction linked to a Goal, update the Goal's currentAmount
    if (transaction.category === 'Savings' && transaction.comment) {
      const matchingGoal = await prisma.goal.findFirst({
        where: { userId: req.user.id, title: transaction.comment.trim() }
      });
      if (matchingGoal) {
        const delta = transaction.type === 'expense' ? -transaction.amount : transaction.amount;
        await prisma.goal.update({
          where: { id: matchingGoal.id },
          data: { currentAmount: Math.max(0, matchingGoal.currentAmount + delta) }
        });
      }
    }

    await prisma.transaction.delete({
      where: { id }
    });

    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    console.error('Delete transaction error:', error);
    res.status(500).json({ error: 'Failed to delete transaction' });
  }
});

// PUT /api/transactions/:id - Update an existing transaction
router.put('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      return res.status(400).json({ error: 'Invalid transaction ID' });
    }

    const { type, amount, category, comment, date } = req.body;

    // Verify ownership
    const existing = await prisma.transaction.findFirst({
      where: { id, userId: req.user.id }
    });

    if (!existing) {
      return res.status(404).json({ error: 'Transaction not found or unauthorized' });
    }

    const updateData = {};
    if (type) {
      const normalizedType = type.toLowerCase();
      if (!['income', 'expense'].includes(normalizedType)) {
        return res.status(400).json({ error: 'Type must be "income" or "expense"' });
      }
      updateData.type = normalizedType;
    }

    if (amount !== undefined) {
      const numAmount = parseFloat(amount);
      if (isNaN(numAmount) || numAmount <= 0) {
        return res.status(400).json({ error: 'Amount must be a positive number' });
      }
      updateData.amount = numAmount;
    }

    if (category) {
      updateData.category = category.trim();
    }

    if (comment !== undefined) {
      updateData.comment = comment ? comment.trim() : null;
    }

    if (date) {
      const d = new Date(date);
      if (!isNaN(d)) {
        updateData.date = d;
      }
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: updateData
    });

    // If this transaction is a Savings transaction linked to a Goal, adjust Goal currentAmount
    if (existing.category === 'Savings' && existing.comment && updateData.amount !== undefined) {
      const matchingGoal = await prisma.goal.findFirst({
        where: { userId: req.user.id, title: existing.comment.trim() }
      });
      if (matchingGoal) {
        const diff = updateData.amount - existing.amount;
        const delta = (updateData.type || existing.type) === 'expense' ? diff : -diff;
        await prisma.goal.update({
          where: { id: matchingGoal.id },
          data: { currentAmount: Math.max(0, matchingGoal.currentAmount + delta) }
        });
      }
    }

    res.json({
      message: 'Transaction updated successfully',
      data: updated
    });
  } catch (error) {
    console.error('Update transaction error:', error);
    res.status(500).json({ error: 'Failed to update transaction' });
  }
});

module.exports = router;
