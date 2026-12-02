const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config(); // fallback to current working directory .env

const app = express();

// Middleware
const allowedOrigins = [
  'https://bansi-fashion.vercel.app',
  'https://bansi-fashion.onrender.com',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://localhost'
];

app.use(cors({
  origin: function (origin, callback) {
    // Allow mobile apps, native apps, curl (where origin is null/undefined)
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) !== -1 || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    return callback(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/work', require('./routes/work'));
app.use('/api/advance', require('./routes/advance'));
app.use('/api/payslip', require('./routes/payslip'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/hisab', require('./routes/hisab'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Server is running', time: new Date() });
});

// MongoDB Connection + Seed default users
mongoose.connect(process.env.MONGODB_URI)
  .then(async () => {
    console.log('✅ MongoDB Connected');
    
    // Seed default admin and test worker if not exist
    const User = require('./models/User');
    
    const adminExists = await User.findOne({ workerId: 'BANSIFASION' });
    if (!adminExists) {
      await User.create({
        name: 'Bansi Fasion',
        workerId: 'BANSIFASION',
        password: 'bansifasion@8471',
        role: 'admin'
      });
      console.log('✅ Default admin created: BANSIFASION / bansifasion@8471');
    }

    // Clean up Test Worker if present in database
    await User.deleteMany({ $or: [{ workerId: 'WORKER001' }, { name: 'Test Worker' }] });

    // Non-blocking backfill for legacy entries flags to ensure instant 0ms queries
    const WorkEntry = require('./models/WorkEntry');
    WorkEntry.updateMany(
      { hasPhoto1: { $exists: false }, proofImage: { $nin: ['', null] } },
      { $set: { hasPhoto1: true } }
    ).catch(() => {});
    WorkEntry.updateMany(
      { hasPhoto2: { $exists: false }, proofImage2: { $nin: ['', null] } },
      { $set: { hasPhoto2: true } }
    ).catch(() => {});
  })
  .catch(err => console.error('❌ MongoDB Connection Error:', err));

// Keep Render free tier awake so entries respond in <1s anytime (pings every 8 mins)
const KEEP_ALIVE_URL = process.env.RENDER_EXTERNAL_URL || 'https://bansi-fashion.onrender.com/api/health';
setInterval(() => {
  try {
    const client = KEEP_ALIVE_URL.startsWith('https') ? require('https') : require('http');
    client.get(KEEP_ALIVE_URL, (res) => {
      // Keep alive ping completed
    }).on('error', () => {});
  } catch {}
}, 8 * 60 * 1000);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});
