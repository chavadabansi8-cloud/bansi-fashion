const mongoose = require('mongoose');

const stockSchema = new mongoose.Schema({
  itemName: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    default: 'Thread / Dori'
  },
  quantity: {
    type: Number,
    default: 0
  },
  unit: {
    type: String,
    default: 'Pcs'
  },
  ratePerUnit: {
    type: Number,
    default: 0
  },
  totalRupees: {
    type: Number,
    default: 0
  },
  paidRupees: {
    type: Number,
    default: 0
  },
  supplier: {
    type: String,
    trim: true,
    default: ''
  },
  date: {
    type: String,
    default: ''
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

stockSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Stock', stockSchema);
