const mongoose = require('mongoose');

const sareeStockSchema = new mongoose.Schema({
  designNumber: {
    type: String,
    required: true,
    trim: true
  },
  sareeType: {
    type: String,
    default: 'Silk'
  },
  pieces: {
    type: Number,
    default: 0
  },
  ratePerPiece: {
    type: Number,
    default: 0
  },
  totalRupees: {
    type: Number,
    default: 0
  },
  receivedRupees: {
    type: Number,
    default: 0
  },
  partyName: {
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

sareeStockSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SareeStock', sareeStockSchema);
