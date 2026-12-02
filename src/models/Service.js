import mongoose from "mongoose";
import { SERVICE_CATEGORIES } from "../constants/salon.js";

const serviceSchema = new mongoose.Schema(
  {
    serviceName: {
      type: String,
      required: [true, "Service name is required"],
      trim: true,
      minlength: [2, "Service name must be at least 2 characters"],
      maxlength: [120, "Service name cannot exceed 120 characters"],
    },
    category: {
      type: String,
      required: [true, "Service category is required"],
      enum: {
        values: SERVICE_CATEGORIES,
        message: "Invalid service category",
      },
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      minlength: [10, "Description must be at least 10 characters"],
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      validate: {
        validator: (value) => typeof value === "number" && value > 0,
        message: "Price must be a positive number",
      },
    },
    duration: {
      type: Number,
      required: [true, "Estimated duration is required"],
      validate: {
        validator: (value) => typeof value === "number" && value > 0,
        message: "Duration must be a positive number",
      },
    },
    image: {
      type: String,
      required: [true, "Service image is required"],
      trim: true,
    },
    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "services",
  }
);

serviceSchema.index({ serviceName: "text", category: 1, status: 1, price: 1 });

export const Service =
  mongoose.models.Service || mongoose.model("Service", serviceSchema);
