import "dotenv/config";
import express from "express";
import { connect } from "./db.js";
import inventoryRoutes from "./routes/inventory.js";

/* -----------------------------
   Express App Initialization
----------------------------- */
const app = express();

/* -----------------------------
   Middleware
----------------------------- */
app.use(express.json({ limit: "100kb" }));

/* -----------------------------
   Health Check Endpoint
----------------------------- */
app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

/* -----------------------------
   Routes
----------------------------- */
app.use("/inventory", inventoryRoutes);

/* -----------------------------
   Server Configuration
----------------------------- */
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_URI = "mongodb://localhost:27017/CS499";

/* -----------------------------
   Startup Routine
----------------------------- */
(async () => {
  try {
    const uri = process.env.MONGODB_URI || DEFAULT_URI;
    await connect(uri);

    app.listen(PORT, HOST, () => {
      console.log(`API listening at: http://${HOST}:${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
})();

