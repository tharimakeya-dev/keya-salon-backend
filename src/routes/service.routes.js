import express from "express";
import mongoose from "mongoose";
import { Service } from "../models/Service.js";
import { SERVICE_CATEGORIES } from "../constants/salon.js";
import { verifyJWT, requireRole } from "../middleware/auth.js";

const router = express.Router();

// Public: List all active services with search, category filter, and price sorting
router.get("/", async (req, res, next) => {
  try {
    const { search, category, sort, limit } = req.query;

    const filter = { status: "active" };

    if (search && typeof search === "string" && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.serviceName = { $regex: escaped, $options: "i" };
    }

    if (
      category &&
      typeof category === "string" &&
      category.trim() &&
      category.trim().toLowerCase() !== "all"
    ) {
      filter.category = category.trim();
    }

    let sortOption = { createdAt: -1 };
    if (sort === "price_asc") {
      sortOption = { price: 1, createdAt: -1 };
    } else if (sort === "price_desc") {
      sortOption = { price: -1, createdAt: -1 };
    }

    let query = Service.find(filter).sort(sortOption);

    const parsedLimit = Number(limit);
    if (!Number.isNaN(parsedLimit) && parsedLimit > 0) {
      query = query.limit(Math.min(parsedLimit, 100));
    }

    const services = await query.lean();

    res.status(200).json({
      success: true,
      count: services.length,
      data: services,
    });
  } catch (error) {
    next(error);
  }
});

// Public: List categories with active service counts
router.get("/categories", async (req, res, next) => {
  try {
    const counts = await Service.aggregate([
      { $match: { status: "active" } },
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]);

    const countMap = new Map(counts.map((c) => [c._id, c.count]));
    const data = SERVICE_CATEGORIES.map((name) => ({
      name,
      count: countMap.get(name) || 0,
    }));

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: List all services (both active and inactive)
router.get(
  "/admin/all",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const { search, category, status } = req.query;
      const filter = {};

      if (search && typeof search === "string" && search.trim()) {
        const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.serviceName = { $regex: escaped, $options: "i" };
      }

      if (category && typeof category === "string" && category !== "all") {
        filter.category = category;
      }

      if (status === "active" || status === "inactive") {
        filter.status = status;
      }

      const services = await Service.find(filter).sort({ createdAt: -1 }).lean();

      res.status(200).json({
        success: true,
        count: services.length,
        data: services,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Protected: Get single service details
router.get("/:id", verifyJWT, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID.",
      });
    }

    const service = await Service.findById(id).lean();
    if (!service) {
      return res.status(404).json({
        success: false,
        message: "Salon service not found.",
      });
    }

    res.status(200).json({
      success: true,
      data: service,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Create a new salon service
router.post("/", verifyJWT, requireRole("admin"), async (req, res, next) => {
  try {
    const { serviceName, category, description, price, duration, image, status } =
      req.body;

    const numericPrice = Number(price);
    const numericDuration = Number(duration);

    if (!serviceName?.trim() || !category?.trim() || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Service name, category, and description are required.",
      });
    }

    if (!SERVICE_CATEGORIES.includes(category.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid salon service category.",
      });
    }

    if (Number.isNaN(numericPrice) || numericPrice <= 0) {
      return res.status(400).json({
        success: false,
        message: "Price must be a positive number.",
      });
    }

    if (Number.isNaN(numericDuration) || numericDuration <= 0) {
      return res.status(400).json({
        success: false,
        message: "Estimated duration must be a positive number.",
      });
    }

    if (!image?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Service image upload is required.",
      });
    }

    const service = await Service.create({
      serviceName: serviceName.trim(),
      category: category.trim(),
      description: description.trim(),
      price: numericPrice,
      duration: Math.round(numericDuration),
      image: image.trim(),
      status: status === "inactive" ? "inactive" : "active",
    });

    res.status(201).json({
      success: true,
      message: "Salon service created successfully.",
      data: service,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Update an existing salon service
router.patch("/:id", verifyJWT, requireRole("admin"), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid service ID.",
      });
    }

    const existing = await Service.findById(id);
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: "Salon service not found.",
      });
    }

    const { serviceName, category, description, price, duration, image, status } =
      req.body;

    if (serviceName !== undefined) {
      if (!String(serviceName).trim()) {
        return res.status(400).json({
          success: false,
          message: "Service name cannot be empty.",
        });
      }
      existing.serviceName = String(serviceName).trim();
    }

    if (category !== undefined) {
      if (!SERVICE_CATEGORIES.includes(String(category).trim())) {
        return res.status(400).json({
          success: false,
          message: "Invalid service category.",
        });
      }
      existing.category = String(category).trim();
    }

    if (description !== undefined) {
      if (!String(description).trim()) {
        return res.status(400).json({
          success: false,
          message: "Description cannot be empty.",
        });
      }
      existing.description = String(description).trim();
    }

    if (price !== undefined) {
      const numericPrice = Number(price);
      if (Number.isNaN(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({
          success: false,
          message: "Price must be a positive number.",
        });
      }
      existing.price = numericPrice;
    }

    if (duration !== undefined) {
      const numericDuration = Number(duration);
      if (Number.isNaN(numericDuration) || numericDuration <= 0) {
        return res.status(400).json({
          success: false,
          message: "Estimated duration must be a positive number.",
        });
      }
      existing.duration = Math.round(numericDuration);
    }

    if (image !== undefined) {
      if (!String(image).trim()) {
        return res.status(400).json({
          success: false,
          message: "Service image cannot be empty.",
        });
      }
      existing.image = String(image).trim();
    }

    if (status !== undefined) {
      if (status !== "active" && status !== "inactive") {
        return res.status(400).json({
          success: false,
          message: "Status must be either 'active' or 'inactive'.",
        });
      }
      existing.status = status;
    }

    await existing.save();

    res.status(200).json({
      success: true,
      message: "Salon service updated successfully.",
      data: existing,
    });
  } catch (error) {
    next(error);
  }
});

// Admin: Toggle or set service status
router.patch(
  "/:id/status",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid service ID.",
        });
      }

      const service = await Service.findById(id);
      if (!service) {
        return res.status(404).json({
          success: false,
          message: "Salon service not found.",
        });
      }

      const { status } = req.body;
      if (status === "active" || status === "inactive") {
        service.status = status;
      } else {
        service.status = service.status === "active" ? "inactive" : "active";
      }

      await service.save();

      res.status(200).json({
        success: true,
        message: `Service ${service.status === "active" ? "activated" : "deactivated"} successfully.`,
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Admin: Delete a salon service
router.delete(
  "/:id",
  verifyJWT,
  requireRole("admin"),
  async (req, res, next) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          message: "Invalid service ID.",
        });
      }

      const deleted = await Service.findByIdAndDelete(id);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          message: "Salon service not found.",
        });
      }

      res.status(200).json({
        success: true,
        message: "Salon service deleted successfully.",
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
