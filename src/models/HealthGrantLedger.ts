import mongoose, { Schema, Model, Document } from 'mongoose';

/**
 * Append-only ledger of Google accounts that have ever granted the app access.
 * Google counts users of an unverified app over the whole lifetime of the
 * Cloud project and never resets that count, so this is the counter behind the
 * connection cap. It deliberately has NO `userId` and is never deleted, not
 * even with the account: an entry is only a keyed hash of the Google health
 * user id.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/* (and the /api/google-health/* OAuth routes).
 */
export interface IHealthGrantLedger extends Document {
  /** Missing when the grant ended before the Google account could be identified. */
  accountHash?: string;
  at: Date;
}

const HealthGrantLedgerSchema = new Schema<IHealthGrantLedger>(
  {
    accountHash: { type: String },
    at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

HealthGrantLedgerSchema.index({ accountHash: 1 });

export const HealthGrantLedger: Model<IHealthGrantLedger> =
  mongoose.models.HealthGrantLedger ||
  mongoose.model<IHealthGrantLedger>('HealthGrantLedger', HealthGrantLedgerSchema);
