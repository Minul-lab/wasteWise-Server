import 'dotenv/config';
import app from './app.js';
import { connectDB } from './config/db.js';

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

    const server = app.listen(port, () => {
      console.log(`Server listening on port ${port}.`);
    });

    server.on('error', (error) => {
      console.error('Server startup failed:', error.message);
      process.exit(1);
    });
  } catch {
    console.error('MongoDB connection failed. Check MONGODB_URI and database availability.');
    process.exitCode = 1;
  }
}

startServer();
