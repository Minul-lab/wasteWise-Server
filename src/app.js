import express from 'express';
import cors from 'cors';
import categoryRouter from './modules/category/category.route.js';

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:3000' }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/v1/categories', categoryRouter);

export default app;

