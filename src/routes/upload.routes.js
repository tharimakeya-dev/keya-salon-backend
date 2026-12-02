import express from "express";
import multer from "multer";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB
  },
  fileFilter: (req, file, cb) => {
    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (!allowed.includes(file.mimetype)) {
      const error = new Error(
        "Invalid image format. Only JPEG, PNG, WebP, and GIF are allowed."
      );
      error.statusCode = 400;
      return cb(error);
    }
    cb(null, true);
  },
});

router.post("/image", upload.single("image"), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image file provided.",
      });
    }

    const apiKey = process.env.IMGBB_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        success: false,
        message: "ImgBB API key is not configured on the server.",
      });
    }

    const base64Image = req.file.buffer.toString("base64");
    const formData = new URLSearchParams();
    formData.append("image", base64Image);

    const response = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formData.toString(),
      }
    );

    const result = await response.json();

    if (!response.ok || !result?.success || !result?.data?.url) {
      return res.status(502).json({
        success: false,
        message:
          result?.error?.message ||
          "Failed to upload image to ImgBB. Please try again.",
      });
    }

    res.status(200).json({
      success: true,
      data: {
        url: result.data.display_url || result.data.url,
        deleteUrl: result.data.delete_url || "",
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
