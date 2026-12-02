import mongoose from "mongoose";

let cachedConnection = null;

export async function connectDB() {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is not configured.");
  }

  cachedConnection = await mongoose.connect(uri, {
    bufferCommands: false,
  });

  return cachedConnection;
}
