const express = require('express');
const router = express.Router();
const HisabEntry = require('../models/HisabEntry');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

router.get('/all', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const items = await HisabEntry.find().sort({ date: -1, createdAt: -1 }).lean();
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/add', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { type, title, amount, date, note } = req.body;
    if (!title || !Number(amount)) {
      return res.status(400).json({ message: 'Title and valid amount are required.' });
    }
    const item = new HisabEntry({
      type: type === 'expense' ? 'expense' : 'income',
      title: String(title).trim(),
      amount: Number(amount) || 0,
      date: date || new Date().toISOString().split('T')[0],
      note: note || ''
    });
    await item.save();
    res.status(201).json({ message: 'Hisab entry saved', item });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await HisabEntry.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
