import mongoose, { Schema, InferSchemaType } from "mongoose";

/* -----------------------------
   Inventory Schema Definition
----------------------------- */
const InventorySchema = new Schema(
  {
    item: {
      type: String,
      required: true,
      minlength: 1,
      trim: true
    },
    location: {
      type: String,
      required: true,
      minlength: 1,
      trim: true
    },
    deletedAt:{ type: Date, default: null },
    clientId: { type: String, index: true, sparse: true } 
  },
  {
    collection: "inventory",
    collation: { locale: "en", strength: 2 },
    versionKey: false,
    timestamps: true
  }
);

/* -----------------------------
   Index Definitions
----------------------------- */
// Case-insensitive index on item name
InventorySchema.index(
  { item: 1 },
  { collation: { locale: "en", strength: 2 } }
);

// Unique constraint on item-location combination
InventorySchema.index(
  { item: 1, location: 1 },
  {
    unique: true,
    collation: { locale: "en", strength: 2 }
  }
);

// Index on updated at
InventorySchema.index({ updatedAt: 1 });

// Index on deleted at
InventorySchema.index({ deletedAt: 1 });

/* -----------------------------
   Input Validation Helper
----------------------------- */
export function pickInventory(body: unknown) {
  if (typeof body !== "object" || body === null) return null;

  const { item, location } = body as Record<string, unknown>;

  if (typeof item !== "string" || item.trim().length < 1) return null;
  if (typeof location !== "string" || location.trim().length < 1) return null;

  return {
    item: item.trim(),
    location: location.trim()
  };
}

/* -----------------------------
   Model and Type Export
----------------------------- */
export type Inventory = InferSchemaType<typeof InventorySchema> & {
  _id: mongoose.Types.ObjectId;
};

export const InventoryModel =
  (mongoose.models.inventory as mongoose.Model<Inventory>) ??
  mongoose.model<Inventory>("inventory", InventorySchema);
