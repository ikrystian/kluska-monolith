import mongoose, { Schema, Model, Document } from 'mongoose';
import { cacheKeys, invalidateOnWrite } from '../lib/server-cache';
import { UPDATE_AUDIENCES, UPDATE_STATUSES } from '../lib/product-updates';
import type { UpdateAudience, UpdateStatus, UpdateTranslations } from '../lib/product-updates';

/** An announcement of a new app feature, written in the admin panel („Nowości”). */
export interface IProductUpdate extends Document {
  title: string;
  summary?: string;
  /** Plain text: paragraphs separated by a blank line, bullets start with "- ". */
  body?: string;
  /** Local upload path (`/upload-data/...`) or an external address. */
  imageUrl?: string;
  ctaLabel?: string;
  /** In-app path (`/athlete/...`) or an external `https://` address. */
  link?: string;
  /** Lowest app version that has the feature (`1.2.3`); older builds are told to update. */
  requiresAppVersion?: string;
  translations?: UpdateTranslations;
  audience: UpdateAudience;
  status: UpdateStatus;
  /** When a scheduled update goes live. */
  publishAt?: Date | null;
  publishedAt?: Date | null;
  /** Chosen when publishing; locked once the update is live. */
  channels: { notification: boolean; email: boolean };
  delivery: {
    state: 'none' | 'pending' | 'running' | 'done';
    recipients: number;
    notifications: number;
    emails: number;
    emailsFailed: number;
    /** Last user id handled, so an interrupted delivery resumes where it stopped. */
    cursor?: string;
    /** Last sign of life of the worker; a stale one lets another instance take over. */
    heartbeatAt?: Date | null;
    startedAt?: Date | null;
    finishedAt?: Date | null;
  };
  createdAt: Date;
  updatedAt: Date;
}

const TextsSchema = new Schema(
  {
    title: { type: String },
    summary: { type: String },
    body: { type: String },
    ctaLabel: { type: String },
  },
  { _id: false }
);

const ProductUpdateSchema = new Schema<IProductUpdate>(
  {
    title: { type: String, required: true },
    summary: { type: String },
    body: { type: String },
    imageUrl: { type: String },
    ctaLabel: { type: String },
    link: { type: String },
    requiresAppVersion: { type: String },
    translations: { type: new Schema({ en: TextsSchema, de: TextsSchema }, { _id: false }), default: undefined },
    audience: { type: String, enum: UPDATE_AUDIENCES, default: 'all' },
    status: { type: String, enum: UPDATE_STATUSES, default: 'draft' },
    publishAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    channels: {
      notification: { type: Boolean, default: false },
      email: { type: Boolean, default: false },
    },
    delivery: {
      state: { type: String, enum: ['none', 'pending', 'running', 'done'], default: 'none' },
      recipients: { type: Number, default: 0 },
      notifications: { type: Number, default: 0 },
      emails: { type: Number, default: 0 },
      emailsFailed: { type: Number, default: 0 },
      cursor: { type: String },
      heartbeatAt: { type: Date, default: null },
      startedAt: { type: Date, default: null },
      finishedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: Record<string, any>) => {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        // Worker bookkeeping, not for the browser.
        if (ret.delivery) {
          delete ret.delivery.cursor;
          delete ret.delivery.heartbeatAt;
        }
        return ret;
      },
    },
  }
);

ProductUpdateSchema.index({ status: 1, publishedAt: -1 });
ProductUpdateSchema.index({ status: 1, publishAt: 1 });
ProductUpdateSchema.index({ 'delivery.state': 1 });

// The published list every user reads is cached (lib/server-cache) and dropped on every write.
invalidateOnWrite(ProductUpdateSchema, cacheKeys.productUpdates);

export const ProductUpdate: Model<IProductUpdate> =
  mongoose.models.ProductUpdate || mongoose.model<IProductUpdate>('ProductUpdate', ProductUpdateSchema);
