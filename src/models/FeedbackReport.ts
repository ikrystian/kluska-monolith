import mongoose, { Schema, Model } from 'mongoose';
import { ClientInfoSchema, type IClientInfo } from '@/models/ConsentRecord';

export const FEEDBACK_TYPES = ['bug', 'suggestion'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

export const FEEDBACK_STATUSES = ['new', 'in-progress', 'resolved', 'rejected'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_MESSAGE_MIN = 5;
export const FEEDBACK_MESSAGE_MAX = 2000;

/** A bug or an idea sent from the app's menu ("Zgłoś błąd"), handled in the admin panel. */
export interface IFeedbackReport {
  _id: mongoose.Types.ObjectId;
  userId: string;
  type: FeedbackType;
  message: string;
  status: FeedbackStatus;
  /** Notes of the administrators; never sent to the app. */
  adminNote?: string;
  /** App version and device, as the app reported them. */
  client?: IClientInfo;
  createdAt: Date;
  updatedAt: Date;
}

const FeedbackReportSchema = new Schema<IFeedbackReport>(
  {
    userId: { type: String, required: true, index: true },
    type: { type: String, enum: FEEDBACK_TYPES, required: true },
    message: { type: String, required: true, trim: true, maxlength: FEEDBACK_MESSAGE_MAX },
    status: { type: String, enum: FEEDBACK_STATUSES, default: 'new', required: true },
    adminNote: { type: String, maxlength: 4000 },
    client: { type: ClientInfoSchema },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: Record<string, any>) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

FeedbackReportSchema.index({ status: 1, createdAt: -1 });

export const FeedbackReport: Model<IFeedbackReport> =
  mongoose.models.FeedbackReport || mongoose.model<IFeedbackReport>('FeedbackReport', FeedbackReportSchema);
