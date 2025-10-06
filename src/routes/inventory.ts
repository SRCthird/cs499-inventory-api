import { Router } from "express";
import mongoose from "mongoose";
import { InventoryModel, pickInventory } from "../models/Inventory.js";

/* -----------------------------
   Router Setup
----------------------------- */
const router = Router();

/* -----------------------------
   POST /inventory
   - Create a new inventory item
----------------------------- */
router.post("/", async (req, res) => {
  try {
    const data = pickInventory(req.body);
    if (!data) {
      return res.status(400).json({ error: "Invalid item or location" });
    }

    const existing = await InventoryModel.findOne(data).collation({ locale: "en", strength: 2 });
    if (existing) {
      return res.status(409).json({ error: "Item already exists at this location" });
    }

    const created = await InventoryModel.create(data);
    res.status(201).json(created);
  } catch (error) {
    console.error("Error creating inventory item:", error);
    res.status(500).json({ error: "Failed to create item" });
  }
});

/* -----------------------------
   GET /inventory
   - Supports filtering, sorting, and pagination
   - Hides deleted items by default; ?deleted=true shows all
----------------------------- */
router.get("/", async (req, res) => {
  try {
    const {
      q,
      sort = "item",
      page = "1",
      limit = "20",
      deleted
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    /* -----------------------------
       Build Query Filter
    ----------------------------- */
    const filter: Record<string, unknown> = {};

    // Default: exclude deleted items
    // When deleted=true, include both deleted and active
    if (deleted !== "true") {
      filter.deletedAt = null;
    }

    if (q && q.trim()) {
      filter.item = { $regex: q.trim(), $options: "i" }; // Case-insensitive partial match
    }

    /* -----------------------------
       Build Sort Specification
    ----------------------------- */
    const sortSpec: Record<string, 1 | -1> = {};
    if (sort.startsWith("-")) {
      sortSpec[sort.slice(1)] = -1;
    } else {
      sortSpec[sort] = 1;
    }

    /* -----------------------------
       Execute Query and Count in Parallel
    ----------------------------- */
    const [items, total] = await Promise.all([
      InventoryModel.find(filter)
        .collation({ locale: "en", strength: 2 })
        .sort(sortSpec)
        .skip(skip)
        .limit(limitNum),
      InventoryModel.countDocuments(filter)
    ]);

    /* -----------------------------
       Send Paginated Response
    ----------------------------- */
    res.json({
      total,
      page: pageNum,
      limit: limitNum,
      items
    });
  } catch (error) {
    console.error("Error fetching inventory:", error);
    res.status(500).json({ error: "Failed to fetch inventory" });
  }
});

/* -----------------------------
   GET /inventory/:id
   - Fetch a single inventory item by ID
----------------------------- */
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const item = await InventoryModel.findById(id);
    if (!item) {
      return res.status(404).json({ error: "Item not found" });
    }

    res.json(item);
  } catch (error) {
    console.error("Error fetching inventory item:", error);
    res.status(500).json({ error: "Failed to fetch item" });
  }
});

/* -----------------------------
   PUT /inventory/:id
   - Update an existing inventory item by ID
----------------------------- */
router.put("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const data = pickInventory(req.body);
    if (!data) {
      return res.status(400).json({ error: "Invalid item or location" });
    }

    // Ensure no duplicate item-location pair exists (except this one)
    const duplicate = await InventoryModel.findOne({
      _id: { $ne: id },
      item: data.item,
      location: data.location
    }).collation({ locale: "en", strength: 2 });

    if (duplicate) {
      return res.status(409).json({ error: "Item already exists at this location" });
    }

    const updated = await InventoryModel.findByIdAndUpdate(id, data, {
      new: true,
      runValidators: true
    });

    if (!updated) {
      return res.status(404).json({ error: "Item not found" });
    }

    res.json(updated);
  } catch (error) {
    console.error("Error updating inventory item:", error);
    res.status(500).json({ error: "Failed to update item" });
  }
});

/* -----------------------------
   DELETE /inventory/:id
   - Remove an inventory item by ID
----------------------------- */
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) return res.status(400).json({ error: "Invalid ID" });

    const updated = await InventoryModel.findByIdAndUpdate(
      id,
      { deletedAt: new Date() },
      { new: true }
    );

    if (!updated) return res.status(404).json({ error: "Item not found" });

    res.json({ message: "Item deleted", updated });
  } catch (error) {
    console.error("Error deleting inventory item:", error);
    res.status(500).json({ error: "Failed to delete item" });
  }
});

/* -----------------------------
   GET /inventory/changes
   - Delta changes since timestamp
----------------------------- */
router.get("/changes", async (req, res) => {
  try {
    const { since } = req.query as { since?: string };
    const sinceDate = since ? new Date(since) : new Date(0);

    // Any document updated or (soft) deleted after 'since'
    const changes = await InventoryModel.find({
      $or: [
        { updatedAt: { $gt: sinceDate } },
        { deletedAt: { $gt: sinceDate } }
      ]
    })
      .collation({ locale: "en", strength: 2 })
      .sort({ updatedAt: 1 });

    res.json({ changes, serverTime: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to fetch changes" });
  }
});

/* -----------------------------
   POST /inventory/bulk
   - Bulk upsert (push from clients)
----------------------------- */
router.post("/bulk", async (req, res) => {
  try {
    const body = req.body as Array<{
      _id?: string;
      clientId?: string;
      item: string;
      location: string;
      deletedAt?: string | null;
      updatedAt?: string;
    }>;

    if (!Array.isArray(body)) return res.status(400).json({ error: "Body must be an array" });

    const results: any[] = [];

    for (const doc of body) {
      const query: any = {};
      if (doc._id && mongoose.Types.ObjectId.isValid(doc._id)) {
        query._id = doc._id;
      } else if (doc.clientId) {
        query.clientId = doc.clientId;
      } else {
        query.item = doc.item;
        query.location = doc.location;
      }

      const update: any = {
        item: doc.item,
        location: doc.location,
        deletedAt: doc.deletedAt ?? null
      };

      if (doc.clientId) update.clientId = doc.clientId;

      const updated = await InventoryModel.findOneAndUpdate(
        query,
        update,
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
      ).collation({ locale: "en", strength: 2 });

      results.push(updated);
    }

    res.json({ upserts: results, serverTime: new Date().toISOString() });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Failed to bulk upsert" });
  }
});

/* -----------------------------
   Export Router
----------------------------- */
export default router;
