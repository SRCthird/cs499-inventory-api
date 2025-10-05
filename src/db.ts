import mongoose from "mongoose";

/* -----------------------------
   MongoDB Connection Utility
----------------------------- */
export async function connect(uri: string) {
  try {
    /* -----------------------------
       Mongoose Setup
    ----------------------------- */
    mongoose.pluralize(null);

    /* -----------------------------
       Connect to MongoDB
    ----------------------------- */
    await mongoose.connect(uri, { });

    /* -----------------------------
       Connection Verification
    ----------------------------- */
    const dbName = mongoose.connection.db.databaseName;
    if (dbName !== "CS499") {
      console.warn(
        `Connected to "${dbName}". Your expected collection lives in "CS499".`
      );
    }

    console.log(`Connected to MongoDB database: ${dbName}`);
    return mongoose.connection;
  } catch (error) {
    console.error("Failed to connect to MongoDB:", error);
    throw error;
  }
}
