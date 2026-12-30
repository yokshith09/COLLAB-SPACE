import mongoose, { Schema, Document, Model } from "mongoose";

export type CommunityMemberRole = "ADMIN" | "MODERATOR" | "MEMBER";

export interface ICommunityMember extends Document {
  _id: mongoose.Types.ObjectId;
  communityId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  role: CommunityMemberRole;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityMemberSchema = new Schema<ICommunityMember>(
  {
    communityId: { type: Schema.Types.ObjectId, ref: "Community", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: {
      type: String,
      enum: ["ADMIN", "MODERATOR", "MEMBER"],
      default: "MEMBER",
    },
  },
  { timestamps: true }
);

CommunityMemberSchema.index({ communityId: 1, userId: 1 }, { unique: true });
CommunityMemberSchema.index({ userId: 1 });

export const CommunityMember: Model<ICommunityMember> =
  mongoose.models.CommunityMember ||
  mongoose.model<ICommunityMember>("CommunityMember", CommunityMemberSchema);
