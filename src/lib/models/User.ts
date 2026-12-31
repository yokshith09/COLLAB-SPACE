import mongoose, { Schema, Document, Model } from "mongoose";

export type UserPlan = "FREE" | "PRO";

export interface IUserAIUsage {
  ideaValidations: number;
  prdGenerations: number;
  milestoneGenerations: number;
  lastResetAt: Date;
}

export interface IUserTestimonial {
  _id?: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  relation: string;
  text: string;
  createdAt: Date;
}

export interface IUser extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  password?: string;
  avatar?: string;
  bio?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  resumeUrl?: string;
  skills: string[];
  domains: string[];
  points: number;
  badges: string[];
  endorsements: { skill: string; endorsers: string[] }[];
  testimonials?: IUserTestimonial[];
  plan: UserPlan;
  planExpiresAt?: Date;
  aiUsage: IUserAIUsage;
  emailVerified?: Date;
  requiresEmailVerification?: boolean;
  emailVerificationTokenHash?: string;
  emailVerificationExpiresAt?: Date;
  lastLoginAt: Date;
  createdAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String },
    avatar: { type: String },
    bio: { type: String },
    githubUrl: { type: String },
    linkedinUrl: { type: String },
    resumeUrl: { type: String },
    skills: [{ type: String }],
    domains: [{ type: String }],
    points: { type: Number, default: 0 },
    badges: [{ type: String }],
    endorsements: [
      {
        skill: { type: String, required: true },
        endorsers: [{ type: String }],
      },
    ],
    testimonials: [
      {
        authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        relation: { type: String, required: true, trim: true, maxlength: 80 },
        text: { type: String, required: true, trim: true, maxlength: 400 },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    plan: { type: String, enum: ["FREE", "PRO"], default: "FREE" },
    planExpiresAt: { type: Date },
    aiUsage: {
      ideaValidations: { type: Number, default: 0 },
      prdGenerations: { type: Number, default: 0 },
      milestoneGenerations: { type: Number, default: 0 },
      lastResetAt: { type: Date, default: Date.now },
    },
    emailVerified: { type: Date },
    requiresEmailVerification: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String },
    emailVerificationExpiresAt: { type: Date },
    lastLoginAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

UserSchema.index({ plan: 1 });

export const User: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>("User", UserSchema);
