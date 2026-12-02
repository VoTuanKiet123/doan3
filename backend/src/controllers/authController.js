const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { sendOtpEmail } = require("../services/emailService");

const OTP_EXPIRE_MS = 5 * 60 * 1000; // 5 phút
const OTP_COOLDOWN_MS = 60 * 1000; // Chờ 60 giây giữa các lần gửi lại
const MAX_OTP_ATTEMPTS = 5;

const hashOtp = (otp) =>
  crypto.createHash("sha256").update(String(otp)).digest("hex");

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE,
  });
};

// @desc    Đăng ký tài khoản (luôn ép cứng role = "user", không nhận role từ client)
// @route   POST /api/auth/register
const register = async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const phone = req.body.phone ? String(req.body.phone).trim() : "";

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập đầy đủ họ tên, email và mật khẩu",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: "Email đã được sử dụng" });
    }

    // Luôn tạo tài khoản thường; quyền pos_staff/admin chỉ được cấp từ trang Quản trị
    const user = await User.create({
      name,
      email,
      password,
      phone,
      role: "user",
    });

    const token = generateToken(user._id);

    res.status(201).json({
      success: true,
      message: "Đăng ký thành công",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar || "",
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Đăng nhập
// @route   POST /api/auth/login
const login = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const { password } = req.body;

    if (!email || !password) {
      return res
        .status(400)
        .json({ success: false, message: "Vui lòng nhập email và mật khẩu" });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res
        .status(401)
        .json({ success: false, message: "Email hoặc mật khẩu không đúng" });
    }

    const token = generateToken(user._id);

    res.json({
      success: true,
      message: "Đăng nhập thành công",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        avatar: user.avatar || "",
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy thông tin user hiện tại
// @route   GET /api/auth/me
const getMe = async (req, res) => {
  res.json({ success: true, user: req.user });
};

// @desc    Lấy thông tin hồ sơ tài khoản hiện tại
// @route   GET /api/auth/profile
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password");

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cập nhật thông tin cơ bản (Họ tên, SĐT)
// @route   PUT /api/auth/profile
const updateProfile = async (req, res) => {
  try {
    const { name, phone } = req.body;

    const trimmedName = String(name || "").trim();
    const trimmedPhone = String(phone || "").trim();

    if (!trimmedName || trimmedName.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Họ tên phải có ít nhất 2 ký tự",
      });
    }

    if (trimmedPhone && !/^(0|\+84)[0-9]{8,10}$/.test(trimmedPhone)) {
      return res.status(400).json({
        success: false,
        message: "Số điện thoại không hợp lệ (VD: 0912345678)",
      });
    }

    const user = await User.findById(req.user._id).select("-password");

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    user.name = trimmedName;
    user.phone = trimmedPhone;

    await user.save();

    res.json({
      success: true,
      message: "Cập nhật thông tin cá nhân thành công!",
      user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cập nhật hoặc xóa ảnh đại diện
// @route   PUT /api/auth/avatar
const updateAvatar = async (req, res) => {
  try {
    const { avatar } = req.body;

    if (avatar && typeof avatar === "string") {
      if (!avatar.startsWith("data:image/")) {
        return res.status(400).json({
          success: false,
          message: "Định dạng ảnh không hợp lệ",
        });
      }
      if (avatar.length > 400000) {
        return res.status(400).json({
          success: false,
          message: "Ảnh quá lớn, vui lòng chọn ảnh khác",
        });
      }
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatar || "" },
      { new: true }
    ).select("-password");

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    res.json({
      success: true,
      message: avatar
        ? "Cập nhật ảnh đại diện thành công!"
        : "Đã xóa ảnh đại diện",
      user,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Đổi mật khẩu
// @route   PUT /api/auth/change-password
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới",
      });
    }

    if (String(newPassword).length < 6) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới phải có ít nhất 6 ký tự",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới phải khác mật khẩu hiện tại",
      });
    }

    const user = await User.findById(req.user._id).select("+password");

    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy tài khoản" });
    }

    const isMatch = await user.comparePassword(currentPassword);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu hiện tại không chính xác",
      });
    }

    user.password = newPassword;
    await user.save();

    res.json({
      success: true,
      message: "Đổi mật khẩu thành công!",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Gửi mã OTP 6 số qua Gmail để đặt lại mật khẩu
// @route   POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!email) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập địa chỉ email",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetOtpHash +resetOtpExpires +resetOtpAttempts +resetOtpLastSentAt"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy tài khoản với email này",
      });
    }

    // Chống spam gửi lại quá nhanh (60 giây)
    if (
      user.resetOtpLastSentAt &&
      Date.now() - new Date(user.resetOtpLastSentAt).getTime() < OTP_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (OTP_COOLDOWN_MS -
          (Date.now() - new Date(user.resetOtpLastSentAt).getTime())) /
          1000
      );
      return res.status(429).json({
        success: false,
        message: `Vui lòng chờ ${waitSec} giây trước khi gửi lại mã OTP`,
      });
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    user.resetOtpHash = hashOtp(otp);
    user.resetOtpExpires = new Date(Date.now() + OTP_EXPIRE_MS);
    user.resetOtpAttempts = 0;
    user.resetOtpLastSentAt = new Date();
    await user.save();

    // Log dự phòng trong terminal (hữu ích khi demo nếu mạng chậm)
    console.log(`[BadmintonHub OTP] ${email} -> ${otp}`);

    try {
      await sendOtpEmail({ to: user.email, name: user.name, otp });
    } catch (mailErr) {
      // Hủy mã vừa tạo nếu gửi mail thất bại
      user.resetOtpHash = null;
      user.resetOtpExpires = null;
      user.resetOtpLastSentAt = null;
      await user.save();

      console.error("Lỗi gửi Gmail OTP:", mailErr.message);
      return res.status(500).json({
        success: false,
        message:
          "Không thể gửi email OTP. Kiểm tra lại GMAIL_USER / GMAIL_APP_PASSWORD trong .env",
      });
    }

    res.json({
      success: true,
      message: "Đã gửi mã OTP 6 số đến email của bạn (hiệu lực 5 phút)",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Xác thực mã OTP 6 số trước khi cho đặt mật khẩu mới
// @route   POST /api/auth/verify-reset-otp
const verifyResetOtp = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập đúng mã OTP gồm 6 chữ số",
      });
    }

    const user = await User.findOne({ email }).select(
      "+resetOtpHash +resetOtpExpires +resetOtpAttempts"
    );

    if (!user || !user.resetOtpHash || !user.resetOtpExpires) {
      return res.status(400).json({
        success: false,
        message: "Mã OTP không tồn tại hoặc đã được sử dụng",
      });
    }

    if (Date.now() > new Date(user.resetOtpExpires).getTime()) {
      return res.status(400).json({
        success: false,
        message: "Mã OTP đã hết hạn, vui lòng yêu cầu gửi lại mã mới",
      });
    }

    if ((user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Bạn đã nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới",
      });
    }

    if (hashOtp(otp) !== user.resetOtpHash) {
      user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
      await user.save();
      const left = MAX_OTP_ATTEMPTS - user.resetOtpAttempts;
      return res.status(400).json({
        success: false,
        message:
          left > 0
            ? `Mã OTP không chính xác (còn ${left} lần thử)`
            : "Bạn đã nhập sai OTP quá 5 lần. Vui lòng gửi lại mã mới",
      });
    }

    res.json({
      success: true,
      message: "Xác thực OTP thành công! Vui lòng đặt mật khẩu mới",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Đặt lại mật khẩu mới bằng OTP 6 số
// @route   POST /api/auth/reset-password
const resetPassword = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();
    const newPassword = String(req.body.newPassword || "");

    if (!email || !/^\d{6}$/.test(otp)) {
      return res.status(400).json({
        success: false,
        message: "Email hoặc mã OTP không hợp lệ",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới phải có ít nhất 6 ký tự",
      });
    }

    const user = await User.findOne({ email }).select(
      "+password +resetOtpHash +resetOtpExpires +resetOtpAttempts"
    );

    if (!user || !user.resetOtpHash || !user.resetOtpExpires) {
      return res.status(400).json({
        success: false,
        message: "Phiên đặt lại mật khẩu không hợp lệ, vui lòng gửi lại OTP",
      });
    }

    if (Date.now() > new Date(user.resetOtpExpires).getTime()) {
      return res.status(400).json({
        success: false,
        message: "Mã OTP đã hết hạn, vui lòng gửi lại mã mới",
      });
    }

    if ((user.resetOtpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        success: false,
        message: "Mã OTP đã bị khóa do nhập sai quá nhiều lần",
      });
    }

    if (hashOtp(otp) !== user.resetOtpHash) {
      user.resetOtpAttempts = (user.resetOtpAttempts || 0) + 1;
      await user.save();
      return res.status(400).json({
        success: false,
        message: "Mã OTP không chính xác",
      });
    }

    // Cập nhật mật khẩu mới (pre-save tự hash) & xóa sạch OTP
    user.password = newPassword;
    user.resetOtpHash = null;
    user.resetOtpExpires = null;
    user.resetOtpAttempts = 0;
    user.resetOtpLastSentAt = null;
    await user.save();

    res.json({
      success: true,
      message: "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.",
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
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
};