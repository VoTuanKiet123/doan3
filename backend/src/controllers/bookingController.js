const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Court = require("../models/Court");
const User = require("../models/User");
const ServiceOrder = require("../models/ServiceOrder");
const {
  isSlotBlocked,
  getBlockingInfo,
} = require("../services/maintenanceService");
const { getPriceForBooking } = require("../services/pricingService");
const {
  generateFixedScheduleDates,
  bulkCheckConflicts,
} = require("../services/scheduleService");
const {
  cancelPendingServiceOrdersForBooking,
} = require("./serviceOrderController");
const { sendBookingTicketEmail } = require("../services/emailService");
const crypto = require("crypto");

const HOLD_MINUTES = 15;
const MAX_MONTHLY_REFUNDS = 3; // Tối đa 3 lượt hủy có hoàn tiền vào ví / tháng

const VIETQR_CONFIG = {
  bankId: process.env.VIETQR_BANK_ID || "MB",
  bankName: process.env.VIETQR_BANK_NAME || "MB Bank",
  accountNumber: process.env.VIETQR_ACCOUNT_NUMBER || "",
  accountName: process.env.VIETQR_ACCOUNT_NAME || "",
};

const buildCheckInCode = (id) =>
  `BHUB-${String(id).slice(-6).toUpperCase()}`;

// Gửi vé QR Check-in qua Gmail chạy nền (không làm chậm API)
const triggerBookingTicketEmail = (booking) => {
  if (!booking) return;
  booking
    .populate([
      { path: "user", select: "name email" },
      { path: "court", select: "name" },
    ])
    .then((populated) =>
      sendBookingTicketEmail({
        to: populated.user?.email,
        customerName: populated.user?.name,
        courtName: populated.court?.name,
        date: populated.date,
        startTime: populated.startTime,
        endTime: populated.endTime,
        totalPrice: populated.totalPrice,
        walletUsed: populated.walletUsed || 0,
        checkInCode: populated.checkInCode || buildCheckInCode(populated._id),
      }),
    )
    .catch((err) => console.error("Lỗi gửi email vé Check-in:", err.message));
};

const extractUserId = (doc, field = "user") => {
  if (!doc) return "";
  const raw =
    (typeof doc.populated === "function" && doc.populated(field)) ||
    doc[field]?._id ||
    doc[field];
  return String(raw || "");
};

// ============ HELPERS ============

// Lấy Date theo múi giờ Việt Nam
const getVietnamTime = () => {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }),
  );
};

// Đếm số lần khách đã được hoàn tiền hủy sân trong tháng hiện tại (theo giờ VN)
const getMonthlyRefundUsedCount = async (userId) => {
  const vnNow = getVietnamTime();
  const monthStart = new Date(
    Date.UTC(vnNow.getFullYear(), vnNow.getMonth(), 1, -7, 0, 0),
  );
  const monthEnd = new Date(
    Date.UTC(vnNow.getFullYear(), vnNow.getMonth() + 1, 1, -7, 0, 0),
  );

  return Booking.countDocuments({
    user: userId,
    refundToWallet: true,
    refundAmount: { $gt: 0 },
    cancelledAt: { $gte: monthStart, $lt: monthEnd },
  });
};

// Cộng tiền vào ví nội bộ của user + ghi lịch sử giao dịch
const creditUserWallet = async ({ userId, amount, description, bookingId }) => {
  const credit = Math.max(0, Math.round(Number(amount) || 0));
  if (!userId || credit <= 0) return null;

  const updated = await User.findByIdAndUpdate(
    userId,
    { $inc: { walletBalance: credit } },
    { new: true },
  );
  if (!updated) return null;

  await User.findByIdAndUpdate(userId, {
    $push: {
      walletTransactions: {
        $each: [
          {
            type: "refund",
            amount: credit,
            balanceAfter: updated.walletBalance,
            description,
            booking: bookingId || null,
            createdAt: new Date(),
          },
        ],
        $position: 0,
        $slice: 50,
      },
    },
  });

  return updated.walletBalance;
};

// Trừ tiền ví nội bộ an toàn (atomic check tránh âm ví) + ghi lịch sử giao dịch
const debitUserWallet = async ({ userId, amount, description, bookingId }) => {
  const debit = Math.max(0, Math.round(Number(amount) || 0));
  if (!userId || debit <= 0) return { ok: true, balanceAfter: null };

  const updated = await User.findOneAndUpdate(
    { _id: userId, walletBalance: { $gte: debit } },
    { $inc: { walletBalance: -debit } },
    { new: true },
  );
  if (!updated) {
    return { ok: false, balanceAfter: null };
  }

  await User.findByIdAndUpdate(userId, {
    $push: {
      walletTransactions: {
        $each: [
          {
            type: "payment",
            amount: -debit,
            balanceAfter: updated.walletBalance,
            description,
            booking: bookingId || null,
            createdAt: new Date(),
          },
        ],
        $position: 0,
        $slice: 50,
      },
    },
  });

  return { ok: true, balanceAfter: updated.walletBalance };
};

// Lấy danh sách tóm tắt các đơn dịch vụ Chờ TT gắn với booking để nhắc lúc Check-in
const getPendingServiceOrdersSummary = async (bookingId) => {
  const pendingOrders = await ServiceOrder.find({
    booking: bookingId,
    status: "pending",
  })
    .select("orderNumber totalAmount totalDeposit items")
    .lean();

  return pendingOrders.map((o) => ({
    _id: o._id,
    orderNumber: o.orderNumber,
    totalAmount: Number(o.totalAmount || 0),
    totalDeposit: Number(o.totalDeposit || 0),
    itemCount: (o.items || []).reduce((s, i) => s + (i.quantity || 1), 0),
  }));
};

// Tính hạng thành viên & mức giảm tự động theo tổng chi tiêu đã xác nhận
const getUserLoyaltyInfo = async (userId) => {
  const objectId = new mongoose.Types.ObjectId(String(userId));
  const stats = await Booking.aggregate([
    { $match: { user: objectId, status: "confirmed" } },
    {
      $group: {
        _id: "$user",
        totalSpent: { $sum: "$totalPrice" },
        bookingCount: { $sum: 1 },
      },
    },
  ]);

  const totalSpent = stats[0]?.totalSpent || 0;
  const bookingCount = stats[0]?.bookingCount || 0;

  if (totalSpent >= 2000000) {
    return {
      tier: "Vàng",
      discountPercent: 10,
      totalSpent,
      bookingCount,
      nextTier: null,
      nextTierTarget: 2000000,
      remainingToNext: 0,
    };
  }
  if (totalSpent >= 500000) {
    return {
      tier: "Bạc",
      discountPercent: 5,
      totalSpent,
      bookingCount,
      nextTier: "Vàng",
      nextTierTarget: 2000000,
      remainingToNext: 2000000 - totalSpent,
    };
  }
  return {
    tier: "Đồng",
    discountPercent: 0,
    totalSpent,
    bookingCount,
    nextTier: "Bạc",
    nextTierTarget: 500000,
    remainingToNext: 500000 - totalSpent,
  };
};

// Tính chính sách hoàn tiền & cập nhật paymentStatus khi hủy
const applyCancellationRefund = (booking) => {
  const [sh, sm] = String(booking.startTime || "00:00")
    .split(":")
    .map(Number);
  const startIso = `${booking.date}T${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}:00+07:00`;
  const hoursLeft =
    (new Date(startIso).getTime() - Date.now()) / (1000 * 60 * 60);

  let refundPercent = 0;
  let refundAmount = 0;

  if (booking.status === "confirmed" || booking.paymentStatus === "paid") {
    if (hoursLeft >= 24) {
      refundPercent = 100;
      booking.paymentStatus = "refunded";
    } else if (hoursLeft >= 2) {
      refundPercent = 50;
      booking.paymentStatus = "partially_refunded";
    } else {
      refundPercent = 0;
    }

    const rawRefund = (Number(booking.totalPrice || 0) * refundPercent) / 100;
    refundAmount =
      refundPercent === 100
        ? Number(booking.totalPrice || 0)
        : Math.round(rawRefund / 1000) * 1000;
  }

  return { hoursLeft, refundPercent, refundAmount };
};

// Validate khung giờ (dùng chung casual & fixed_monthly)
const validateTimeSlot = (startTime, endTime) => {
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
  if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
    return {
      valid: false,
      message: "Định dạng thời gian không hợp lệ (HH:mm)",
    };
  }

  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;

  if (endMin <= startMin) {
    return { valid: false, message: "Giờ kết thúc phải sau giờ bắt đầu" };
  }

  const OPEN = 6 * 60; // 06:00
  const CLOSE = 22 * 60; // 22:00
  if (startMin < OPEN || endMin > CLOSE) {
    return {
      valid: false,
      message: "Thời gian đặt sân phải trong giờ 06:00 - 22:00",
    };
  }

  return { valid: true, startMin, endMin };
};

// Validate ngày không trong quá khứ
const validateNotPast = (dateStr, startMin) => {
  const vnNow = getVietnamTime();
  const y = vnNow.getFullYear();
  const m = String(vnNow.getMonth() + 1).padStart(2, "0");
  const d = String(vnNow.getDate()).padStart(2, "0");
  const todayStr = `${y}-${m}-${d}`;

  if (dateStr < todayStr) {
    return { valid: false, message: "Không thể đặt sân trong quá khứ" };
  }
  if (dateStr === todayStr) {
    const curMin = vnNow.getHours() * 60 + vnNow.getMinutes();
    if (startMin <= curMin) {
      return {
        valid: false,
        message: "Giờ bắt đầu phải sau thời điểm hiện tại",
      };
    }
  }
  return { valid: true };
};

const checkMaintenanceConflict = async (courtId, date, startTime, endTime) => {
  const r = await isSlotBlocked(courtId, date, startTime, endTime);
  return {
    conflict: r.blocked,
    maintenance: r.window,
    suspended: r.reason === "suspended",
  };
};

// ============ CONTROLLER: VÍ NỘI BỘ ============

// @desc    Lấy thông tin ví nội bộ, lịch sử giao dịch & hạn mức hoàn tiền tháng
// @route   GET /api/bookings/my-wallet
const getMyWallet = async (req, res) => {
  try {
    const [user, monthlyRefundUsed] = await Promise.all([
      User.findById(req.user._id).select("walletBalance walletTransactions"),
      getMonthlyRefundUsedCount(req.user._id),
    ]);

    res.json({
      success: true,
      wallet: {
        balance: Number(user?.walletBalance || 0),
        monthlyRefundUsed,
        monthlyRefundLimit: MAX_MONTHLY_REFUNDS,
        monthlyRefundRemaining: Math.max(
          0,
          MAX_MONTHLY_REFUNDS - monthlyRefundUsed,
        ),
        transactions: user?.walletTransactions || [],
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============ CONTROLLER: CRUD CƠ BẢN ============

// @desc    Lấy danh sách booking + hạng thành viên + thông tin ví nội bộ
// @route   GET /api/bookings
const getBookings = async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== "admin" && req.user.role !== "pos_staff") {
      query.user = req.user._id;
    }
    const [bookings, loyalty, user, monthlyRefundUsed] = await Promise.all([
      Booking.find(query)
        .populate("user", "name email phone")
        .populate("court", "name pricePerHour")
        .sort({ createdAt: -1 }),
      getUserLoyaltyInfo(req.user._id),
      User.findById(req.user._id).select("walletBalance"),
      getMonthlyRefundUsedCount(req.user._id),
    ]);

    res.json({
      success: true,
      count: bookings.length,
      bookings,
      loyalty,
      wallet: {
        balance: Number(user?.walletBalance || 0),
        monthlyRefundUsed,
        monthlyRefundLimit: MAX_MONTHLY_REFUNDS,
        monthlyRefundRemaining: Math.max(
          0,
          MAX_MONTHLY_REFUNDS - monthlyRefundUsed,
        ),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy chi tiết booking
// @route   GET /api/bookings/:id
const getBookingById = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate("user", "name email phone")
      .populate("court", "name pricePerHour");
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }
    if (
      extractUserId(booking, "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền truy cập" });
    }
    res.json({ success: true, booking });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const generatePaymentInfo = ({
  bookingId,
  court,
  date,
  startTime,
  endTime,
  totalPrice,
}) => {
  const shortCode = bookingId
    ? String(bookingId).slice(-6).toUpperCase()
    : `${date.replace(/-/g, "").slice(-4)}${startTime.replace(":", "")}`;
  const description = `BHUB ${shortCode}`;
  const amount = Math.max(0, Math.round(Number(totalPrice) || 0));
  const qrImageUrl = `https://img.vietqr.io/image/${VIETQR_CONFIG.bankId}-${VIETQR_CONFIG.accountNumber}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(description)}&accountName=${encodeURIComponent(VIETQR_CONFIG.accountName)}`;
  const qrText = `BANK:${VIETQR_CONFIG.bankId};ACCOUNT:${VIETQR_CONFIG.accountNumber};NAME:${VIETQR_CONFIG.accountName};AMOUNT:${amount};NOTE:${description}`;

  return {
    bankName: VIETQR_CONFIG.bankName,
    accountNumber: VIETQR_CONFIG.accountNumber,
    accountName: VIETQR_CONFIG.accountName,
    amount,
    description,
    qrText,
    qrImageUrl,
  };
};

const cleanupExpiredPendingBookings = async () => {
  const now = getVietnamTime();
  const expiredBookings = await Booking.find({
    status: "pending",
    expiresAt: { $lte: now },
  }).select("_id user walletUsed checkInCode");

  if (expiredBookings.length === 0) return 0;

  const expiredIds = expiredBookings.map((b) => b._id);
  const result = await Booking.updateMany(
    {
      _id: { $in: expiredIds },
      status: "pending",
    },
    {
      $set: {
        status: "cancelled",
        note: "Hết hạn giữ chỗ tự động",
      },
    },
  );

  for (const b of expiredBookings) {
    await cancelPendingServiceOrdersForBooking(b._id);
    // Hoàn lại phần tiền ví đã tạm trừ nếu đơn hết hạn giữ chỗ
    if (b.walletUsed > 0) {
      const code = b.checkInCode || buildCheckInCode(b._id);
      await creditUserWallet({
        userId: extractUserId(b, "user"),
        amount: b.walletUsed,
        description: `Hoàn tiền ví do hết hạn giữ chỗ ${code}`,
        bookingId: b._id,
      });
    }
  }

  return result.modifiedCount || 0;
};

// @desc    Lấy thông tin thanh toán VietQR động cho booking (tính đúng phần còn thiếu sau khi trừ ví)
// @route   GET /api/bookings/:id/payment
const getBookingPaymentInfo = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate(
      "court",
      "name pricePerHour",
    );
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }
    if (
      extractUserId(booking, "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền truy cập" });
    }

    const amountToPay =
      booking.walletUsed > 0
        ? Math.max(
            0,
            Number(booking.totalPrice || 0) - Number(booking.walletUsed || 0),
          )
        : Number(booking.totalPrice || 0);

    if (
      !booking.paymentInfo ||
      !booking.paymentInfo.qrImageUrl ||
      booking.paymentInfo.accountNumber !== VIETQR_CONFIG.accountNumber ||
      Number(booking.paymentInfo.amount) !== amountToPay
    ) {
      booking.paymentInfo = generatePaymentInfo({
        bookingId: booking._id,
        court: booking.court,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        totalPrice: amountToPay,
      });
      if (!booking.checkInCode) {
        booking.checkInCode = buildCheckInCode(booking._id);
      }
      await booking.save();
    }

    res.json({
      success: true,
      paymentInfo: booking.paymentInfo,
      checkInCode: booking.checkInCode || buildCheckInCode(booking._id),
      expiresAt: booking.expiresAt,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      walletUsed: booking.walletUsed || 0,
      payableAmount: amountToPay,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Xác nhận đã thanh toán VietQR cho booking
// @route   PUT /api/bookings/:id/payment/confirm
const confirmBookingPayment = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate(
      "court",
      "name pricePerHour",
    );
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }
    if (
      extractUserId(booking, "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền truy cập" });
    }
    if (booking.status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Booking không ở trạng thái chờ thanh toán",
      });
    }
    if (booking.expiresAt && booking.expiresAt <= getVietnamTime()) {
      booking.status = "cancelled";
      await booking.save();
      await cancelPendingServiceOrdersForBooking(booking._id);
      if (booking.walletUsed > 0) {
        const code = booking.checkInCode || buildCheckInCode(booking._id);
        await creditUserWallet({
          userId: extractUserId(booking, "user"),
          amount: booking.walletUsed,
          description: `Hoàn tiền ví do hết hạn giữ chỗ ${code}`,
          bookingId: booking._id,
        });
      }
      return res.status(410).json({
        success: false,
        message: "Giữ chỗ đã hết hạn",
      });
    }

    booking.status = "confirmed";
    booking.paymentStatus = "paid";
    booking.expiresAt = null;
    if (!booking.checkInCode) {
      booking.checkInCode = buildCheckInCode(booking._id);
    }
    await booking.save();

    triggerBookingTicketEmail(booking);

    res.json({
      success: true,
      message: "Thanh toán VietQR thành công! Đã cấp mã vé QR Check-in.",
      booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cập nhật trạng thái booking (admin) — đồng bộ hoàn tiền vào ví & hủy dịch vụ khi hủy
// @route   PUT /api/bookings/:id/status
const updateBookingStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }

    if (status === "cancelled") {
      if (booking.status === "cancelled") {
        return res.status(400).json({
          success: false,
          message: "Lịch đặt sân này đã được hủy trước đó",
        });
      }
      if (
        booking.checkedIn ||
        booking.status === "checked_in" ||
        booking.status === "checked_out"
      ) {
        return res.status(400).json({
          success: false,
          message: "Không thể hủy lịch đã check-in hoặc đã hoàn thành",
        });
      }

      const bookingUserId = extractUserId(booking, "user");
      const wasPendingWithWallet =
        booking.status === "pending" && Number(booking.walletUsed || 0) > 0;
      const { refundPercent, refundAmount } = applyCancellationRefund(booking);

      booking.status = "cancelled";
      booking.expiresAt = null;
      booking.cancelledAt = getVietnamTime();
      booking.refundPercent = refundPercent;
      booking.refundAmount = refundAmount;
      booking.refundToWallet = refundAmount > 0;
      await booking.save();

      const code = booking.checkInCode || buildCheckInCode(booking._id);
      let newWalletBalance = null;

      if (wasPendingWithWallet) {
        newWalletBalance = await creditUserWallet({
          userId: bookingUserId,
          amount: booking.walletUsed,
          description: `Hoàn lại tiền ví tạm trừ đơn ${code}`,
          bookingId: booking._id,
        });
      } else if (refundAmount > 0) {
        newWalletBalance = await creditUserWallet({
          userId: bookingUserId,
          amount: refundAmount,
          description: `Hoàn ${refundPercent}% tiền hủy sân ${code} vào ví`,
          bookingId: booking._id,
        });
      }

      const { cancelledCount: cancelledServiceOrders } =
        await cancelPendingServiceOrdersForBooking(booking._id);

      await booking.populate("user", "name email phone");
      await booking.populate("court", "name");

      const baseMsg = wasPendingWithWallet
        ? `Đã hủy lịch và hoàn lại ${booking.walletUsed.toLocaleString("vi-VN")}đ vào ví khách.`
        : refundAmount > 0
          ? `Đã hủy lịch. Hoàn ${refundPercent}% (${refundAmount.toLocaleString("vi-VN")}đ) vào ví BadmintonHub của khách.`
          : "Đã hủy lịch thành công.";
      const message =
        cancelledServiceOrders > 0
          ? `${baseMsg} Tự động hủy ${cancelledServiceOrders} đơn dịch vụ chờ thanh toán đi kèm.`
          : baseMsg;

      return res.json({
        success: true,
        message,
        refundPercent,
        refundAmount,
        refundToWallet: booking.refundToWallet,
        walletBalance: newWalletBalance,
        cancelledServiceOrders,
        paymentStatus: booking.paymentStatus,
        booking,
      });
    }

    booking.status = status;
    if (status === "confirmed") {
      booking.expiresAt = null;
      if (!booking.checkInCode) {
        booking.checkInCode = buildCheckInCode(booking._id);
      }
    }
    await booking.save();
    await booking.populate("user", "name email phone");
    await booking.populate("court", "name");

    res.json({
      success: true,
      message: "Cập nhật trạng thái thành công",
      booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Huỷ booking đơn lẻ + kiểm tra hạn mức 3 lần/tháng + hoàn tiền vào Ví nội bộ + hủy dịch vụ Chờ TT
// @route   DELETE /api/bookings/:id
const cancelBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }

    const bookingUserId = extractUserId(booking, "user");
    if (
      bookingUserId !== String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền thực hiện" });
    }
    if (booking.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Lịch đặt sân này đã được hủy trước đó",
      });
    }
    if (
      booking.checkedIn ||
      booking.status === "checked_in" ||
      booking.status === "checked_out"
    ) {
      return res.status(400).json({
        success: false,
        message: "Không thể hủy lịch đã check-in hoặc đã hoàn thành",
      });
    }

    const wasPendingWithWallet =
      booking.status === "pending" && Number(booking.walletUsed || 0) > 0;
    const prevPaymentStatus = booking.paymentStatus;

    let { hoursLeft, refundPercent, refundAmount } =
      applyCancellationRefund(booking);

    const isStaff =
      req.user.role === "admin" || req.user.role === "pos_staff";
    if (booking.status === "confirmed" && hoursLeft <= 0 && !isStaff) {
      return res.status(400).json({
        success: false,
        message: "Không thể hủy lịch đã quá giờ bắt đầu",
      });
    }

    // Kiểm tra hạn mức tối đa 3 lượt hủy có hoàn tiền / tháng (chỉ áp với khách)
    let limitExceeded = false;
    let monthlyRefundUsed = 0;
    if (refundAmount > 0 && !isStaff) {
      monthlyRefundUsed = await getMonthlyRefundUsedCount(bookingUserId);
      if (monthlyRefundUsed >= MAX_MONTHLY_REFUNDS) {
        limitExceeded = true;
        refundPercent = 0;
        refundAmount = 0;
        booking.paymentStatus = prevPaymentStatus;
      }
    }

    booking.status = "cancelled";
    booking.expiresAt = null;
    booking.cancelledAt = getVietnamTime();
    booking.refundPercent = refundPercent;
    booking.refundAmount = refundAmount;
    booking.refundToWallet = refundAmount > 0;
    await booking.save();

    const code = booking.checkInCode || buildCheckInCode(booking._id);
    let newWalletBalance = null;

    if (wasPendingWithWallet) {
      newWalletBalance = await creditUserWallet({
        userId: bookingUserId,
        amount: booking.walletUsed,
        description: `Hoàn lại tiền ví tạm trừ đơn ${code}`,
        bookingId: booking._id,
      });
    } else if (refundAmount > 0) {
      newWalletBalance = await creditUserWallet({
        userId: bookingUserId,
        amount: refundAmount,
        description: `Hoàn ${refundPercent}% tiền hủy sân ${code} vào ví`,
        bookingId: booking._id,
      });
    }

    const { cancelledCount: cancelledServiceOrders } =
      await cancelPendingServiceOrdersForBooking(booking._id);

    let baseMsg = "Hủy lịch thành công.";
    if (wasPendingWithWallet) {
      baseMsg = `Hủy lịch thành công. Đã hoàn lại ${booking.walletUsed.toLocaleString("vi-VN")}đ vào Ví BadmintonHub.`;
    } else if (limitExceeded) {
      baseMsg = `Hủy lịch thành công. Bạn đã dùng hết ${MAX_MONTHLY_REFUNDS}/${MAX_MONTHLY_REFUNDS} lượt hủy có hoàn tiền trong tháng nên không được hoàn tiền.`;
    } else if (refundAmount > 0) {
      const usedNow = monthlyRefundUsed + 1;
      baseMsg = `Hủy lịch thành công! Đã hoàn ${refundPercent}% (${refundAmount.toLocaleString("vi-VN")}đ) vào Ví BadmintonHub${!isStaff ? ` (lượt ${usedNow}/${MAX_MONTHLY_REFUNDS} tháng này)` : ""}.`;
    }

    const message =
      cancelledServiceOrders > 0
        ? `${baseMsg} Đã tự động hủy ${cancelledServiceOrders} đơn dịch vụ chờ thanh toán đi kèm.`
        : baseMsg;

    res.json({
      success: true,
      message,
      refundPercent,
      refundAmount,
      refundToWallet: booking.refundToWallet,
      limitExceeded,
      walletBalance: newWalletBalance,
      cancelledServiceOrders,
      paymentStatus: booking.paymentStatus,
      booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============ CONTROLLER: ĐẶT SÂN VÃNG LAI ============

// @desc    Tạo booking vãng lai (1 ngày) + áp ưu đãi hạng thành viên + trừ Ví nội bộ nếu chọn
// @route   POST /api/bookings
const createBooking = async (req, res) => {
  try {
    const { courtId, date, startTime, endTime, note, useWallet } = req.body;

    if (!courtId || !date || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng cung cấp đầy đủ thông tin",
      });
    }

    const court = await Court.findById(courtId);
    if (!court) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy sân" });
    }
    if (court.status !== "active") {
      return res
        .status(400)
        .json({ success: false, message: "Sân hiện không khả dụng" });
    }

    const maintCheck = await checkMaintenanceConflict(
      courtId,
      date,
      startTime,
      endTime,
    );
    if (maintCheck.conflict) {
      return res.status(400).json({
        success: false,
        message: maintCheck.suspended
          ? "Sân đang tạm ngưng nhận khách (có báo cáo sự cố nghiêm trọng chờ quản lý xử lý). Vui lòng chọn sân khác."
          : `Sân có lịch bảo trì (${maintCheck.maintenance.startTime}-${maintCheck.maintenance.endTime}) trong ngày này. Vui lòng chọn ngày khác.`,
      });
    }

    const timeCheck = validateTimeSlot(startTime, endTime);
    if (!timeCheck.valid) {
      return res
        .status(400)
        .json({ success: false, message: timeCheck.message });
    }

    const pastCheck = validateNotPast(date, timeCheck.startMin);
    if (!pastCheck.valid) {
      return res
        .status(400)
        .json({ success: false, message: pastCheck.message });
    }

    const conflict = await Booking.findOne({
      court: courtId,
      date,
      status: { $nin: ["cancelled", "no_show", "checked_out"] },
      startTime: { $lt: endTime },
      endTime: { $gt: startTime },
    });
    if (conflict) {
      return res.status(400).json({
        success: false,
        message: "Sân đã được đặt trong khung giờ này",
      });
    }

    const [priceResult, loyalty, userDoc] = await Promise.all([
      getPriceForBooking(court.pricePerHour, date, startTime, endTime),
      getUserLoyaltyInfo(req.user._id),
      useWallet ? User.findById(req.user._id).select("walletBalance") : null,
    ]);

    const originalPrice = priceResult.totalPrice;
    const discountPercent = loyalty.discountPercent;
    const rawAfterDiscount = Math.max(
      0,
      originalPrice - Math.round((originalPrice * discountPercent) / 100),
    );
    const finalTotalPrice =
      discountPercent > 0
        ? Math.floor(rawAfterDiscount / 1000) * 1000
        : rawAfterDiscount;
    const discountAmount = originalPrice - finalTotalPrice;

    // Tính số tiền trừ từ Ví nội bộ nếu khách bật useWallet
    const availableWallet = Number(userDoc?.walletBalance || 0);
    const walletUsed =
      useWallet && availableWallet > 0
        ? Math.min(availableWallet, finalTotalPrice)
        : 0;
    const payableAmount = Math.max(0, finalTotalPrice - walletUsed);
    const paidFullyByWallet = walletUsed > 0 && payableAmount === 0;

    const bookingId = new mongoose.Types.ObjectId();
    const checkInCode = buildCheckInCode(bookingId);

    // Trừ tiền ví an toàn trước khi lưu booking
    let walletBalanceAfter = availableWallet;
    if (walletUsed > 0) {
      const debitRes = await debitUserWallet({
        userId: req.user._id,
        amount: walletUsed,
        description: `Thanh toán đặt sân ${court.name} (${checkInCode})`,
        bookingId,
      });
      if (!debitRes.ok) {
        return res.status(400).json({
          success: false,
          message: "Số dư ví không đủ, vui lòng tải lại trang và thử lại",
        });
      }
      walletBalanceAfter = debitRes.balanceAfter;
    }

    const expiresAt = paidFullyByWallet
      ? null
      : new Date(getVietnamTime().getTime() + HOLD_MINUTES * 60000);

    const booking = new Booking({
      _id: bookingId,
      checkInCode,
      user: req.user._id,
      court: courtId,
      bookingType: "casual",
      date,
      startTime,
      endTime,
      originalPrice,
      loyaltyTierApplied: loyalty.tier,
      discountPercent,
      discountAmount,
      totalPrice: finalTotalPrice,
      walletUsed,
      payableAmount,
      priceBreakdown: priceResult.breakdown,
      note: note || "",
      status: paidFullyByWallet ? "confirmed" : "pending",
      paymentStatus: paidFullyByWallet ? "paid" : "unpaid",
      expiresAt,
    });

    if (!paidFullyByWallet) {
      booking.paymentInfo = generatePaymentInfo({
        bookingId: booking._id,
        court,
        date,
        startTime,
        endTime,
        totalPrice: payableAmount,
      });
    }

    await booking.save();
    await booking.populate("court", "name pricePerHour");

    if (paidFullyByWallet) {
      triggerBookingTicketEmail(booking);
    }

    let message =
      discountPercent > 0
        ? `Đặt sân thành công (đã áp ưu đãi hạng ${loyalty.tier} -${discountPercent}%). Vui lòng thanh toán trong 15 phút.`
        : "Đặt sân thành công. Vui lòng thanh toán trong 15 phút để giữ chỗ.";

    if (paidFullyByWallet) {
      message = `Đặt sân thành công! Đã thanh toán toàn bộ ${walletUsed.toLocaleString("vi-VN")}đ bằng Ví BadmintonHub và cấp mã vé QR Check-in.`;
    } else if (walletUsed > 0) {
      message = `Đặt sân thành công! Đã trừ ${walletUsed.toLocaleString("vi-VN")}đ từ ví. Vui lòng thanh toán phần còn lại (${payableAmount.toLocaleString("vi-VN")}đ) trong 15 phút.`;
    }

    res.status(201).json({
      success: true,
      message,
      paidFullyByWallet,
      walletUsed,
      payableAmount,
      walletBalance: walletBalanceAfter,
      booking,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// ============ CONTROLLER: ĐẶT LỊCH CỐ ĐỊNH THEO THÁNG ============

// @desc    Tạo booking cố định theo tháng (hàng loạt) + cấp sẵn checkInCode + áp ưu đãi hạng thành viên
// @route   POST /api/bookings/fixed-monthly
const createFixedMonthlyBooking = async (req, res) => {
  try {
    const {
      courtId,
      startDate,
      endDate,
      daysOfWeek,
      startTime,
      endTime,
      note,
    } = req.body;

    if (
      !courtId ||
      !startDate ||
      !endDate ||
      !daysOfWeek ||
      !startTime ||
      !endTime
    ) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng cung cấp đầy đủ thông tin",
      });
    }
    if (!Array.isArray(daysOfWeek) || daysOfWeek.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng chọn ít nhất 1 thứ trong tuần",
      });
    }
    const invalidDays = daysOfWeek.filter(
      (d) => d < 0 || d > 6 || !Number.isInteger(d),
    );
    if (invalidDays.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Thứ không hợp lệ (0=CN, 1=T2,...,6=T7)",
      });
    }
    if (startDate >= endDate) {
      return res.status(400).json({
        success: false,
        message: "Ngày bắt đầu phải trước ngày kết thúc",
      });
    }

    const court = await Court.findById(courtId);
    if (!court) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy sân" });
    }
    if (court.status !== "active") {
      return res
        .status(400)
        .json({ success: false, message: "Sân hiện không khả dụng" });
    }

    const blocking = await getBlockingInfo(courtId);
    if (blocking.suspended) {
      return res.status(400).json({
        success: false,
        message:
          "Sân đang tạm ngưng nhận khách (có báo cáo sự cố nghiêm trọng chờ quản lý xử lý)",
      });
    }
    const hitWindows = blocking.windows.filter(
      (m) =>
        m.startDate <= endDate &&
        m.endDate >= startDate &&
        startTime < m.endTime &&
        endTime > m.startTime,
    );
    if (hitWindows.length > 0) {
      const maintDates = hitWindows.map(
        (m) => `${m.startDate}→${m.endDate} (${m.startTime}-${m.endTime})`,
      );
      return res.status(400).json({
        success: false,
        message: `Sân có lịch bảo trì trong khoảng thời gian này: ${maintDates.join("; ")}`,
      });
    }

    const timeCheck = validateTimeSlot(startTime, endTime);
    if (!timeCheck.valid) {
      return res
        .status(400)
        .json({ success: false, message: timeCheck.message });
    }

    const generatedSlots = generateFixedScheduleDates(
      startDate,
      endDate,
      daysOfWeek,
      startTime,
      endTime,
    );
    if (generatedSlots.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Không có ngày nào trùng với thứ đã chọn trong khoảng này",
      });
    }

    const validSlots = generatedSlots.filter((slot) => {
      const pastCheck = validateNotPast(slot.date, timeCheck.startMin);
      return pastCheck.valid;
    });
    if (validSlots.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Tất cả các ngày sinh ra đều đã trong quá khứ",
      });
    }

    const conflictDates = await bulkCheckConflicts(courtId, validSlots);
    if (conflictDates.length > 0) {
      return res.status(409).json({
        success: false,
        message: `Có ${conflictDates.length} ngày bị trùng lịch`,
        conflictDates,
        totalSlots: validSlots.length,
        availableSlots: validSlots.length - conflictDates.length,
      });
    }

    const loyalty = await getUserLoyaltyInfo(req.user._id);
    const batchId = crypto.randomUUID();
    const bookingDocs = [];

    for (const slot of validSlots) {
      const priceResult = await getPriceForBooking(
        court.pricePerHour,
        slot.date,
        slot.startTime,
        slot.endTime,
      );
      const originalPrice = priceResult.totalPrice;
      const rawAfterDiscount = Math.max(
        0,
        originalPrice -
          Math.round((originalPrice * loyalty.discountPercent) / 100),
      );
      const finalPrice =
        loyalty.discountPercent > 0
          ? Math.floor(rawAfterDiscount / 1000) * 1000
          : rawAfterDiscount;
      const discountAmount = originalPrice - finalPrice;

      const docId = new mongoose.Types.ObjectId();

      bookingDocs.push({
        _id: docId,
        checkInCode: buildCheckInCode(docId),
        user: req.user._id,
        court: courtId,
        bookingType: "fixed_monthly",
        batchId,
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        originalPrice,
        loyaltyTierApplied: loyalty.tier,
        discountPercent: loyalty.discountPercent,
        discountAmount,
        totalPrice: finalPrice,
        payableAmount: finalPrice,
        priceBreakdown: priceResult.breakdown,
        fixedScheduleMeta: { startDate, endDate, daysOfWeek },
        note: note || "",
        status: "confirmed",
      });
    }

    const createdBookings = await Booking.insertMany(bookingDocs);
    const populatedBookings = await Booking.find({ batchId })
      .populate("court", "name pricePerHour")
      .sort({ date: 1 });

    res.status(201).json({
      success: true,
      message:
        loyalty.discountPercent > 0
          ? `Đặt lịch cố định thành công: ${createdBookings.length} buổi (ưu đãi hạng ${loyalty.tier} -${loyalty.discountPercent}%)`
          : `Đặt lịch cố định thành công: ${createdBookings.length} buổi`,
      batchId,
      totalCount: createdBookings.length,
      totalPrice: populatedBookings.reduce((sum, b) => sum + b.totalPrice, 0),
      bookings: populatedBookings,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Xem trước lịch cố định (không lưu DB)
// @route   POST /api/bookings/preview-fixed-schedule
const previewFixedSchedule = async (req, res) => {
  try {
    const { startDate, endDate, daysOfWeek, startTime, endTime, courtId } =
      req.body;

    if (!startDate || !endDate || !daysOfWeek || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng cung cấp đầy đủ thông tin",
      });
    }

    const timeCheck = validateTimeSlot(startTime, endTime);
    if (!timeCheck.valid) {
      return res
        .status(400)
        .json({ success: false, message: timeCheck.message });
    }
    if (startDate >= endDate) {
      return res.status(400).json({
        success: false,
        message: "Ngày bắt đầu phải trước ngày kết thúc",
      });
    }

    const slots = generateFixedScheduleDates(
      startDate,
      endDate,
      daysOfWeek,
      startTime,
      endTime,
    );

    const vnNow = getVietnamTime();
    const todayStr = `${vnNow.getFullYear()}-${String(vnNow.getMonth() + 1).padStart(2, "0")}-${String(vnNow.getDate()).padStart(2, "0")}`;
    const futureSlots = slots.filter((s) => s.date >= todayStr);

    let conflictDates = [];
    if (courtId) {
      const court = await Court.findById(courtId).select("status").lean();
      if (court && court.status !== "active") {
        return res.status(400).json({
          success: false,
          message: "Sân hiện không khả dụng (đang bảo trì hoặc tạm đóng)",
        });
      }
      conflictDates = await bulkCheckConflicts(courtId, futureSlots);
    }

    res.json({
      success: true,
      totalGenerated: slots.length,
      futureSlots: futureSlots.length,
      pastSlots: slots.length - futureSlots.length,
      conflictDates,
      availableSlots: futureSlots.length - conflictDates.length,
      sampleDates: futureSlots.slice(0, 5).map((s) => s.date),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy tất cả booking trong 1 batch
// @route   GET /api/bookings/batch/:batchId
const getBookingsByBatch = async (req, res) => {
  try {
    const bookings = await Booking.find({ batchId: req.params.batchId })
      .populate("user", "name email phone")
      .populate("court", "name pricePerHour")
      .sort({ date: 1 });

    if (bookings.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy batch" });
    }
    if (
      extractUserId(bookings[0], "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền truy cập" });
    }

    res.json({
      success: true,
      bookings,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Khách hàng / quầy check-in sân theo ID (kèm nhắc đơn dịch vụ Chờ TT)
// @route   PUT /api/bookings/:id/checkin
const checkInBooking = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate(
      "court",
      "name",
    );
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }
    if (
      extractUserId(booking, "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền thực hiện" });
    }
    if (booking.status !== "confirmed") {
      return res.status(400).json({
        success: false,
        message: "Chỉ có thể check-in khi booking đã được xác nhận",
      });
    }
    if (booking.checkedIn) {
      return res.status(400).json({
        success: false,
        message: "Booking này đã được check-in trước đó",
      });
    }
    booking.checkedIn = true;
    booking.checkedInAt = getVietnamTime();
    booking.checkedInBy = req.user._id;
    if (!booking.checkInCode) {
      booking.checkInCode = buildCheckInCode(booking._id);
    }
    await booking.save();

    const pendingServiceOrders = await getPendingServiceOrdersSummary(
      booking._id,
    );

    res.json({
      success: true,
      message: "Check-in thành công!",
      booking,
      pendingServiceOrders,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Quét mã QR / nhập mã vé Check-in tại quầy (Admin / POS) + nhắc đơn dịch vụ Chờ TT
// @route   PUT /api/bookings/check-in-code
const checkInByCode = async (req, res) => {
  try {
    const raw = String(req.body.code || "").trim();
    if (!raw) {
      return res
        .status(400)
        .json({ success: false, message: "Vui lòng nhập hoặc quét mã vé QR" });
    }

    const normalized = raw.toUpperCase();
    let booking = await Booking.findOne({ checkInCode: normalized })
      .populate("user", "name email phone")
      .populate("court", "name pricePerHour");

    if (!booking && /^[0-9A-F]{24}$/i.test(raw)) {
      booking = await Booking.findById(raw)
        .populate("user", "name email phone")
        .populate("court", "name pricePerHour");
    }

    if (!booking) {
      const hex6 = normalized.replace(/^BHUB-?/, "");
      if (/^[0-9A-F]{6}$/.test(hex6)) {
        const candidates = await Booking.find({
          status: { $in: ["confirmed", "pending", "checked_in"] },
        })
          .populate("user", "name email phone")
          .populate("court", "name pricePerHour")
          .sort({ createdAt: -1 })
          .limit(200);
        booking = candidates.find(
          (b) => b._id.toString().slice(-6).toUpperCase() === hex6,
        );
      }
    }

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: `Không tìm thấy lịch đặt sân với mã "${normalized}"`,
      });
    }

    if (booking.status === "cancelled") {
      return res.status(400).json({
        success: false,
        message: "Vé này đã bị hủy, không thể check-in",
        booking,
      });
    }

    if (booking.status === "pending") {
      return res.status(400).json({
        success: false,
        message: "Đơn này chưa thanh toán / chưa được xác nhận",
        booking,
      });
    }

    if (booking.checkedIn) {
      const timeStr = booking.checkedInAt
        ? new Date(booking.checkedInAt).toLocaleString("vi-VN")
        : "";
      const pendingServiceOrders = await getPendingServiceOrdersSummary(
        booking._id,
      );
      return res.status(400).json({
        success: false,
        message: `Vé đã được check-in trước đó${timeStr ? ` lúc ${timeStr}` : ""}`,
        booking,
        pendingServiceOrders,
      });
    }

    booking.checkedIn = true;
    booking.checkedInAt = getVietnamTime();
    booking.checkedInBy = req.user._id;
    if (!booking.checkInCode) {
      booking.checkInCode = buildCheckInCode(booking._id);
    }
    await booking.save();

    const pendingServiceOrders = await getPendingServiceOrdersSummary(
      booking._id,
    );

    res.json({
      success: true,
      message: `Check-in thành công cho ${booking.user?.name || "khách hàng"} — ${booking.court?.name || "Sân"}!`,
      booking,
      pendingServiceOrders,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Khách hàng đánh giá sân sau khi chơi
// @route   POST /api/bookings/:id/review
const submitReview = async (req, res) => {
  try {
    const { rating, comment } = req.body;
    if (!rating || rating < 1 || rating > 5) {
      return res
        .status(400)
        .json({ success: false, message: "Đánh giá phải từ 1 đến 5 sao" });
    }
    const booking = await Booking.findById(req.params.id).populate(
      "court",
      "name",
    );
    if (!booking) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy booking" });
    }
    if (
      extractUserId(booking, "user") !==
      String(req.user?._id || req.user?.id || "")
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền thực hiện" });
    }
    if (booking.status !== "confirmed") {
      return res.status(400).json({
        success: false,
        message: "Chỉ có thể đánh giá booking đã xác nhận",
      });
    }

    const vnNow = getVietnamTime();
    const todayStr = `${vnNow.getFullYear()}-${String(vnNow.getMonth() + 1).padStart(2, "0")}-${String(vnNow.getDate()).padStart(2, "0")}`;
    if (booking.date > todayStr) {
      return res.status(400).json({
        success: false,
        message: "Chỉ có thể đánh giá sau khi đã chơi xong",
      });
    }

    if (booking.review && booking.review.rating) {
      return res
        .status(400)
        .json({ success: false, message: "Bạn đã đánh giá sân này rồi" });
    }

    booking.review = {
      rating: Number(rating),
      comment: comment || "",
      createdAt: getVietnamTime(),
    };
    await booking.save();
    res.json({ success: true, message: "Cảm ơn bạn đã đánh giá!", booking });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy tất cả đánh giá mà user hiện tại đã gửi
// @route   GET /api/bookings/my-reviews
const getMyReviews = async (req, res) => {
  try {
    const reviews = await Booking.find({
      user: req.user._id,
      "review.rating": { $exists: true, $ne: null },
    })
      .populate("court", "name")
      .select("review date court startTime endTime status")
      .sort({ "review.createdAt": -1 });

    res.json({
      success: true,
      count: reviews.length,
      reviews: reviews.map((b) => ({
        _id: b._id,
        court: b.court,
        date: b.date,
        startTime: b.startTime,
        endTime: b.endTime,
        rating: b.review.rating,
        comment: b.review.comment,
        createdAt: b.review.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy các booking đã xác nhận & đã qua ngày (để đánh giá)
// @route   GET /api/bookings/reviewable
const getReviewableBookings = async (req, res) => {
  try {
    const vnNow = new Date(
      new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh" }),
    );
    const todayStr = `${vnNow.getFullYear()}-${String(vnNow.getMonth() + 1).padStart(2, "0")}-${String(vnNow.getDate()).padStart(2, "0")}`;

    const bookings = await Booking.find({
      user: req.user._id,
      status: "confirmed",
      date: { $lte: todayStr },
      "review.rating": { $exists: false },
    })
      .populate("court", "name")
      .select("date startTime endTime court totalPrice")
      .sort({ date: -1 });

    res.json({ success: true, count: bookings.length, bookings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy tất cả đánh giá của một sân
// @route   GET /api/courts/:id/reviews
const getCourtReviews = async (req, res) => {
  try {
    const reviews = await Booking.find({
      court: req.params.id,
      "review.rating": { $exists: true, $ne: null },
    })
      .populate("user", "name")
      .select("review date user checkedIn")
      .sort({ "review.createdAt": -1 });

    const totalRating = reviews.reduce(
      (sum, b) => sum + (b.review?.rating || 0),
      0,
    );
    const avgRating =
      reviews.length > 0 ? (totalRating / reviews.length).toFixed(1) : 0;

    res.json({
      success: true,
      count: reviews.length,
      avgRating: Number(avgRating),
      reviews: reviews.map((b) => ({
        _id: b._id,
        user: b.user,
        date: b.date,
        rating: b.review.rating,
        comment: b.review.comment,
        createdAt: b.review.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Huỷ tất cả booking trong 1 batch (lịch cố định)
// @route   PUT /api/bookings/batch/:batchId/cancel
const cancelBookingByBatch = async (req, res) => {
  try {
    const bookings = await Booking.find({ batchId: req.params.batchId });
    if (bookings.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy batch" });
    }
    if (
      extractUserId(bookings[0], "user") !==
        String(req.user?._id || req.user?.id || "") &&
      req.user.role !== "admin" &&
      req.user.role !== "pos_staff"
    ) {
      return res
        .status(403)
        .json({ success: false, message: "Không có quyền thực hiện" });
    }

    const toCancelIds = bookings
      .filter((b) => !["cancelled", "checked_out"].includes(b.status))
      .map((b) => b._id);

    const result = await Booking.updateMany(
      {
        _id: { $in: toCancelIds },
        status: { $nin: ["cancelled", "checked_out"] },
      },
      { status: "cancelled" },
    );

    for (const id of toCancelIds) {
      await cancelPendingServiceOrdersForBooking(id);
    }

    res.json({
      success: true,
      message: `Đã huỷ ${result.modifiedCount} booking trong lịch cố định`,
      cancelledCount: result.modifiedCount,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getMyWallet,
  getBookings,
  getBookingById,
  createBooking,
  updateBookingStatus,
  cancelBooking,
  cleanupExpiredPendingBookings,
  createFixedMonthlyBooking,
  previewFixedSchedule,
  getBookingsByBatch,
  cancelBookingByBatch,
  getBookingPaymentInfo,
  confirmBookingPayment,
  checkInBooking,
  checkInByCode,
  submitReview,
  getCourtReviews,
  getMyReviews,
  getReviewableBookings,
};