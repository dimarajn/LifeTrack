const express = require('express');
const prisma = require('../lib/prisma');
const authenticateToken = require('../middleware/auth');

const router = express.Router();
router.use(authenticateToken);

// Per-user lock to avoid concurrent double-charging on simultaneous dashboard requests
const activeRecurringLocks = new Map();

function getCurrentMonthInfo() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  return {
    year: y,
    month: m,
    day: now.getDate(),
    monthKey: `${y}-${String(m).padStart(2, '0')}`
  };
}

async function processDueRecurringPayments(userId) {
  if (activeRecurringLocks.has(userId)) {
    return activeRecurringLocks.get(userId);
  }

  const run = (async () => {
    let chargedCount = 0;
    try {
      const { year, month, day, monthKey } = getCurrentMonthInfo();
      const dueItems = await prisma.recurringPayment.findMany({
        where: {
          userId,
          isActive: true,
          dayOfMonth: { lte: day },
          OR: [
            { lastChargedMonth: null },
            { lastChargedMonth: { not: monthKey } }
          ]
        }
      });

      for (const item of dueItems) {
        const chargeDate = new Date(year, month - 1, Math.min(item.dayOfMonth, 28), 9, 0, 0);
        await prisma.$transaction([
          prisma.transaction.create({
            data: {
              userId,
              type: 'expense',
              amount: item.amount,
              category: item.category || 'Loans',
              comment: `${item.title} (auto)`,
              date: chargeDate
            }
          }),
          prisma.recurringPayment.update({
            where: { id: item.id },
            data: { lastChargedMonth: monthKey }
          })
        ]);
        chargedCount++;
      }
    } catch (err) {
      console.error('Process recurring payments error:', err);
    } finally {
      activeRecurringLocks.delete(userId);
    }
    return chargedCount;
  })();

  activeRecurringLocks.set(userId, run);
  return run;
}

// GET /api/recurring - Auto-process due payments for current month and return full list
router.get('/', async (req, res) => {
  try {
    const chargedCount = await processDueRecurringPayments(req.user.id);
    const { monthKey } = getCurrentMonthInfo();
    const payments = await prisma.recurringPayment.findMany({
      where: { userId: req.user.id },
      orderBy: [{ dayOfMonth: 'asc' }, { createdAt: 'desc' }]
    });

    res.json({
      payments,
      chargedCount,
      currentMonth: monthKey
    });
  } catch (error) {
    console.error('Fetch recurring payments error:', error);
    res.status(500).json({ error: 'Failed to fetch recurring payments' });
  }
});

// POST /api/recurring - Create a new recurring credit/fixed expense (charges immediately if due this month)
router.post('/', async (req, res) => {
  try {
    const { title, amount, category, dayOfMonth, chargeNow } = req.body;

    if (!title || amount === undefined) {
      return res.status(400).json({ error: 'Title and amount are required' });
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive number' });
    }

    const parsedDay = Math.min(28, Math.max(1, parseInt(dayOfMonth, 10) || 1));
    const trimmedTitle = title.trim();
    const chosenCat = (category || 'Loans').trim();
    const { year, month, day, monthKey } = getCurrentMonthInfo();

    const shouldChargeThisMonth = Boolean(chargeNow) || parsedDay <= day;

    const payment = await prisma.recurringPayment.create({
      data: {
        userId: req.user.id,
        title: trimmedTitle,
        amount: numAmount,
        category: chosenCat,
        dayOfMonth: parsedDay,
        lastChargedMonth: shouldChargeThisMonth ? monthKey : null,
        isActive: true
      }
    });

    let createdTx = null;
    if (shouldChargeThisMonth) {
      const chargeDate = chargeNow ? new Date() : new Date(year, month - 1, parsedDay, 9, 0, 0);
      createdTx = await prisma.transaction.create({
        data: {
          userId: req.user.id,
          type: 'expense',
          amount: numAmount,
          category: chosenCat,
          comment: `${trimmedTitle} (auto)`,
          date: chargeDate
        }
      });
    }

    res.status(201).json({
      message: 'Recurring payment created',
      data: payment,
      chargedThisMonth: shouldChargeThisMonth,
      transaction: createdTx
    });
  } catch (error) {
    console.error('Create recurring payment error:', error);
    res.status(500).json({ error: 'Failed to create recurring payment' });
  }
});

// PATCH /api/recurring/:id/toggle - Pause or resume recurring payment
router.patch('/:id/toggle', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await prisma.recurringPayment.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Recurring payment not found' });
    }

    const updated = await prisma.recurringPayment.update({
      where: { id },
      data: { isActive: !existing.isActive }
    });

    res.json({ data: updated });
  } catch (error) {
    console.error('Toggle recurring payment error:', error);
    res.status(500).json({ error: 'Failed to toggle recurring payment' });
  }
});

// DELETE /api/recurring/:id - Delete recurring payment
router.delete('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await prisma.recurringPayment.findFirst({
      where: { id, userId: req.user.id }
    });
    if (!existing) {
      return res.status(404).json({ error: 'Recurring payment not found' });
    }

    await prisma.recurringPayment.delete({ where: { id } });
    res.json({ message: 'Recurring payment deleted' });
  } catch (error) {
    console.error('Delete recurring payment error:', error);
    res.status(500).json({ error: 'Failed to delete recurring payment' });
  }
});

module.exports = router;
