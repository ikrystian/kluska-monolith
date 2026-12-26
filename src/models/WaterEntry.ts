import mongoose, { Schema, Model, Document } from 'mongoose';

/**
 * One drink of the athlete app's "Nawodnienie": a glass, a bottle, a coffee.
 *
 * Every drink counts by its volume; the kind is kept only to show it. `goalMl`
 * is the daily goal at the moment of logging, so a day keeps the goal it was
 * lived with after the athlete changes it.
 */
export const DRINK_KINDS = ['water', 'tea', 'coffee', 'isotonic', 'juice', 'milk', 'other'] as const;
export type DrinkKind = (typeof DRINK_KINDS)[number];

export const WATER_AMOUNT_ML = { min: 10, max: 3000 } as const;
export const WATER_GOAL_ML = { min: 500, max: 8000 } as const;

export interface IWaterEntry extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: string;
  /** Local day of the athlete as YYYY-MM-DD (client-provided, timezone-free). */
  date: string;
  at: Date;
  amountMl: number;
  drink: DrinkKind;
  goalMl?: number;
  createdAt: Date;
  updatedAt: Date;
}

const WaterEntrySchema = new Schema<IWaterEntry>(
  {
    ownerId: { type: String, required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    at: { type: Date, required: true },
    amountMl: { type: Number, required: true, ...WATER_AMOUNT_ML },
    drink: { type: String, enum: DRINK_KINDS, default: 'water' },
    goalMl: { type: Number, ...WATER_GOAL_ML },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: any) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

WaterEntrySchema.index({ ownerId: 1, date: 1 });

export const WaterEntry: Model<IWaterEntry> =
  mongoose.models.WaterEntry || mongoose.model<IWaterEntry>('WaterEntry', WaterEntrySchema);
