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
----------------------------- */
router.get("/", async (req, res) => {
  try {
    /* -----------------------------
       Parse Query Parameters
    ----------------------------- */
    const {
      q,
      sort = "item",
      page = "1",
      limit = "20"
    } = req.query as Record<string, string>;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    /* -----------------------------
       Build Query Filter
    ----------------------------- */
    const filter: Record<string, unknown> = {};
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

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const deleted = await InventoryModel.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ error: "Item not found" });
    }

    res.json({ message: "Item deleted successfully" });
  } catch (error) {
    console.error("Error deleting inventory item:", error);
    res.status(500).json({ error: "Failed to delete item" });
  }
});

/* -----------------------------
   Export Router
----------------------------- */
export default router;
