const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    court: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Court",
      required: true,
    },

    // ============ PHÂN LOẠI HÌNH THỨC ĐẶT SÂN ============
    bookingType: {
      type: String,
      enum: ["casual", "fixed_monthly", "walk-in"],
      default: "casual",
    },

    // ============ THÔNG TIN LỊCH ĐẶT ============
    date: {
      type: String,
      required: [true, "Vui lòng chọn ngày đặt sân"],
    },
    startTime: {
      type: String,
      required: [true, "Vui lòng chọn giờ bắt đầu"],
    },
    endTime: {
      type: String,
      required: [true, "Vui lòng chọn giờ kết thúc"],
    },

    // ============ DÀNH CHO ĐẶT LỊCH CỐ ĐỊNH THEO THÁNG ============
    batchId: {
      type: String,
      default: null,
    },
    fixedScheduleMeta: {
      startDate: { type: String },
      endDate: { type: String },
      daysOfWeek: [{ type: Number }],
    },

    // ============ GIÁ & THANH TOÁN ============
    originalPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    loyaltyTierApplied: {
      type: String,
      enum: ["Đồng", "Bạc", "Vàng"],
      default: "Đồng",
    },
    discountPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    priceBreakdown: [
      {
        timeSlot: String,
        rate: Number,
        price: Number,
        multiplier: Number,
        ruleName: String,
        ruleType: String,
      },
    ],

    // ============ ĐỐI SOÁT VÍ ĐIỆN TỬ ============
    walletUsed: {
      type: Number,
      default: 0,
      min: 0,
    },
    payableAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    refundToWallet: {
      type: Boolean,
      default: false,
    },

    paymentInfo: {
      bankName: String,
      accountNumber: String,
      accountName: String,
      amount: Number,
      description: String,
      qrText: String,
      qrImageUrl: String,
    },

    // ============ TRẠNG THÁI PHIÊN (SESSION STATUS) ============
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "checked_in",
        "checked_out",
        "no_show",
        "cancelled",
      ],
      default: "pending",
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "paid", "refunded", "partially_refunded"],
      default: "unpaid",
    },
    expiresAt: {
      type: Date,
      default: null,
    },
    note: {
      type: String,
      trim: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    // ============ CHECK-IN ============
    checkInCode: {
      type: String,
      trim: true,
      uppercase: true,
      index: true,
    },
    checkedIn: {
      type: Boolean,
      default: false,
    },
    checkedInAt: {
      type: Date,
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ============ CHECK-OUT ============
    checkedOutAt: {
      type: Date,
      default: null,
    },
    checkedOutBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    checkoutNote: {
      type: String,
      trim: true,
    },
    actualCourtFee: {
      type: Number,
      default: 0,
    },
    totalServiceFee: {
      type: Number,
      default: 0,
    },
    depositReturned: {
      type: Number,
      default: 0,
    },
    depositDeducted: {
      type: Number,
      default: 0,
    },
    finalBillAmount: {
      type: Number,
      default: 0,
    },

    // ============ THÔNG TIN KHÁCH HÀNG (dành cho POS tra cứu) ============
    customerPhone: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    staffNote: {
      type: String,
      trim: true,
    },

    // ============ ĐÁNH GIÁ ============
    review: {
      rating: { type: Number, min: 1, max: 5 },
      comment: { type: String, trim: true },
      createdAt: { type: Date },
    },
  },
  { timestamps: true }
);

bookingSchema.index({ court: 1, date: 1, status: 1 });
bookingSchema.index({ court: 1, date: 1, startTime: 1, endTime: 1, status: 1 });
bookingSchema.index({ batchId: 1 });
bookingSchema.index({ date: 1, status: 1 });
bookingSchema.index({ bookingType: 1, date: 1, status: 1 });
bookingSchema.index({ user: 1, status: 1 });
bookingSchema.index({ customerPhone: 1, status: 1 });
bookingSchema.index({ createdBy: 1, status: 1 });

bookingSchema.pre("save", function (next) {
  if (!this.checkInCode && this._id) {
    this.checkInCode = `BHUB-${this._id.toString().slice(-6).toUpperCase()}`;
  }
  next();
});

module.exports = mongoose.model("Booking", bookingSchema);