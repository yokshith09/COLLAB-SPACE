import mongoose, { Schema, Document, Model } from "mongoose";

export type ProjectStatus =
  | "OPEN"
  | "FULL"
  | "ACTIVE"
  | "ON_HOLD"
  | "SUSPENDED"
  | "COMPLETED"
  | "CANCELLED";
export type ProjectType = "PROJECT" | "HACKATHON";
export type ProjectResourceKind = "REPO" | "FIGMA" | "DOCS" | "DEMO" | "OTHER";

export interface IProjectHackathon {
  eventName?: string;
  track?: string;
  prizeOrGoal?: string;
}

export interface IProjectOpenRole {
  _id?: mongoose.Types.ObjectId;
  title: string;
  count: number;
  filled: number;
  skills: string[];
  note?: string;
}

export interface IProjectCommitment {
  hoursPerWeek?: string;
  timezone?: string;
  cadence?: string;
  communication?: string;
}

export interface IProjectResource {
  _id?: mongoose.Types.ObjectId;
  label: string;
  url: string;
  kind?: ProjectResourceKind;
}

export interface IProjectUpdate {
  _id?: mongoose.Types.ObjectId;
  title: string;
  body: string;
  authorId: mongoose.Types.ObjectId;
  createdAt: Date;
}

export interface IProject extends Document {
  _id: mongoose.Types.ObjectId;
  title: string;
  description: string;
  problemStatement: string;
  requiredSkills: string[];
  teamSizeMax: number;
  status: ProjectStatus;
  deadline?: Date;
  isPrivate: boolean;
  inviteCode?: string;
  githubUrl?: string;
  demoUrl?: string;
  gallery?: string[];
  openRoles?: IProjectOpenRole[];
  commitment?: IProjectCommitment;
  resources?: IProjectResource[];
  screeningQuestions?: string[];
  updates?: IProjectUpdate[];
  ownerId: mongoose.Types.ObjectId;
  communityId?: mongoose.Types.ObjectId;
  domain: string;
  projectType?: ProjectType;
  hackathon?: IProjectHackathon;
  githubWebhookSecret?: string;
  completionPointsAwarded?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProjectSchema = new Schema<IProject>(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    problemStatement: { type: String, required: true },
    requiredSkills: [{ type: String }],
    teamSizeMax: { type: Number, default: 5 },
    status: {
      type: String,
      enum: ["OPEN", "FULL", "ACTIVE", "ON_HOLD", "SUSPENDED", "COMPLETED", "CANCELLED"],
      default: "OPEN",
    },
    deadline: { type: Date },
    isPrivate: { type: Boolean, default: false },
    inviteCode: { type: String, unique: true, sparse: true },
    githubUrl: { type: String },
    demoUrl: { type: String },
    gallery: [{ type: String }],
    openRoles: {
      type: [
        {
          title: { type: String, required: true, trim: true },
          count: { type: Number, required: true, min: 1, default: 1 },
          filled: { type: Number, required: true, min: 0, default: 0 },
          skills: [{ type: String, trim: true }],
          note: { type: String, trim: true },
        },
      ],
      default: [],
    },
    commitment: {
      type: {
        hoursPerWeek: { type: String, trim: true },
        timezone: { type: String, trim: true },
        cadence: { type: String, trim: true },
        communication: { type: String, trim: true },
      },
      default: undefined,
    },
    resources: {
      type: [
        {
          label: { type: String, required: true, trim: true },
          url: { type: String, required: true, trim: true },
          kind: {
            type: String,
            enum: ["REPO", "FIGMA", "DOCS", "DEMO", "OTHER"],
            default: "OTHER",
          },
        },
      ],
      default: [],
    },
    screeningQuestions: {
      type: [{ type: String, trim: true }],
      default: [],
      validate: {
        validator: (arr: string[]) => arr.length <= 5,
        message: "A maximum of 5 screening questions is allowed",
      },
    },
    updates: {
      type: [
        {
          title: { type: String, required: true, trim: true },
          body: { type: String, required: true, trim: true },
          authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    communityId: { type: Schema.Types.ObjectId, ref: "Community" },
    domain: { type: String, required: true },
    projectType: {
      type: String,
      enum: ["PROJECT", "HACKATHON"],
      default: "PROJECT",
    },
    hackathon: {
      type: {
        eventName: { type: String, trim: true },
        track: { type: String, trim: true },
        prizeOrGoal: { type: String, trim: true },
      },
      default: undefined,
    },
    githubWebhookSecret: { type: String },
    completionPointsAwarded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ProjectSchema.index({ ownerId: 1 });
ProjectSchema.index({ status: 1 });
ProjectSchema.index({ domain: 1 });
ProjectSchema.index({ communityId: 1 });
ProjectSchema.index({ projectType: 1 });

export const Project: Model<IProject> =
  mongoose.models.Project || mongoose.model<IProject>("Project", ProjectSchema);
