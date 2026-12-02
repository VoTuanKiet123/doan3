const express = require("express");
const router = express.Router();

const {
  getBookings,
  getBookingById,
  createBooking,
  createFixedMonthlyBooking,
  previewFixedSchedule,
  getBookingsByBatch,
  cancelBookingByBatch,
  updateBookingStatus,
  cancelBooking,
  getBookingPaymentInfo,
  confirmBookingPayment,
  checkInBooking,
  checkInByCode,
  submitReview,
  getMyReviews,
  getReviewableBookings,
  getMyWallet,
} = require("../controllers/bookingController");

const { protect, adminOnly, adminOrPosStaff } = require("../middleware/auth");

// ========== Đặt sân vãng lai ==========
router.get("/", protect, getBookings);
router.get("/my-reviews", protect, getMyReviews);
router.get("/reviewable", protect, getReviewableBookings);
router.get("/batch/:batchId", protect, getBookingsByBatch);

// ========== Ví điện tử ==========
router.get("/my-wallet", protect, getMyWallet);

// Phải đặt các route cố định trước /:id
router.get("/:id", protect, getBookingById);
router.get("/:id/payment", protect, getBookingPaymentInfo);
router.post("/", protect, createBooking);

// ========== Đặt lịch cố định theo tháng ==========
router.post("/fixed-monthly", protect, createFixedMonthlyBooking);
router.post("/preview-fixed-schedule", protect, previewFixedSchedule);
router.put("/batch/:batchId/cancel", protect, cancelBookingByBatch);

// ========== Quản lý (admin + pos_staff) ==========
router.put("/check-in-code", protect, adminOrPosStaff, checkInByCode);
router.put("/:id/status", protect, adminOrPosStaff, updateBookingStatus);
router.delete("/:id", protect, cancelBooking);
router.put("/:id/payment/confirm", protect, adminOrPosStaff, confirmBookingPayment);

// ========== Check-in & Đánh giá (khách hàng) ==========
router.put("/:id/checkin", protect, checkInBooking);
router.post("/:id/review", protect, submitReview);

module.exports = router;