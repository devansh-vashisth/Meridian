import mongoose from 'mongoose';

const DEFAULT_FALLBACK_URI = 'mongodb://127.0.0.1:27017';

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  const dbName = process.env.DB_NAME || 'focusclock';
  const isProd = process.env.NODE_ENV === 'production';

  if (!uri) {
    console.error('[DB] MONGODB_URI is not set.');
    process.exit(1);
  }

  try {
    const conn = await mongoose.connect(uri, {
      dbName,
      serverSelectionTimeoutMS: 5000,
    });

    console.log(`[DB] ✔ MongoDB connected: ${conn.connection.host}/${dbName}`);
    return conn;
  } catch (err) {
    console.error(`[DB] ✖ Primary MongoDB connection failed: ${err.message}`);

    if (!isProd) {
      const fallbackUri = process.env.MONGODB_FALLBACK_URI || DEFAULT_FALLBACK_URI;
      if (fallbackUri !== uri) {
        console.warn(
          `[DB] ⚠ Non-production fallback: attempting local MongoDB at ${fallbackUri}/${dbName}…`
        );
        try {
          const fallbackConn = await mongoose.connect(fallbackUri, {
            dbName,
            serverSelectionTimeoutMS: 5000,
          });
          console.log(
            `[DB] ✔ MongoDB connected (fallback): ${fallbackConn.connection.host}/${dbName}`
          );
          return fallbackConn;
        } catch (fallbackErr) {
          console.error(
            `[DB] ✖ Fallback MongoDB connection failed: ${fallbackErr.message}`
          );
        }
      }
    }

    process.exit(1);
  }
};

export default connectDB;
