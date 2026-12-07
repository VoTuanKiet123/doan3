require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const connectDB = require("./src/config/db");
const { stopLocalMongo } = require("./src/config/db");

// Tạo thư mục uploads nếu chưa có
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Import routes
const authRoutes = require("./src/routes/authRoutes");
const courtRoutes = require("./src/routes/courtRoutes");
const bookingRoutes = require("./src/routes/bookingRoutes");
const userRoutes = require("./src/routes/userRoutes");
const pricingRoutes = require("./src/routes/pricingRoutes");
const maintenanceRoutes = require("./src/routes/maintenanceRoutes");
const inspectionRoutes = require("./src/routes/inspectionRoutes");
const maintenanceLogRoutes = require("./src/routes/maintenanceLogRoutes");
const productRoutes = require("./src/routes/productRoutes");
const serviceOrderRoutes = require("./src/routes/serviceOrderRoutes");
const analyticsRoutes = require("./src/routes/analyticsRoutes");
const posRoutes = require("./src/routes/posRoutes");
const cancellationPolicyRoutes = require("./src/routes/cancellationPolicyRoutes");
const settingsRoutes = require("./src/routes/settingsRoutes");
const vnpayRoutes = require("./src/routes/vnpayRoutes");
const racketServiceRoutes = require("./src/routes/racketServiceRoutes");
const eventRoutes = require("./src/routes/eventRoutes");
const eventTypeRoutes = require("./src/routes/eventTypeRoutes");
const registrationRoutes = require("./src/routes/registrationRoutes");
const sepayRoutes = require("./src/routes/sepayRoutes");
const {
  cleanupExpiredPendingBookings,
} = require("./src/controllers/bookingController");
const {
  cleanupExpiredTransactions,
} = require("./src/controllers/vnpayController");

const app = express();

// Middleware
app.use(
  cors({
    origin: (process.env.FRONTEND_URL || "http://localhost:5173").replace(
      /\/+$/,
      "",
    ),
    credentials: true,
  }),
);
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));

// Serve static files (uploaded images)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/courts", courtRoutes);
app.use("/api/bookings", bookingRoutes);
app.use("/api/users", userRoutes);
app.use("/api/pricing", pricingRoutes);
app.use("/api/maintenance", maintenanceRoutes);
app.use("/api/inspections", inspectionRoutes);
app.use("/api/maintenance-logs", maintenanceLogRoutes);
app.use("/api/products", productRoutes);
app.use("/api/service-orders", serviceOrderRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/pos", posRoutes);
app.use("/api/cancellation-policy", cancellationPolicyRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/vnpay", vnpayRoutes);
app.use("/api/racket-services", racketServiceRoutes);
app.use("/api/events", eventRoutes);
app.use("/api/event-types", eventTypeRoutes);
app.use("/api/registrations", registrationRoutes);
app.use("/api/webhooks", sepayRoutes);

// Health check
app.get("/", (req, res) => {
  res.json({ message: "🏸 Badminton Court API is running!" });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Endpoint không tồn tại" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: "Lỗi server nội bộ" });
});

const PORT = process.env.PORT || 5000;

const cleanupInterval = setInterval(async () => {
  try {
    const expiredCount = await cleanupExpiredPendingBookings();
    if (expiredCount > 0) {
      console.log(`[cleanup] Đã hủy ${expiredCount} giữ chỗ hết hạn.`);
    }
    // Dọn dẹp giao dịch VNPay hết hạn
    const expiredTxns = await cleanupExpiredTransactions();
    if (expiredTxns > 0) {
      console.log(
        `[cleanup] Đã chuyển ${expiredTxns} giao dịch VNPay hết hạn.`,
      );
    }
  } catch (error) {
    console.error("[cleanup] Lỗi khi dọn dẹp:", error.message);
  }
}, 60 * 1000);

// Kết nối DB xong mới mở cổng, tránh request bị treo khi DB chưa sẵn sàng
connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ Không khởi động được database:", err);
    process.exit(1);
  });

const shutdown = async () => {
  clearInterval(cleanupInterval);
  await stopLocalMongo();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);