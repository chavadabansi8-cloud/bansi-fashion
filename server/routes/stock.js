const express = require('express');
const router = express.Router();
const Stock = require('../models/Stock');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

// Get all stock items
router.get('/all', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const items = await Stock.find().sort({ createdAt: -1 }).lean();
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Add new stock item
router.post('/add', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const {
      itemName,
      category,
      quantity,
      unit,
      ratePerUnit,
      totalRupees,
      paidRupees,
      supplier,
      date,
      note
    } = req.body;

    if (!itemName || !String(itemName).trim()) {
      return res.status(400).json({ message: 'Item name is required.' });
    }

    const qty = Number(quantity) || 0;
    const rate = Number(ratePerUnit) || 0;
    const total = Number(totalRupees) > 0 ? Number(totalRupees) : Math.round(qty * rate);

    const item = new Stock({
      itemName: String(itemName).trim(),
      category: category || 'Thread / Dori',
      quantity: qty,
      unit: unit || 'Pcs',
      ratePerUnit: rate,
      totalRupees: total,
      paidRupees: Number(paidRupees) || 0,
      supplier: supplier || '',
      date: date || new Date().toISOString().split('T')[0],
      note: note || ''
    });

    await item.save();
    res.status(201).json({ message: 'Stock added successfully', item });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Update stock item (quantity / payment / details)
router.put('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const item = await Stock.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ message: 'Stock item not found' });
    }

    const fields = ['itemName', 'category', 'quantity', 'unit', 'ratePerUnit', 'totalRupees', 'paidRupees', 'supplier', 'date', 'note'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        item[f] = ['quantity', 'ratePerUnit', 'totalRupees', 'paidRupees'].includes(f)
          ? Number(req.body[f]) || 0
          : req.body[f];
      }
    });

    await item.save();
    res.json({ message: 'Stock updated', item });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Delete stock item
router.delete('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await Stock.findByIdAndDelete(req.params.id);
    res.json({ message: 'Stock item deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
