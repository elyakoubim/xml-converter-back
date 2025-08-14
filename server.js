// app.js
import express from 'express';
import 'dotenv/config';
import connectDB from './db/connect.js';
import cors from 'cors';
import morgan from 'morgan';
import 'express-async-errors';

import invoiceRoutes from './routes/invoiceRoutes.js';

const app = express();
const PORT = process.env.PORT || 3000;

// /* ---------- DB connection ----------------------------------------- */
// await connectDB(process.env.MONGO_URL)
//   .then(() => console.log('⇢ MongoDB connected'))
//   .catch((e) => { console.error('Mongo connect failed:', e.message); process.exit(1); });

/* ---------- Middleware --------------------------------------------- */
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

/* ---------- Routes ------------------------------------------------ */
app.use('/', invoiceRoutes);

/* ---------- Health Check ------------------------------------------ */
app.get('/', (_req, res) => {
  res.json({ ok: true, message: 'CBSO bilan API running' });
});

/* ---------- Error Handling ---------------------------------------- */
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: 'Server Error', error: err.message });
});

/* ---------- Start Server ------------------------------------------ */
app.listen(PORT, () => {
  console.log(`⇢ IF listening on http://localhost:${PORT}`);
});
