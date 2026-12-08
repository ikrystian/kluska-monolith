import mongoose, { Schema, Model } from 'mongoose';

export interface IShoppingItem {
  _id: string;
  ownerId: string;
  name: string;
  /** Quantity to buy; omitted for items without one ("sól"). */
  amount?: number;
  unit?: string;
  checked: boolean;
  /** Recipe article the item was added from. */
  articleId?: string;
  articleTitle?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ShoppingItemSchema = new Schema<IShoppingItem>(
  {
    ownerId: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    amount: { type: Number, min: 0, max: 100000 },
    unit: { type: String, trim: true, maxlength: 20 },
    checked: { type: Boolean, default: false },
    articleId: { type: String },
    articleTitle: { type: String, maxlength: 200 },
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

ShoppingItemSchema.index({ ownerId: 1, checked: 1, createdAt: -1 });

export const ShoppingItem: Model<IShoppingItem> =
  mongoose.models.ShoppingItem || mongoose.model<IShoppingItem>('ShoppingItem', ShoppingItemSchema);
