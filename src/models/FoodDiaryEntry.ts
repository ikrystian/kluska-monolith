import mongoose, { Schema, Model } from 'mongoose';

export type FoodDiaryMealType = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';

export interface IFoodDiaryEntry {
  _id: string;
  ownerId: string;
  /** Local day of the athlete as YYYY-MM-DD (client-provided, timezone-free). */
  date: string;
  mealType: FoodDiaryMealType;
  name: string;
  /** Eaten amount in `unit` (grams by default). */
  amount: number;
  unit: string;
  /**
   * Household unit the amount was picked in ("sztuka (średnia)" of 180 g). `amount` stays in
   * grams, so the macros and every rescaling work as for any other weighed entry; the unit
   * only tells the client how to show it (2 × sztuka = 360 g).
   */
  serving?: { label: string; grams: number };
  /** Macros already computed for `amount` (not per 100 g). */
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  productId?: string;
  barcode?: string;
  /** 'recipe' entries come from a knowledge-zone recipe; productId is the article id. */
  source: 'search' | 'barcode' | 'manual' | 'meal' | 'recipe';
  createdAt?: Date;
  updatedAt?: Date;
}

const FoodDiaryEntrySchema = new Schema<IFoodDiaryEntry>(
  {
    ownerId: { type: String, required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    mealType: { type: String, enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'], required: true },
    name: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'g' },
    serving: {
      type: new Schema({ label: { type: String, required: true }, grams: { type: Number, required: true, min: 0 } }, { _id: false }),
      default: undefined,
    },
    calories: { type: Number, required: true, min: 0 },
    protein: { type: Number, required: true, min: 0 },
    carbs: { type: Number, required: true, min: 0 },
    fat: { type: Number, required: true, min: 0 },
    productId: { type: String },
    barcode: { type: String },
    source: { type: String, enum: ['search', 'barcode', 'manual', 'meal', 'recipe'], default: 'search' },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

FoodDiaryEntrySchema.index({ ownerId: 1, date: 1 });
// "Recently eaten" and the diary's own ordering sort by creation time.
FoodDiaryEntrySchema.index({ ownerId: 1, createdAt: -1 });

// In dev, HMR re-runs this file but mongoose keeps the old compiled model, so
// schema changes (e.g. new enum values) would be ignored until a restart.
if (process.env.NODE_ENV !== 'production' && mongoose.models.FoodDiaryEntry) {
  mongoose.deleteModel('FoodDiaryEntry');
}

export const FoodDiaryEntry: Model<IFoodDiaryEntry> =
  mongoose.models.FoodDiaryEntry || mongoose.model<IFoodDiaryEntry>('FoodDiaryEntry', FoodDiaryEntrySchema);
