const mongoose = require('mongoose');

let connectionPromise = null;

async function connectDB() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connectionPromise) {
    mongoose.set('strictQuery', true);
    connectionPromise = mongoose.connect(process.env.MONGODB_URI)
      .then((conn) => { console.log('MongoDB connected'); return conn; })
      .catch((error) => { connectionPromise = null; throw error; });
  }
  return connectionPromise;
}

module.exports = connectDB;
