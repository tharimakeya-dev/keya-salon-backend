import express from "express";
import mongoose from "mongoose";
import Stripe from "stripe";
import { Appointment } from "../models/Appointment.js";
import { Transaction } from "../models/Transaction.js";
import { verifyJWT, requireRole } from "../middleware/auth.js";

const router = express.Router();

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("STRIPE_SECRET_KEY environment variable is not configured.");
  }
  return new Stripe(key);
}

// Verified Stripe Webhook Handler (must be mounted with express.raw BEFORE express.json)
export async function handleStripeWebhook(req, res) {
  const sig = req.headers["stripe-signature"];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!sig || !webhookSecret) {
    return res
      .status(400)
      .send("Missing Stripe signature header or webhook secret.");
  }

  let event;
  try {
    const stripe = getStripeClient();
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error("Stripe webhook signature verification failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object;

      if (session.payment_status === "paid") {
        const appointmentId = session.metadata?.appointmentId;
        const customerId = session.metadata?.customerId;

        if (
          appointmentId &&
          customerId &&
          mongoose.Types.ObjectId.isValid(appointmentId) &&
          mongoose.Types.ObjectId.isValid(customerId)
        ) {
          await Appointment.findByIdAndUpdate(appointmentId, {
            $set: { paymentStatus: "paid" },
          });

          await Transaction.findOneAndUpdate(
            { stripeSessionId: session.id },
            {
              $setOnInsert: {
                appointmentId,
                customerId,
                amount: Number(((session.amount_total || 0) / 100).toFixed(2)),
                currency: (session.currency || "usd").toLowerCase(),
                stripeSessionId: session.id,
                createdAt: new Date(),
              },
              $set: {
                status: "paid",
              },
            },
            { upsert: true, new: true }
          );
        }
      }
    } else if (
      event.type === "checkout.session.async_payment_failed" ||
      event.type === "checkout.session.expired"
    ) {
      const session = event.data.object;
      const appointmentId = session.metadata?.appointmentId;
      const customerId = session.metadata?.customerId;

      if (
        appointmentId &&
        customerId &&
        mongoose.Types.ObjectId.isValid(appointmentId) &&
        mongoose.Types.ObjectId.isValid(customerId)
      ) {
        await Transaction.findOneAndUpdate(
          { stripeSessionId: session.id },
          {
            $setOnInsert: {
              appointmentId,
              customerId,
              amount: Number(((session.amount_total || 0) / 100).toFixed(2)),
              currency: (session.currency || "usd").toLowerCase(),
              stripeSessionId: session.id,
              status: "failed",
              createdAt: new Date(),
            },
          },
          { upsert: true, new: true }
        );
      }
    }

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing error:", error);
    return res.status(500).json({ received: false });
  }
}

// Customer: Create Stripe Checkout Session for a confirmed & unpaid appointment
router.post(
  "/create-checkout-session",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const { appointmentId } = req.body;

      if (!appointmentId || !mongoose.Types.ObjectId.isValid(appointmentId)) {
        return res.status(400).json({
          success: false,
          message: "Valid appointment ID is required.",
        });
      }

      const appointment = await Appointment.findById(appointmentId).populate(
        "serviceId",
        "serviceName category image duration"
      );

      if (!appointment) {
        return res.status(404).json({
          success: false,
          message: "Appointment not found.",
        });
      }

      if (appointment.customerId.toString() !== req.user.id) {
        return res.status(403).json({
          success: false,
          message: "You can only pay for your own appointments.",
        });
      }

      if (appointment.status !== "confirmed") {
        return res.status(400).json({
          success: false,
          message:
            "Only confirmed appointments can be paid. Please wait for admin confirmation.",
        });
      }

      if (appointment.paymentStatus === "paid") {
        return res.status(400).json({
          success: false,
          message: "This appointment has already been paid.",
        });
      }

      const stripe = getStripeClient();
      const allowedClientUrls = (
        process.env.CLIENT_URL || "http://localhost:3000"
      )
        .split(",")
        .map((u) => u.trim().replace(/\/$/, ""))
        .filter(Boolean);
      const requestOrigin = (req.headers.origin || "").replace(/\/$/, "");
      const clientUrl = allowedClientUrls.includes(requestOrigin)
        ? requestOrigin
        : allowedClientUrls[0] || "http://localhost:3000";

      const serviceName =
        appointment.serviceId?.serviceName || "Keya Salon Service";
      const serviceCategory = appointment.serviceId?.category || "Salon Service";

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        customer_email: req.user.email,
        line_items: [
          {
            price_data: {
              currency: "usd",
              unit_amount: Math.round(appointment.servicePrice * 100),
              product_data: {
                name: serviceName,
                description: `${serviceCategory} — ${appointment.appointmentDate} at ${appointment.timeSlot}`,
                images: appointment.serviceId?.image
                  ? [appointment.serviceId.image]
                  : undefined,
              },
            },
            quantity: 1,
          },
        ],
        metadata: {
          appointmentId: appointment._id.toString(),
          customerId: req.user.id,
          serviceId: appointment.serviceId?._id?.toString() || "",
        },
        success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${clientUrl}/payment/cancel?appointmentId=${appointment._id.toString()}`,
      });

      res.status(200).json({
        success: true,
        data: {
          url: session.url,
          sessionId: session.id,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// Customer: Read-only lookup of verified webhook transaction by Stripe Checkout Session ID
router.get(
  "/session/:sessionId",
  verifyJWT,
  requireRole("customer"),
  async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      if (!sessionId) {
        return res.status(400).json({
          success: false,
          message: "Stripe session ID is required.",
        });
      }

      const transaction = await Transaction.findOne({
        stripeSessionId: sessionId,
        customerId: req.user._id,
      })
        .populate({
          path: "appointmentId",
          populate: {
            path: "serviceId",
            select: "serviceName category image duration",
          },
        })
        .lean();

      if (!transaction) {
        return res.status(200).json({
          success: true,
          verified: false,
          data: null,
          message: "Waiting for Stripe webhook payment confirmation.",
        });
      }

      res.status(200).json({
        success: true,
        verified: transaction.status === "paid",
        data: transaction,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Admin: Read-only list of all transactions (no manual modification allowed)
router.get(
  "/transactions",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const transactions = await Transaction.find()
        .populate("customerId", "name email image")
        .populate({
          path: "appointmentId",
          select: "appointmentDate timeSlot status paymentStatus serviceId",
          populate: {
            path: "serviceId",
            select: "serviceName category",
          },
        })
        .sort({ createdAt: -1 })
        .lean();

      res.status(200).json({
        success: true,
        count: transactions.length,
        data: transactions,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
