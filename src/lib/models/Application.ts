import mongoose, { Schema, Document, Model } from "mongoose";

export type AppStatus = "PENDING" | "ACCEPTED" | "REJECTED" | "EXPIRED";
export type AppType = "APPLICATION" | "INVITATION";

export interface IApplicationAnswer {
  question: string;
  answer: string;
}

export interface IApplication extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  projectId: mongoose.Types.ObjectId;
  type: AppType;
  invitedBy?: mongoose.Types.ObjectId;
  message: string;
  roleRequested?: string;
  availability?: string;
  resumeUrl?: string;
  answers?: IApplicationAnswer[];
  status: AppStatus;
  expiresAt: Date;
  messages: { senderId: mongoose.Types.ObjectId; content: string; createdAt: Date }[];
  createdAt: Date;
}

const ApplicationSchema = new Schema<IApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    projectId: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    type: { type: String, enum: ["APPLICATION", "INVITATION"], default: "APPLICATION" },
    invitedBy: { type: Schema.Types.ObjectId, ref: "User" },
    message: { type: String, required: true },
    roleRequested: { type: String },
    availability: { type: String },
    resumeUrl: { type: String },
    answers: {
      type: [
        {
          question: { type: String, required: true, trim: true },
          answer: { type: String, required: true, trim: true },
        },
      ],
      default: [],
    },
    status: {
      type: String,
      enum: ["PENDING", "ACCEPTED", "REJECTED", "EXPIRED"],
      default: "PENDING",
    },
    expiresAt: { type: Date, required: true },
    messages: [
      {
        senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
        content: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

ApplicationSchema.index({ userId: 1, projectId: 1 }, { unique: true });
ApplicationSchema.index({ status: 1 });
ApplicationSchema.index({ expiresAt: 1 });
ApplicationSchema.index({ projectId: 1 });

export const Application: Model<IApplication> =
  mongoose.models.Application ||
  mongoose.model<IApplication>("Application", ApplicationSchema);
