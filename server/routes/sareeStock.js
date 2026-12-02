const express = require('express');
const router = express.Router();
const SareeStock = require('../models/SareeStock');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

router.get('/all', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const items = await SareeStock.find().sort({ createdAt: -1 }).lean();
    res.json(items);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.post('/add', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const {
      designNumber,
      sareeType,
      pieces,
      ratePerPiece,
      totalRupees,
      receivedRupees,
      partyName,
      date,
      note
    } = req.body;

    if (!designNumber || !String(designNumber).trim()) {
      return res.status(400).json({ message: 'Saree Design # / Name is required.' });
    }

    const pcs = Number(pieces) || 0;
    const rate = Number(ratePerPiece) || 0;
    const total = Number(totalRupees) > 0 ? Number(totalRupees) : Math.round(pcs * rate);

    const item = new SareeStock({
      designNumber: String(designNumber).trim(),
      sareeType: sareeType || 'Silk',
      pieces: pcs,
      ratePerPiece: rate,
      totalRupees: total,
      receivedRupees: Number(receivedRupees) || 0,
      partyName: partyName || '',
      date: date || new Date().toISOString().split('T')[0],
      note: note || ''
    });

    await item.save();
    res.status(201).json({ message: 'Saree stock added', item });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.put('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const item = await SareeStock.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Not found' });

    const fields = ['designNumber', 'sareeType', 'pieces', 'ratePerPiece', 'totalRupees', 'receivedRupees', 'partyName', 'date', 'note'];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        item[f] = ['pieces', 'ratePerPiece', 'totalRupees', 'receivedRupees'].includes(f)
          ? Number(req.body[f]) || 0
          : req.body[f];
      }
    });

    await item.save();
    res.json({ message: 'Saree stock updated', item });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.delete('/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await SareeStock.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
