import express from "express";
import { User } from "../models/User.js";
import { Service } from "../models/Service.js";
import { Appointment } from "../models/Appointment.js";
import { Transaction } from "../models/Transaction.js";
import { verifyJWT, requireRole } from "../middleware/auth.js";

const router = express.Router();

// Customer Dashboard Overview stats
router.get(
  "/customer",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const customerId = req.user._id;

      const [
        totalAppointments,
        pendingAppointments,
        confirmedAppointments,
        cancelledAppointments,
        recentAppointments,
      ] = await Promise.all([
        Appointment.countDocuments({ customerId }),
        Appointment.countDocuments({ customerId, status: "pending" }),
        Appointment.countDocuments({ customerId, status: "confirmed" }),
        Appointment.countDocuments({ customerId, status: "cancelled" }),
        Appointment.find({ customerId })
          .populate("serviceId", "serviceName category image duration")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
      ]);

      res.status(200).json({
        success: true,
        data: {
          totalAppointments,
          pendingAppointments,
          confirmedAppointments,
          cancelledAppointments,
          recentAppointments,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// Admin Dashboard Overview stats
router.get(
  "/admin",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const [
        totalCustomers,
        totalActiveServices,
        totalAppointments,
        pendingAppointments,
        confirmedAppointments,
        totalSuccessfulPayments,
        revenueAgg,
        recentAppointments,
      ] = await Promise.all([
        User.countDocuments({ role: "customer" }),
        Service.countDocuments({ status: "active" }),
        Appointment.countDocuments(),
        Appointment.countDocuments({ status: "pending" }),
        Appointment.countDocuments({ status: "confirmed" }),
        Transaction.countDocuments({ status: "paid" }),
        Transaction.aggregate([
          { $match: { status: "paid" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ]),
        Appointment.find()
          .populate("serviceId", "serviceName category")
          .populate("customerId", "name email")
          .sort({ createdAt: -1 })
          .limit(5)
          .lean(),
      ]);

      res.status(200).json({
        success: true,
        data: {
          totalCustomers,
          totalActiveServices,
          totalAppointments,
          pendingAppointments,
          confirmedAppointments,
          totalSuccessfulPayments,
          totalRevenue: revenueAgg[0]?.total || 0,
          recentAppointments,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
