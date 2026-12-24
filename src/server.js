import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';
import Category from './modules/category/category.model.js';

async function startServer() {
  const port = Number(process.env.PORT || 5000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT must be an integer between 1 and 65535.');
    process.exitCode = 1;
    return;
  }

  try {
    await connectDB();
    console.log('MongoDB connected.');
    await Category.init();

    const localMutations = process.env.NODE_ENV === 'development' && process.env.ENABLE_CATEGORY_MUTATIONS === 'true';
    const host = localMutations ? '127.0.0.1' : '0.0.0.0';
    const server = app.listen(port, host, () => {
      console.log(`Server listening on port ${port}.`);
    });

    server.on('error', (error) => {
      console.error('Server startup failed:', error.message);
      process.exit(1);
    });
  } catch {
    console.error('Database initialization failed. Check MONGODB_URI, database availability and category indexes.');
    process.exit(1);
  }
}

startServer();



