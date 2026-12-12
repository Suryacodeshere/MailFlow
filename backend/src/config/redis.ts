import { Redis } from 'ioredis';
import dotenv from 'dotenv';
dotenv.config();

const connection = process.env.REDIS_URL 
  ? new Redis(process.env.REDIS_URL, { maxRetriesPerRequest: null })
  : new Redis({
      host: process.env.REDIS_HOST || 'localhost',
      port: Number(process.env.REDIS_PORT) || 6379,
      password: process.env.REDIS_PASSWORD,
      maxRetriesPerRequest: null,
    });

connection.on('error', (error:NodeJS.ErrnoException) => {
  console.error(JSON.stringify({event:'redis_error',code:error.code || 'unknown'}));
});

export default connection;
