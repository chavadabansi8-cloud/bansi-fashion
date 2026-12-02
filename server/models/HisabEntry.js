const mongoose = require('mongoose');

const hisabEntrySchema = new mongoose.Schema({
  type: {
    type: String,
    enum: ['income', 'expense'],
    default: 'income'
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  amount: {
    type: Number,
    required: true,
    default: 0
  },
  date: {
    type: String, // YYYY-MM-DD
    required: true
  },
  note: {
    type: String,
    trim: true,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

hisabEntrySchema.index({ date: -1 });

module.exports = mongoose.model('HisabEntry', hisabEntrySchema);
