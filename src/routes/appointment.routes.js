import express from "express";
import mongoose from "mongoose";
import { Appointment } from "../models/Appointment.js";
import { Service } from "../models/Service.js";
import { TIME_SLOTS } from "../constants/salon.js";
import { verifyJWT, requireRole } from "../middleware/auth.js";

const router = express.Router();

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function isPastDate(dateStr) {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, "0");
  const dd = String(today.getDate()).padStart(2, "0");
  const todayStr = `${yyyy}-${mm}-${dd}`;
  return dateStr < todayStr;
}

// Protected: Check available and booked time slots for a given date
router.get("/slots", verifyJWT, async (req, res, next) => {
  try {
    const { date } = req.query;
    if (!date || typeof date !== "string" || !DATE_REGEX.test(date)) {
      return res.status(200).json({
        success: true,
        data: {
          allSlots: TIME_SLOTS,
          bookedSlots: [],
        },
      });
    }

    const activeBookings = await Appointment.find({
      appointmentDate: date,
      status: { $in: ["pending", "confirmed"] },
    })
      .select("timeSlot")
      .lean();

    const bookedSlots = [...new Set(activeBookings.map((b) => b.timeSlot))];

    res.status(200).json({
      success: true,
      data: {
        allSlots: TIME_SLOTS,
        bookedSlots,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Customer: Submit a new appointment request
router.post(
  "/",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const { serviceId, appointmentDate, timeSlot, message } = req.body;

      if (!serviceId || !mongoose.Types.ObjectId.isValid(serviceId)) {
        return res.status(400).json({
          success: false,
          message: "A valid service ID is required.",
        });
      }

      if (!appointmentDate || !DATE_REGEX.test(String(appointmentDate))) {
        return res.status(400).json({
          success: false,
          message: "Please select a valid appointment date (YYYY-MM-DD).",
        });
      }

      if (isPastDate(String(appointmentDate))) {
        return res.status(400).json({
          success: false,
          message: "Appointment date cannot be in the past.",
        });
      }

      if (!timeSlot || !TIME_SLOTS.includes(String(timeSlot))) {
        return res.status(400).json({
          success: false,
          message: "Please select a valid available time slot.",
        });
      }

      const service = await Service.findById(serviceId).lean();
      if (!service) {
        return res.status(404).json({
          success: false,
          message: "Salon service not found.",
        });
      }

      if (service.status !== "active") {
        return res.status(400).json({
          success: false,
          message:
            "This service is currently inactive and unavailable for booking.",
        });
      }

      // Prevent duplicate active appointments for the same date and time slot
      const existingConflict = await Appointment.findOne({
        appointmentDate: String(appointmentDate),
        timeSlot: String(timeSlot),
        status: { $in: ["pending", "confirmed"] },
      }).lean();

      if (existingConflict) {
        return res.status(409).json({
          success: false,
          message:
            "This date and time slot is already booked. Please choose another slot.",
        });
      }

      const appointment = await Appointment.create({
        serviceId: service._id,
        customerId: req.user._id,
        appointmentDate: String(appointmentDate),
        timeSlot: String(timeSlot),
        message: message ? String(message).trim().slice(0, 500) : "",
        servicePrice: service.price,
        paymentStatus: "unpaid",
        status: "pending",
      });

      const populated = await Appointment.findById(appointment._id)
        .populate("serviceId", "serviceName category image duration price status")
        .lean();

      res.status(201).json({
        success: true,
        message: "Appointment request submitted successfully.",
        data: populated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Customer: Get only logged-in customer's appointments
router.get(
  "/my",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const appointments = await Appointment.find({
        customerId: req.user._id,
      })
        .populate("serviceId", "serviceName category image duration price status")
        .sort({ createdAt: -1 })
        .lean();

      res.status(200).json({
        success: true,
        count: appointments.length,
        data: appointments,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Customer: Cancel own pending appointment request
router.patch(
  "/:id/cancel",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment ID.",
        });
      }

      const appointment = await Appointment.findById(id);
      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: "Appointment not found.",
        });
      }

      if (appointment.customerId.toString() !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: "You can only cancel your own appointment requests.",
        });
      }

      if (appointment.status !== "pending") {
        return res.status(400).json({
          success: false,
          message: `Cannot cancel an appointment that is already ${appointment.status}.`,
        });
      }

      appointment.status = "cancelled";
      await appointment.save();

      const populated = await Appointment.findById(appointment._id)
        .populate("serviceId", "serviceName category image duration price status")
        .lean();

      res.status(200).json({
        success: true,
        message: "Appointment request cancelled successfully.",
        data: populated,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Admin: Get all appointment requests
router.get("/", verifyJWT, requireRole("admin"), async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status === "pending" || status === "confirmed" || status === "cancelled") {
      filter.status = status;
    }

    const appointments = await Appointment.find(filter)
      .populate("serviceId", "serviceName category image duration price status")
      .populate("customerId", "name email image phone isBlocked")
      .sort({ createdAt: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: appointments.length,
      data: appointments,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Confirm pending or cancel pending/confirmed appointment
router.patch(
  "/:id/status",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid appointment ID.",
        });
      }

      if (status !== "confirmed" && status !== "cancelled") {
        return res.status(400).json({
          success: false,
          message: "Status must be either 'confirmed' or 'cancelled'.",
        });
      }

      const appointment = await Appointment.findById(id);
      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: "Appointment not found.",
        });
      }

      if (status === "confirmed") {
        if (appointment.status !== "pending") {
          return res.status(400).json({
            success: false,
            message: "Only pending appointments can be confirmed.",
          });
        }
      }

      if (status === "cancelled") {
        if (appointment.status === "cancelled") {
          return res.status(400).json({
            success: false,
            message: "Appointment is already cancelled.",
          });
        }
      }

      appointment.status = status;
      await appointment.save();

      const populated = await Appointment.findById(appointment._id)
        .populate("serviceId", "serviceName category image duration price status")
        .populate("customerId", "name email image phone isBlocked")
        .lean();

      res.status(200).json({
        success: true,
        message: `Appointment ${status} successfully.`,
        data: populated,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
