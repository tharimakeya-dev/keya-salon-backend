import express from "express";
import mongoose from "mongoose";
import { User } from "../models/User.js";
import { Appointment } from "../models/Appointment.js";
import { verifyJWT, requireRole } from "../middleware/auth.js";

const router = express.Router();

// Authenticated: Get current user's profile
router.get("/me", verifyJWT, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id)
      .select("name email image role isBlocked phone createdAt")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User profile not found.",
      });
    }

    res.status(200).json({
      success: true,
      data: user,
    });
  } catch (error) {
    next(error);
  }
});

// Authenticated: Update own permitted profile fields only (never role or isBlocked)
router.patch("/me", verifyJWT, async (req, res, next) => {
  try {
    const { name, image, phone } = req.body;
    const updates = {};

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (trimmed.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Full name must be at least 2 characters.",
        });
      }
      updates.name = trimmed;
    }

    if (image !== undefined) {
      updates.image = String(image).trim();
    }

    if (phone !== undefined) {
      updates.phone = String(phone).trim().slice(0, 30);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No permitted profile fields provided for update.",
      });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select("name email image role isBlocked phone createdAt")
      .lean();

    res.status(200).json({
      success: true,
      message: "Profile updated successfully.",
      data: updated,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: List all registered customers
router.get("/", verifyJWT, requireRole("admin"), async (req, res, next) => {
  try {
    const customers = await User.find({ role: "customer" })
      .select("name email image role isBlocked phone createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const appointmentCounts = await Appointment.aggregate([
      { $group: { _id: "$customerId", totalAppointments: { $sum: 1 } } },
    ]);

    const countMap = new Map(
      appointmentCounts.map((item) => [item._id.toString(), item.totalAppointments])
    );

    const data = customers.map((customer) => ({
      ...customer,
      totalAppointments: countMap.get(customer._id.toString()) || 0,
    }));

    res.status(200).json({
      success: true,
      count: data.length,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Get single customer details
router.get("/:id", verifyJWT, requireRole("admin"), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid user ID.",
      });
    }

    const user = await User.findById(id)
      .select("name email image role isBlocked phone createdAt")
      .lean();

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const totalAppointments = await Appointment.countDocuments({
      customerId: user._id,
    });

    res.status(200).json({
      success: true,
      data: {
        ...user,
        totalAppointments,
      },
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Block or unblock a registered customer
router.patch(
  "/:id/block",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid user ID.",
        });
      }

      if (id === req.user.id) {
        return res.status(400).json({
          success: false,
          message: "You cannot block your own account.",
        });
      }

      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }

      if (user.role === "admin") {
        return res.status(400).json({
          success: false,
          message: "Admin accounts cannot be blocked.",
        });
      }

      const nextBlocked =
        typeof req.body.isBlocked === "boolean"
          ? req.body.isBlocked
          : !user.isBlocked;

      user.isBlocked = nextBlocked;
      await user.save();

      res.status(200).json({
        success: true,
        message: nextBlocked
          ? "User has been blocked successfully."
          : "User has been unblocked successfully.",
        data: {
          _id: user._id,
          name: user.name,
          email: user.email,
          image: user.image,
          role: user.role,
          isBlocked: user.isBlocked,
          phone: user.phone,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
