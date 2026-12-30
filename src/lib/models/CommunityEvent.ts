import mongoose, { Schema, Document, Model } from "mongoose";

export type CommunityEventFormat =
  | "HACKATHON"
  | "BUILD_NIGHT"
  | "WORKSHOP"
  | "DEMO_DAY"
  | "MEETUP";

export interface ICommunityEvent extends Document {
  _id: mongoose.Types.ObjectId;
  communityId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  format: CommunityEventFormat;
  location: string;
  startsAt: Date;
  endsAt?: Date;
  hostId: mongoose.Types.ObjectId;
  attendees: mongoose.Types.ObjectId[];
  maxAttendees?: number;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityEventSchema = new Schema<ICommunityEvent>(
  {
    communityId: { type: Schema.Types.ObjectId, ref: "Community", required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    format: {
      type: String,
      enum: ["HACKATHON", "BUILD_NIGHT", "WORKSHOP", "DEMO_DAY", "MEETUP"],
      required: true,
    },
    location: { type: String, required: true, trim: true, maxlength: 300 },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date },
    hostId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    attendees: [{ type: Schema.Types.ObjectId, ref: "User" }],
    maxAttendees: { type: Number, min: 2 },
  },
  { timestamps: true }
);

CommunityEventSchema.index({ communityId: 1, startsAt: 1 });

export const CommunityEvent: Model<ICommunityEvent> =
  mongoose.models.CommunityEvent ||
  mongoose.model<ICommunityEvent>("CommunityEvent", CommunityEventSchema);
