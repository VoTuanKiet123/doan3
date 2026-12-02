const express = require("express");
const router = express.Router();

const {
  register,
  login,
  getMe,
  getProfile,
  updateProfile,
  updateAvatar,
  changePassword,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
} = require("../controllers/authController");

const { protect } = require("../middleware/auth");

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);

// ========== Quên mật khẩu (OTP qua Gmail) ==========
router.post("/forgot-password", forgotPassword);
router.post("/verify-reset-otp", verifyResetOtp);
router.post("/reset-password", resetPassword);

// ========== Hồ sơ tài khoản ==========
router.get("/profile", protect, getProfile);
router.put("/profile", protect, updateProfile);
router.put("/avatar", protect, updateAvatar);
router.put("/change-password", protect, changePassword);

module.exports = router;