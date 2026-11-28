const express = require('express');
const router = express.Router();
const WorkEntry = require('../models/WorkEntry');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const normalizeDateToIst = (inputDate) => {
  if (!inputDate) return '';

  const dateStr = String(inputDate).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return dateStr;
  }

  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata'
    }).format(new Date(`${dateStr}T00:00:00Z`));
  } catch {
    return dateStr;
  }
};

// Add work entry (Worker)
router.post('/add', authMiddleware, async (req, res) => {
  try {
    const {
      date,
      startTime,
      endTime,
      hoursWorked,
      shift,
      description,
      machineNumber,
      designNumber,
      designStitch,
      frame,
      machineStitch,
      workerCount,
      calculatedTotal,
      isExtraWork,
      extraPay,
      proofImage,
      proofImage2
    } = req.body;

    const normalizedDate = normalizeDateToIst(date);
    const hasPhoto1 = Boolean(proofImage && String(proofImage).trim().length > 20);
    const hasPhoto2 = Boolean(proofImage2 && String(proofImage2).trim().length > 20);

    const entry = new WorkEntry({
      worker: req.user._id,
      workerName: req.user.name,
      workerId: req.user.workerId,
      date: normalizedDate,
      startTime,
      endTime,
      hoursWorked,
      shift: shift === 'night' ? 'night' : 'day',
      description: description || '',
      machineNumber: machineNumber || '',
      designNumber: designNumber || '',
      designStitch: Number(designStitch) || 0,
      frame: Number(frame) || 1,
      machineStitch: Number(machineStitch) || 0,
      workerCount: Number(workerCount) || 1,
      calculatedTotal: Number(calculatedTotal) || 0,
      isExtraWork: isExtraWork || false,
      extraPay: extraPay || 0,
      hasPhoto1,
      hasPhoto2,
      proofImage: proofImage || '',
      proofImage2: proofImage2 || ''
    });

    await entry.save();

    // Return lightweight entry immediately so response transfers in <10ms
    const lightweightEntry = entry.toObject();
    delete lightweightEntry.proofImage;
    delete lightweightEntry.proofImage2;
    res.status(201).json({ message: 'Work entry added successfully', entry: lightweightEntry });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Helper to get today's date in IST / YYYY-MM-DD
const getTodayDateStr = () => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
};

// Helper to format entries without heavy base64 strings (drastically speeds up load to <10ms)
const formatLightweightEntries = (entries) => {
  return entries.map(entry => {
    const doc = entry && entry.toObject ? entry.toObject() : { ...entry };
    const hasPhoto1 = doc.hasPhoto1 !== undefined
      ? Boolean(doc.hasPhoto1)
      : Boolean(doc.proofImage || doc.photo || doc.image);
    const hasPhoto2 = doc.hasPhoto2 !== undefined
      ? Boolean(doc.hasPhoto2)
      : Boolean(doc.proofImage2);
    delete doc.proofImage;
    delete doc.proofImage2;
    delete doc.photo;
    delete doc.image;
    return {
      ...doc,
      hasPhoto1,
      hasPhoto2
    };
  });
};

// Get today's entries for logged-in worker (Lightning fast: excludes base64 images at DB level)
router.get('/my/today', authMiddleware, async (req, res) => {
  try {
    const targetDate = req.query.date || getTodayDateStr();
    const entries = await WorkEntry.find({
      worker: req.user._id,
      date: targetDate
    })
      .select('-proofImage -proofImage2')
      .sort({ createdAt: -1 })
      .lean();

    res.json(formatLightweightEntries(entries));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Get all entries for logged-in worker (history) - supports ?month=YYYY-MM and ?limit=all for 6+ years
router.get('/my/history', authMiddleware, async (req, res) => {
  try {
    const query = { worker: req.user._id };
    if (req.query.month && /^\d{4}-\d{2}$/.test(req.query.month)) {
      query.date = { $regex: `^${req.query.month}` };
    }

    let dbQuery = WorkEntry.find(query)
      .select('-proofImage -proofImage2 -photo -image')
      .sort({ createdAt: -1 });

    if (req.query.limit !== 'all' && req.query.limit !== '0') {
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 150, 1), 10000);
      dbQuery = dbQuery.limit(limit);
    }

    const entries = await dbQuery.lean();
    res.json(formatLightweightEntries(entries));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Get ALL workers' today's entries
router.get('/admin/today', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const targetDate = req.query.date || getTodayDateStr();
    const entries = await WorkEntry.find({ date: targetDate })
      .select('-proofImage -proofImage2')
      .sort({ createdAt: -1 })
      .lean();
    res.json(formatLightweightEntries(entries));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Get ALL entries by date
router.get('/admin/date/:date', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const entries = await WorkEntry.find({ date: req.params.date })
      .select('-proofImage -proofImage2')
      .sort({ createdAt: -1 })
      .lean();
    res.json(formatLightweightEntries(entries));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Get ALL entries (all time / long-term history) - pure lightweight query
router.get('/admin/all', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { from, to } = req.query;
    let query = {};
    if (from || to) {
      query.date = {};
      if (from) query.date.$gte = from;
      if (to) query.date.$lte = to;
    }
    const entries = await WorkEntry.find(query)
      .select('-proofImage -proofImage2')
      .sort({ createdAt: -1 })
      .lean();
    res.json(formatLightweightEntries(entries));
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// Single entry photos on-demand (Lightning fast ~50ms per single entry)
router.get('/photo/:id', authMiddleware, async (req, res) => {
  try {
    const entry = await WorkEntry.findById(req.params.id).select('proofImage proofImage2');
    if (!entry) return res.status(404).json({ message: 'Entry not found' });
    res.json({
      proofImage: entry.proofImage || '',
      proofImage2: entry.proofImage2 || ''
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Update entry status (approve/reject)
router.put('/admin/status/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    const entry = await WorkEntry.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    res.json({ message: 'Status updated', entry });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Update / Edit work entry details
router.put('/admin/update/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const {
      date,
      shift,
      machineNumber,
      designNumber,
      designStitch,
      machineStitch,
      frame,
      workerCount,
      extraPay,
      proofImage,
      proofImage2,
      hoursWorked
    } = req.body;

    const updateFields = {};
    if (date !== undefined) updateFields.date = normalizeDateToIst(date);
    if (shift !== undefined) updateFields.shift = shift;
    if (machineNumber !== undefined) updateFields.machineNumber = machineNumber;
    if (designNumber !== undefined) updateFields.designNumber = designNumber;
    if (designStitch !== undefined) updateFields.designStitch = Number(designStitch) || 0;
    if (machineStitch !== undefined) updateFields.machineStitch = Number(machineStitch) || 0;
    if (frame !== undefined) updateFields.frame = Number(frame) || 1;
    if (workerCount !== undefined) updateFields.workerCount = Number(workerCount) || 1;
    if (extraPay !== undefined) updateFields.extraPay = Number(extraPay) || 0;
    if (proofImage !== undefined) updateFields.proofImage = proofImage;
    if (proofImage2 !== undefined) updateFields.proofImage2 = proofImage2;
    if (hoursWorked !== undefined) updateFields.hoursWorked = Number(hoursWorked) || 12;

    const updatedEntry = await WorkEntry.findByIdAndUpdate(
      req.params.id,
      { $set: updateFields },
      { new: true }
    );

    if (!updatedEntry) {
      return res.status(404).json({ message: 'Work entry not found' });
    }

    res.json({ message: 'Work entry updated successfully', entry: updatedEntry });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

// ADMIN: Delete work entry
router.delete('/admin/delete/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    await WorkEntry.findByIdAndDelete(req.params.id);
    res.json({ message: 'Work entry deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

module.exports = router;
