import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Service",
      required: [true, "Service is required"],
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Customer is required"],
    },
    appointmentDate: {
      type: String,
      required: [true, "Appointment date is required"],
      trim: true,
    },
    timeSlot: {
      type: String,
      required: [true, "Time slot is required"],
      trim: true,
    },
    message: {
      type: String,
      default: "",
      trim: true,
      maxlength: [500, "Message cannot exceed 500 characters"],
    },
    servicePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid"],
      default: "unpaid",
    },
    status: {
      type: String,
      enum: ["pending", "confirmed", "cancelled"],
      default: "pending",
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "appointments",
  }
);

appointmentSchema.index({ appointmentDate: 1, timeSlot: 1, status: 1 });
appointmentSchema.index({ customerId: 1, createdAt: -1 });

export const Appointment =
  mongoose.models.Appointment ||
  mongoose.model("Appointment", appointmentSchema);
