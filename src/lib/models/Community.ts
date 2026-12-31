import mongoose, { Schema, Document, Model } from "mongoose";

export const COMMUNITY_DOMAINS = [
  "Web Dev",
  "AI/ML",
  "Mobile",
  "Blockchain",
  "DevOps",
  "Data Science",
  "Design",
  "Open Source",
  "IoT",
  "SaaS",
] as const;

export interface ICommunityAnnouncement {
  title: string;
  body: string;
  authorId: mongoose.Types.ObjectId;
  updatedAt: Date;
}

export interface ICommunity extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  domain: string;
  location: string;
  tags: string[];
  rules: string[];
  isPrivate: boolean;
  inviteCode?: string;
  pinnedAnnouncement?: ICommunityAnnouncement;
  creatorId: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityAnnouncementSchema = new Schema<ICommunityAnnouncement>(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 800 },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

const CommunitySchema = new Schema<ICommunity>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, lowercase: true, trim: true },
    tagline: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    domain: { type: String, required: true, trim: true },
    location: { type: String, default: "Online", trim: true, maxlength: 100 },
    tags: {
      type: [{ type: String, trim: true, maxlength: 30 }],
      default: [],
      validate: {
        validator: (arr: string[]) => arr.length <= 10,
        message: "A maximum of 10 tags is allowed",
      },
    },
    rules: {
      type: [{ type: String, trim: true, maxlength: 280 }],
      default: [],
      validate: {
        validator: (arr: string[]) => arr.length <= 20,
        message: "A maximum of 20 rules is allowed",
      },
    },
    isPrivate: { type: Boolean, default: false },
    inviteCode: { type: String, trim: true },
    pinnedAnnouncement: { type: CommunityAnnouncementSchema, required: false },
    creatorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

CommunitySchema.index({ slug: 1 }, { unique: true });
CommunitySchema.index({ domain: 1 });
CommunitySchema.index({ creatorId: 1 });
CommunitySchema.index({ inviteCode: 1 }, { unique: true, sparse: true });

export const Community: Model<ICommunity> =
  mongoose.models.Community || mongoose.model<ICommunity>("Community", CommunitySchema);
