const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const {
  getCourts,
  getCourtById,
  createCourt,
  updateCourt,
  deleteCourt,
} = require("../controllers/courtController");
const { getCourtReviews } = require("../controllers/bookingController");
const { protect, adminOnly } = require("../middleware/auth");

const UPLOADS_DIR = path.join(__dirname, "../../uploads");

// Cấu hình multer: tự tạo thư mục uploads nếu chưa có
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, "court-" + uniqueSuffix + ext);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedExt = /\.(jpeg|jpg|png|gif|webp)$/i;
  const allowedMime = /^image\/(jpeg|jpg|png|gif|webp)$/i;
  const extOk = allowedExt.test(path.extname(file.originalname));
  const mimeOk = allowedMime.test(file.mimetype);
  if (extOk && mimeOk) {
    cb(null, true);
  } else {
    cb(new Error("Chỉ chấp nhận file ảnh (JPG, PNG, GIF, WebP)"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB/ảnh
});

// Wrapper bắt lỗi multer để trả HTTP 400 kèm thông báo rõ ràng
const handleCourtUpload = (req, res, next) => {
  upload.array("images", 10)(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({
          success: false,
          message: "Kích thước ảnh vượt quá giới hạn tối đa 5MB/ảnh",
        });
      }
      if (err.code === "LIMIT_UNEXPECTED_FILE") {
        return res.status(400).json({
          success: false,
          message: "Tối đa chỉ được tải lên 10 ảnh cùng lúc",
        });
      }
      return res.status(400).json({ success: false, message: err.message });
    }
    return res.status(400).json({
      success: false,
      message: err.message || "Lỗi tải ảnh lên",
    });
  });
};

router.get("/", getCourts);
router.get("/:id", getCourtById);
router.get("/:id/reviews", getCourtReviews);
router.post("/", protect, adminOnly, handleCourtUpload, createCourt);
router.put("/:id", protect, adminOnly, handleCourtUpload, updateCourt);
router.delete("/:id", protect, adminOnly, deleteCourt);

module.exports = router;
