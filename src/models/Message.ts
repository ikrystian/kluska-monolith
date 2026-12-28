import mongoose, { Schema, Model, Document } from 'mongoose';

export interface IMessage extends Document {
  _id: string;
  conversationId: string;
  senderId: string;
  /** Empty when only files were sent. */
  text: string;
  attachments?: { url: string; name: string; size: number; type: string }[];
  createdAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    conversationId: { type: String, required: true },
    senderId: { type: String, required: true },
    text: { type: String, default: '' },
    attachments: {
      type: [
        new Schema(
          {
            url: { type: String, required: true },
            name: { type: String, required: true },
            size: { type: Number, required: true },
            // Spelled out: a bare `type` key would describe the field itself.
            type: { type: String, required: true },
          },
          { _id: false }
        ),
      ],
      default: undefined,
    },
    createdAt: { type: Date, default: Date.now },
  },
  {
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

MessageSchema.index({ conversationId: 1, createdAt: 1 });
MessageSchema.index({ senderId: 1 });

export const Message: Model<IMessage> = 
  mongoose.models.Message || mongoose.model<IMessage>('Message', MessageSchema);

