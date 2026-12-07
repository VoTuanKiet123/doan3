import fs from "fs";
import path from "path";
import dns from "dns";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import { spawn } from "child_process";

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch {}

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, "..");

// Load backend/.env
const dotenv = require(path.join(backendDir, "node_modules/dotenv"));
dotenv.config({ path: path.join(backendDir, ".env") });

const mongoose = require(path.join(backendDir, "node_modules/mongoose"));
const User = require(path.join(backendDir, "src/models/User.js"));
const Court = require(path.join(backendDir, "src/models/Court.js"));
const Booking = require(path.join(backendDir, "src/models/Booking.js"));
const Product = require(path.join(backendDir, "src/models/Product.js"));
const ServiceOrder = require(path.join(backendDir, "src/models/ServiceOrder.js"));
const Transaction = require(path.join(backendDir, "src/models/Transaction.js"));
const ShiftReport = require(path.join(backendDir, "src/models/ShiftReport.js"));
const Inspection = require(path.join(backendDir, "src/models/Inspection.js"));
const Maintenance = require(path.join(backendDir, "src/models/Maintenance.js"));
const MaintenanceLog = require(path.join(backendDir, "src/models/MaintenanceLog.js"));
const Event = require(path.join(backendDir, "src/models/Event.js"));
const EventType = require(path.join(backendDir, "src/models/EventType.js"));
const Registration = require(path.join(backendDir, "src/models/Registration.js"));
const RacketServiceTicket = require(path.join(backendDir, "src/models/RacketServiceTicket.js"));

const PREFIX = "AUTO_TEST_";
const RUN_ID = Date.now().toString().slice(-6);
const TEST_PASS = "AutoTest@123";

let BASE_URL = "http://localhost:5000";
let spawnedServer = null;

async function ensureServer() {
  const forceFresh = process.argv.includes("--fresh");
  if (!forceFresh) {
    try {
      const r = await fetch(`${BASE_URL}/`);
      if (r.ok) return;
    } catch {
      // Spawn ephemeral server on port 5099
    }
  }
  const port = 5099;
  BASE_URL = `http://localhost:${port}`;
  spawnedServer = spawn(process.execPath, [path.join(backendDir, "server.js")], {
    cwd: backendDir,
    env: { ...process.env, PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    try {
      const r = await fetch(`${BASE_URL}/`);
      if (r.ok) return;
    } catch {
      // wait
    }
  }
  throw new Error("Không thể kết nối hoặc khởi động backend server");
}

async function api(method, endpoint, { token, headers = {}, body } = {}) {
  const h = { "Content-Type": "application/json", ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, ok: res.ok, data };
}

function addDaysVN(days) {
  const d = new Date(Date.now() + days * 86400000);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const y = parts.find((p) => p.type === "year").value;
  const m = parts.find((p) => p.type === "month").value;
  const day = parts.find((p) => p.type === "day").value;
  return `${y}-${m}-${day}`;
}

const results = [];
const record = (tc, name, passed, status, note) => {
  results.push({ tc, name, passed, status: String(status), note });
};

// Track created IDs for guaranteed cleanup
const cleanup = {
  users: [],
  courts: [],
  bookings: [],
  products: [],
  serviceOrders: [],
  transactions: [],
  shifts: [],
  inspections: [],
  maintenances: [],
  maintenanceLogs: [],
  events: [],
  eventTypes: [],
  registrations: [],
  racketTickets: [],
};

async function connectMongo() {
  const candidates = [];
  if (process.env.MONGODB_URI && process.env.USE_LOCAL_DB !== "true") {
    candidates.push(process.env.MONGODB_URI);
  }
  const localPort = Number(process.env.LOCAL_MONGO_PORT) || 27018;
  candidates.push(`mongodb://127.0.0.1:${localPort}/badminton_db?replicaSet=rs0`);
  candidates.push(`mongodb://127.0.0.1:${localPort}/badminton_db?directConnection=true`);
  let lastErr;
  for (const uri of candidates) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000, connectTimeoutMS: 10000 });
      return;
    } catch (err) {
      lastErr = err;
      await mongoose.disconnect().catch(() => {});
    }
  }
  throw lastErr || new Error("Không thể kết nối MongoDB");
}

async function main() {
  await ensureServer();
  await connectMongo();

  // Create isolated AUTO_TEST_ users (user1, user2, pos, admin), court, product
  const u1Email = `${PREFIX}u1_${RUN_ID}@test.local`.toLowerCase();
  const u2Email = `${PREFIX}u2_${RUN_ID}@test.local`.toLowerCase();
  const posEmail = `${PREFIX}pos_${RUN_ID}@test.local`.toLowerCase();
  const adminEmail = `${PREFIX}adm_${RUN_ID}@test.local`.toLowerCase();

  const [u1, u2, posUser, adminUser] = await Promise.all([
    User.create({
      name: `${PREFIX}Khach1_${RUN_ID}`,
      email: u1Email,
      password: TEST_PASS,
      phone: `0981${RUN_ID}`,
      role: "user",
    }),
    User.create({
      name: `${PREFIX}Khach2_${RUN_ID}`,
      email: u2Email,
      password: TEST_PASS,
      phone: `0982${RUN_ID}`,
      role: "user",
    }),
    User.create({
      name: `${PREFIX}POS_${RUN_ID}`,
      email: posEmail,
      password: TEST_PASS,
      phone: `0983${RUN_ID}`,
      role: "pos_staff",
    }),
    User.create({
      name: `${PREFIX}Admin_${RUN_ID}`,
      email: adminEmail,
      password: TEST_PASS,
      phone: `0984${RUN_ID}`,
      role: "admin",
    }),
  ]);
  cleanup.users.push(u1._id, u2._id, posUser._id, adminUser._id);

  const testCourt = await Court.create({
    name: `${PREFIX}San_${RUN_ID}`,
    courtType: "B",
    pricePerHour: 50000,
    description: `${PREFIX}San test tam`,
    status: "active",
  });
  cleanup.courts.push(testCourt._id);

  const testProduct = await Product.create({
    name: `${PREFIX}Nuoc_${RUN_ID}`,
    category: "drink",
    price: 15000,
    unit: "chai",
    stockQuantity: 20,
    isActive: true,
  });
  cleanup.products.push(testProduct._id);

  let u1Token = "";
  let u2Token = "";
  let posToken = "";
  let adminToken = "";

  // ==================== TC-01: Đăng nhập & phân quyền ====================
  try {
    const [rU1, rU2, rPos, rAdm, rBad] = await Promise.all([
      api("POST", "/api/auth/login", { body: { email: u1Email, password: TEST_PASS } }),
      api("POST", "/api/auth/login", { body: { email: u2Email, password: TEST_PASS } }),
      api("POST", "/api/auth/login", { body: { email: posEmail, password: TEST_PASS } }),
      api("POST", "/api/auth/login", { body: { email: adminEmail, password: TEST_PASS } }),
      api("POST", "/api/auth/login", { body: { email: u1Email, password: "WrongPassword!" } }),
    ]);
    u1Token = rU1.data?.token || "";
    u2Token = rU2.data?.token || "";
    posToken = rPos.data?.token || "";
    adminToken = rAdm.data?.token || "";

    const ok =
      rU1.status === 200 &&
      rU1.data?.user?.role === "user" &&
      Boolean(u1Token) &&
      rPos.status === 200 &&
      rPos.data?.user?.role === "pos_staff" &&
      Boolean(posToken) &&
      rAdm.status === 200 &&
      rAdm.data?.user?.role === "admin" &&
      Boolean(adminToken) &&
      rBad.status === 401;

    record(
      "TC-01",
      "Đăng nhập & phân quyền",
      ok,
      `${rU1.status}/${rPos.status}/${rAdm.status}, bad=${rBad.status}`,
      ok
        ? "3 vai trò nhận JWT & đúng role; sai mật khẩu trả 401"
        : `Lỗi: u1=${rU1.status}, pos=${rPos.status}, adm=${rAdm.status}, bad=${rBad.status}`
    );
  } catch (e) {
    record("TC-01", "Đăng nhập & phân quyền", false, "ERR", e.message);
  }

  // ==================== TC-02: Đặt sân trực tuyến ====================
  const testDate = addDaysVN(5); // > 24h in future
  let tc02Booking = null;
  try {
    const res = await api("POST", "/api/bookings", {
      token: u1Token,
      body: {
        courtId: testCourt._id,
        date: testDate,
        startTime: "08:00",
        endTime: "09:00",
        note: `${PREFIX}TC02`,
      },
    });
    tc02Booking = res.data?.booking;
    if (tc02Booking?._id) cleanup.bookings.push(tc02Booking._id);
    const hasCode = /^BHUB-[0-9A-F]{6}$/.test(tc02Booking?.checkInCode || "");
    const priceOk = (tc02Booking?.totalPrice || 0) > 0;
    const ok = res.status === 201 && hasCode && priceOk;
    record(
      "TC-02",
      "Đặt sân trực tuyến",
      ok,
      res.status,
      ok
        ? `Tạo thành công ${tc02Booking.checkInCode}, totalPrice=${tc02Booking.totalPrice}đ`
        : res.data?.message || JSON.stringify(res.data)
    );
  } catch (e) {
    record("TC-02", "Đặt sân trực tuyến", false, "ERR", e.message);
  }

  // ==================== TC-03: Chống trùng lịch ====================
  try {
    const res = await api("POST", "/api/bookings", {
      token: u2Token,
      body: {
        courtId: testCourt._id,
        date: testDate,
        startTime: "08:00",
        endTime: "09:00",
        note: `${PREFIX}TC03`,
      },
    });
    if (res.data?.booking?._id) cleanup.bookings.push(res.data.booking._id);
    const ok = res.status === 400 || res.status === 409;
    record(
      "TC-03",
      "Chống trùng lịch đặt sân",
      ok,
      res.status,
      ok ? `Từ chối trùng lịch: ${res.data?.message}` : `Không chặn trùng lịch (${res.status})`
    );
  } catch (e) {
    record("TC-03", "Chống trùng lịch đặt sân", false, "ERR", e.message);
  }

  // ==================== TC-04: Thanh toán VietQR - SePay Webhook ====================
  let tc04Booking = null;
  try {
    const sepayKey = (process.env.SEPAY_API_KEY || process.env.SEPAY_WEBHOOK_API_KEY || "").trim();
    const createRes = await api("POST", "/api/bookings", {
      token: u1Token,
      body: {
        courtId: testCourt._id,
        date: testDate,
        startTime: "09:00",
        endTime: "10:00",
        note: `${PREFIX}TC04`,
      },
    });
    tc04Booking = createRes.data?.booking;
    if (tc04Booking?._id) cleanup.bookings.push(tc04Booking._id);

    const badWebhook = await api("POST", "/api/webhooks/sepay", {
      headers: { Authorization: "Apikey WRONG_KEY_TEST" },
      body: {
        transferType: "in",
        transferAmount: tc04Booking.totalPrice,
        content: tc04Booking.checkInCode,
      },
    });

    const goodWebhook = await api("POST", "/api/webhooks/sepay", {
      headers: { Authorization: `Apikey ${sepayKey}` },
      body: {
        transferType: "in",
        transferAmount: tc04Booking.payableAmount ?? tc04Booking.totalPrice,
        content: `CK ${tc04Booking.checkInCode}`,
      },
    });

    const updated = await Booking.findById(tc04Booking._id).lean();
    const ok =
      badWebhook.status === 401 &&
      goodWebhook.status === 200 &&
      updated?.status === "confirmed" &&
      updated?.paymentStatus === "paid";

    record(
      "TC-04",
      "Thanh toán VietQR (SePay Webhook)",
      ok,
      `bad=${badWebhook.status}, ok=${goodWebhook.status}`,
      ok
        ? `Sai key trả 401; webhook hợp lệ chuyển ${tc04Booking.checkInCode} → confirmed/paid`
        : `bad=${badWebhook.status}, good=${goodWebhook.status}, db=${updated?.status}/${updated?.paymentStatus} (${goodWebhook.data?.message || ""})`
    );
  } catch (e) {
    record("TC-04", "Thanh toán VietQR (SePay Webhook)", false, "ERR", e.message);
  }

  // ==================== TC-05: Thanh toán bằng Ví BadmintonHub ====================
  let tc05Booking = null;
  try {
    // Credit wallet for u1
    await User.findByIdAndUpdate(u1._id, { $set: { walletBalance: 500000 } });
    const createRes = await api("POST", "/api/bookings", {
      token: u1Token,
      body: {
        courtId: testCourt._id,
        date: testDate,
        startTime: "10:00",
        endTime: "11:00",
        useWallet: true,
        note: `${PREFIX}TC05`,
      },
    });
    tc05Booking = createRes.data?.booking;
    if (tc05Booking?._id) cleanup.bookings.push(tc05Booking._id);

    const u1After = await User.findById(u1._id).lean();
    const expectedBalance = 500000 - (tc05Booking?.totalPrice || 0);
    const hasTxn = (u1After.walletTransactions || []).some(
      (t) => String(t.booking) === String(tc05Booking?._id)
    );
    const ok =
      createRes.status === 201 &&
      tc05Booking?.status === "confirmed" &&
      tc05Booking?.paymentStatus === "paid" &&
      u1After.walletBalance === expectedBalance &&
      hasTxn;

    record(
      "TC-05",
      "Thanh toán bằng Ví BadmintonHub",
      ok,
      createRes.status,
      ok
        ? `Đơn chuyển thẳng confirmed/paid; ví 500.000đ → ${u1After.walletBalance.toLocaleString("vi-VN")}đ, có walletTransactions`
        : `status=${tc05Booking?.status}/${tc05Booking?.paymentStatus}, bal=${u1After.walletBalance} (exp ${expectedBalance}), hasTxn=${hasTxn}`
    );
  } catch (e) {
    record("TC-05", "Thanh toán bằng Ví BadmintonHub", false, "ERR", e.message);
  }

  // ==================== TC-06: Hủy sân & hoàn tiền vào Ví ====================
  try {
    const beforeCancel = await User.findById(u1._id).lean();
    const cancelRes = await api("DELETE", `/api/bookings/${tc05Booking._id}`, {
      token: u1Token,
    });
    const afterCancel = await User.findById(u1._id).lean();
    const bAfter = await Booking.findById(tc05Booking._id).lean();
    const refunded = afterCancel.walletBalance - beforeCancel.walletBalance;
    const ok =
      cancelRes.status === 200 &&
      bAfter?.status === "cancelled" &&
      refunded > 0 &&
      refunded === (bAfter?.refundAmount || 0);

    record(
      "TC-06",
      "Hủy sân & hoàn tiền vào Ví",
      ok,
      cancelRes.status,
      ok
        ? `Hủy thành công (cancelled), hoàn ${refunded.toLocaleString("vi-VN")}đ (${bAfter.refundPercent}%) vào ví`
        : `status=${bAfter?.status}, refunded=${refunded}, refundAmount=${bAfter?.refundAmount} (${cancelRes.data?.message || ""})`
    );
  } catch (e) {
    record("TC-06", "Hủy sân & hoàn tiền vào Ví", false, "ERR", e.message);
  }

  // ==================== TC-08 (run before TC-07 or isolated): Quản lý ca làm việc Imprest ====================
  // Note: TC-07 POS checkout needs an open shift or works independently; let's open shift for POS temp user in TC-08, or run TC-07 then TC-08 cleanly!
  // Let's run TC-07 first (using tc04Booking which is confirmed & paid), then TC-08 (open + close shift for posUser).
  try {
    const ciRes = await api("PUT", `/api/pos/bookings/${tc04Booking._id}/checkin`, {
      token: posToken,
    });
    const svcRes = await api("POST", `/api/pos/bookings/${tc04Booking._id}/services`, {
      token: posToken,
      body: {
        items: [{ product: testProduct._id, quantity: 2 }],
        note: `${PREFIX}TC07`,
      },
    });
    if (svcRes.data?.serviceOrder?._id) {
      cleanup.serviceOrders.push(svcRes.data.serviceOrder._id);
    }
    const coRes = await api("PUT", `/api/pos/bookings/${tc04Booking._id}/checkout`, {
      token: posToken,
      body: { paymentMethod: "cash", checkoutNote: `${PREFIX}TC07` },
    });
    const bFinal = await Booking.findById(tc04Booking._id).lean();
    // Track any transactions created for this booking
    const txns = await Transaction.find({ booking: tc04Booking._id }).select("_id").lean();
    cleanup.transactions.push(...txns.map((t) => t._id));

    const ok =
      ciRes.status === 200 &&
      svcRes.status === 201 &&
      coRes.status === 200 &&
      bFinal?.status === "checked_out" &&
      (bFinal?.totalServiceFee || 0) === 30000;

    record(
      "TC-07",
      "Check-in / Check-out tại POS",
      ok,
      `ci=${ciRes.status}, svc=${svcRes.status}, co=${coRes.status}`,
      ok
        ? `confirmed → checked_in → checked_out; dịch vụ 2x15.000đ = ${bFinal.totalServiceFee.toLocaleString("vi-VN")}đ`
        : `ci=${ciRes.status}(${ciRes.data?.message || ""}), svc=${svcRes.status}(${svcRes.data?.message || ""}), co=${coRes.status}(${coRes.data?.message || ""}), status=${bFinal?.status}`
    );
  } catch (e) {
    record("TC-07", "Check-in / Check-out tại POS", false, "ERR", e.message);
  }

  // ==================== TC-08: Quản lý ca làm việc Imprest ====================
  try {
    const openRes = await api("POST", "/api/pos/shifts/open", {
      token: posToken,
      body: { floatAmount: 500000, openingNote: `${PREFIX}TC08` },
    });
    const shift = openRes.data?.shift;
    if (shift?._id) cleanup.shifts.push(shift._id);

    const closeRes = await api("PUT", `/api/pos/shifts/${shift?._id}/close`, {
      token: posToken,
      body: {
        actualCashCounted: 510000,
        discrepancyNote: `${PREFIX}Thừa 10k test`,
        confirmedLeaveFloat: true,
      },
    });
    const closed = closeRes.data?.shift;
    const expectedCash = closed?.expectedCash;
    const discrepancy = closed?.discrepancy;
    const ok =
      openRes.status === 201 &&
      closeRes.status === 200 &&
      closed?.status === "closed" &&
      expectedCash === 500000 &&
      discrepancy === 10000;

    record(
      "TC-08",
      "Quản lý ca làm việc (Imprest)",
      ok,
      `open=${openRes.status}, close=${closeRes.status}`,
      ok
        ? `Mở ca 500.000đ → đóng ca thực đếm 510.000đ: expectedCash=${expectedCash}, discrepancy=+${discrepancy}`
        : `open=${openRes.status}(${openRes.data?.message || ""}), close=${closeRes.status}(${closeRes.data?.message || ""}), exp=${expectedCash}, disc=${discrepancy}`
    );
  } catch (e) {
    record("TC-08", "Quản lý ca làm việc (Imprest)", false, "ERR", e.message);
  }

  // ==================== TC-09: Bảo trì sân v2 ====================
  try {
    const today = addDaysVN(0);
    // 1. POS submits critical inspection -> court auto-suspends (derived)
    const inspRes = await api("POST", "/api/inspections", {
      token: posToken,
      body: {
        court: testCourt._id,
        severity: "critical",
        items: [{ item: `${PREFIX}Đèn chập`, category: "lighting", result: "fail", note: "Cháy bóng" }],
        summary: `${PREFIX}Lỗi nghiêm trọng test`,
      },
    });
    const insp = inspRes.data?.inspection;
    if (insp?._id) cleanup.inspections.push(insp._id);

    // Verify court is blocked/suspended in courts-status
    const statusRes = await api("GET", "/api/pos/courts-status", { token: posToken });
    const cStatus = (statusRes.data?.courts || []).find(
      (c) => String(c._id) === String(testCourt._id)
    )?.currentStatus;

    // 2. Admin creates maintenance ticket linked to inspection
    const maintRes = await api("POST", "/api/maintenance", {
      token: adminToken,
      body: {
        court: testCourt._id,
        inspection: insp?._id,
        title: `${PREFIX}Thay bóng đèn test`,
        description: `${PREFIX}Sửa đèn sân tạm`,
        type: "emergency",
        priority: "urgent",
        startDate: today,
        endDate: today,
        startTime: "06:00",
        endTime: "22:00",
        blocksCourt: true,
        estimatedCost: 200000,
      },
    });
    const ticket = maintRes.data?.maintenance || maintRes.data?.ticket || maintRes.data?.data;
    if (ticket?._id) cleanup.maintenances.push(ticket._id);

    // 3. POS starts work -> updates log with cost -> finishes work
    const startRes = await api("POST", "/api/maintenance-logs/start", {
      token: posToken,
      body: { ticketId: ticket?._id },
    });
    const log = startRes.data?.log;
    if (log?._id) cleanup.maintenanceLogs.push(log._id);

    const updLogRes = await api("PUT", `/api/maintenance-logs/${log?._id}`, {
      token: posToken,
      body: {
        workDone: `${PREFIX}Đã thay bóng LED mới`,
        laborCost: 100000,
        partsCost: 150000,
      },
    });

    const finRes = await api("POST", "/api/maintenance-logs/finish", {
      token: posToken,
      body: { ticketId: ticket?._id },
    });

    // 4. POS submits acceptance inspection (pass)
    const accRes = await api("POST", "/api/inspections/acceptance", {
      token: posToken,
      body: {
        ticketId: ticket?._id,
        result: "pass",
        items: [{ item: `${PREFIX}Đèn sáng ổn định`, category: "lighting", result: "ok" }],
        note: `${PREFIX}Nghiệm thu đạt`,
      },
    });
    if (accRes.data?.inspection?._id) {
      cleanup.inspections.push(accRes.data.inspection._id);
    }

    // 5. Admin approves completion
    const compRes = await api("PUT", `/api/maintenance/${ticket?._id}/status`, {
      token: adminToken,
      body: { status: "completed", completionNote: `${PREFIX}Hoàn thành` },
    });
    const doneTicket = await Maintenance.findById(ticket?._id).lean();
    const statusAfter = await api("GET", "/api/pos/courts-status", { token: posToken });
    const cStatusAfter = (statusAfter.data?.courts || []).find(
      (c) => String(c._id) === String(testCourt._id)
    )?.currentStatus;

    const ok =
      inspRes.status === 201 &&
      cStatus === "suspended" &&
      maintRes.status === 201 &&
      startRes.status === 201 &&
      updLogRes.status === 200 &&
      finRes.status === 200 &&
      accRes.status === 201 &&
      compRes.status === 200 &&
      doneTicket?.status === "completed" &&
      typeof doneTicket?.downtimeMinutes === "number" &&
      cStatusAfter !== "suspended" &&
      cStatusAfter !== "maintenance";

    record(
      "TC-09",
      "Bảo trì sân hai vai trò (Maintenance v2)",
      ok,
      `insp=${inspRes.status}, maint=${maintRes.status}, comp=${compRes.status}`,
      ok
        ? `Critical → sân ${cStatus} → phiếu ${doneTicket.code} → log + nghiệm thu đạt → completed (downtime=${doneTicket.downtimeMinutes}p, cost=${doneTicket.cost}đ), sân mở lại (${cStatusAfter})`
        : `cStatus=${cStatus}, maint=${maintRes.status}(${maintRes.data?.message || ""}), start=${startRes.status}(${startRes.data?.message || ""}), fin=${finRes.status}(${finRes.data?.message || ""}), acc=${accRes.status}(${accRes.data?.message || ""}), comp=${compRes.status}(${compRes.data?.message || ""})`
    );
  } catch (e) {
    record("TC-09", "Bảo trì sân hai vai trò (Maintenance v2)", false, "ERR", e.message);
  }

  // ==================== TC-10: Đặt lịch cố định tháng & hủy theo batchId ====================
  try {
    const startDate = addDaysVN(10);
    const endDate = addDaysVN(25);
    const dow = new Date(`${startDate}T12:00:00+07:00`).getDay();

    const prevRes = await api("POST", "/api/bookings/preview-fixed-schedule", {
      token: u2Token,
      body: {
        courtId: testCourt._id,
        startDate,
        endDate,
        daysOfWeek: [dow],
        startTime: "14:00",
        endTime: "15:00",
      },
    });

    const createFixed = await api("POST", "/api/bookings/fixed-monthly", {
      token: u2Token,
      body: {
        courtId: testCourt._id,
        startDate,
        endDate,
        daysOfWeek: [dow],
        startTime: "14:00",
        endTime: "15:00",
        note: `${PREFIX}TC10`,
      },
    });
    const batchId = createFixed.data?.batchId;
    const createdBookings = createFixed.data?.bookings || [];
    cleanup.bookings.push(...createdBookings.map((b) => b._id));

    const cancelBatch = await api("PUT", `/api/bookings/batch/${batchId}/cancel`, {
      token: u2Token,
    });
    const afterBatch = await Booking.find({ batchId }).lean();
    const allCancelled =
      afterBatch.length >= 2 && afterBatch.every((b) => b.status === "cancelled");

    const ok =
      prevRes.status === 200 &&
      createFixed.status === 201 &&
      Boolean(batchId) &&
      cancelBatch.status === 200 &&
      allCancelled;

    record(
      "TC-10",
      "Đặt cố định tháng & hủy theo batchId",
      ok,
      `prev=${prevRes.status}, create=${createFixed.status}, cancel=${cancelBatch.status}`,
      ok
        ? `Preview OK, tạo ${afterBatch.length} buổi (batchId=${batchId}), hủy cả lô thành công`
        : `prev=${prevRes.status}, create=${createFixed.status}(${createFixed.data?.message || ""}), cancel=${cancelBatch.status}(${cancelBatch.data?.message || ""})`
    );
  } catch (e) {
    record("TC-10", "Đặt cố định tháng & hủy theo batchId", false, "ERR", e.message);
  }

  // ==================== TC-11: Đăng ký giải đấu (CAS guard) ====================
  try {
    const evType = await EventType.create({
      name: `${PREFIX}Loai_${RUN_ID}`,
      slug: `auto-test-${RUN_ID}`,
      isActive: true,
    });
    cleanup.eventTypes.push(evType._id);

    const regDeadline = new Date(Date.now() + 3 * 86400000);
    const evStart = new Date(Date.now() + 7 * 86400000);
    const evEnd = new Date(Date.now() + 8 * 86400000);

    const testEvent = await Event.create({
      name: `${PREFIX}GiaiDau_${RUN_ID}`,
      eventType: evType._id,
      status: "published",
      startDate: evStart,
      endDate: evEnd,
      registrationDeadline: regDeadline,
      location: `${PREFIX}Can Tho`,
      maxRegistrations: 1,
      registeredCount: 0,
      createdBy: adminUser._id,
    });
    cleanup.events.push(testEvent._id);

    const [reg1, reg2] = await Promise.all([
      api("POST", `/api/events/${testEvent._id}/register`, {
        token: u1Token,
        body: { fullName: `${PREFIX}VĐV 1`, phone: u1.phone },
      }),
      api("POST", `/api/events/${testEvent._id}/register`, {
        token: u2Token,
        body: { fullName: `${PREFIX}VĐV 2`, phone: u2.phone },
      }),
    ]);

    const regsInDb = await Registration.find({ event: testEvent._id }).lean();
    cleanup.registrations.push(...regsInDb.map((r) => r._id));
    const evAfter = await Event.findById(testEvent._id).lean();

    const statuses = [reg1.status, reg2.status].sort((a, b) => a - b);
    const ok =
      statuses[0] === 201 &&
      (statuses[1] === 400 || statuses[1] === 409) &&
      evAfter?.registeredCount === 1 &&
      regsInDb.length === 1;

    record(
      "TC-11",
      "Đăng ký giải đấu (CAS guard)",
      ok,
      `${reg1.status} / ${reg2.status}`,
      ok
        ? `Bắn đồng thời 2 request cho 1 suất cuối: 1 thành công (201), 1 từ chối (${statuses[1]}), registeredCount=1`
        : `statuses=${statuses.join("/")}, registeredCount=${evAfter?.registeredCount}, regs=${regsInDb.length} (${reg1.data?.message} | ${reg2.data?.message})`
    );
  } catch (e) {
    record("TC-11", "Đăng ký giải đấu (CAS guard)", false, "ERR", e.message);
  }

  // ==================== TC-12: Tiếp nhận & tra cứu phiếu sửa vợt ====================
  try {
    const phone = `0989${RUN_ID}`;
    const createTk = await api("POST", "/api/racket-services", {
      token: posToken,
      body: {
        customerName: `${PREFIX}KhachVot_${RUN_ID}`,
        customerPhone: phone,
        racketBrand: "Yonex Astrox 77",
        serviceType: "stringing",
        stringName: "BG65",
        tensionLbs: 26,
        serviceFee: 50000,
        materialFee: 120000,
        note: `${PREFIX}INTERNAL_SECRET_NOTE`,
      },
    });
    const tk = createTk.data?.ticket;
    if (tk?._id) cleanup.racketTickets.push(tk._id);

    const st1 = await api("PUT", `/api/racket-services/${tk?._id}/status`, {
      token: posToken,
      body: { status: "in_progress", note: "Đang căng" },
    });
    const st2 = await api("PUT", `/api/racket-services/${tk?._id}/status`, {
      token: posToken,
      body: { status: "completed", note: "Đã xong" },
    });

    const lookupRes = await api(
      "GET",
      `/api/racket-services/lookup?code=${encodeURIComponent(tk?.ticketCode || "")}&phone=${phone}`
    );
    const pubTk = lookupRes.data?.ticket;
    const hidesInternalNote = pubTk && pubTk.note === undefined && !JSON.stringify(pubTk).includes("INTERNAL_SECRET_NOTE");

    const ok =
      createTk.status === 201 &&
      st1.status === 200 &&
      st2.status === 200 &&
      lookupRes.status === 200 &&
      pubTk?.status === "completed" &&
      hidesInternalNote;

    record(
      "TC-12",
      "Tiếp nhận & tra cứu phiếu sửa vợt",
      ok,
      `create=${createTk.status}, lookup=${lookupRes.status}`,
      ok
        ? `Phiếu ${tk.ticketCode}: received → in_progress → completed; tra cứu công khai đúng tiến độ & ẩn ghi chú nội bộ`
        : `create=${createTk.status}(${createTk.data?.message || ""}), st1=${st1.status}, st2=${st2.status}, lookup=${lookupRes.status}, hidesNote=${hidesInternalNote}`
    );
  } catch (e) {
    record("TC-12", "Tiếp nhận & tra cứu phiếu sửa vợt", false, "ERR", e.message);
  }

  // ==================== TC-13: Phân quyền RBAC ====================
  try {
    const [rAdminUsers, rAdminAnalytics, rPosCourts, rPosShifts] = await Promise.all([
      api("GET", "/api/users", { token: u1Token }),
      api("GET", "/api/analytics/dashboard", { token: u1Token }),
      api("GET", "/api/pos/courts-status", { token: u1Token }),
      api("POST", "/api/pos/shifts/open", { token: u1Token, body: { floatAmount: 500000 } }),
    ]);

    const ok =
      rAdminUsers.status === 403 &&
      rAdminAnalytics.status === 403 &&
      rPosCourts.status === 403 &&
      rPosShifts.status === 403;

    record(
      "TC-13",
      "Phân quyền RBAC (user → Admin/POS)",
      ok,
      `${rAdminUsers.status}/${rAdminAnalytics.status}/${rPosCourts.status}/${rPosShifts.status}`,
      ok
        ? "Tài khoản role='user' bị chặn 403 Forbidden trên cả API Admin & POS"
        : `users=${rAdminUsers.status}, analytics=${rAdminAnalytics.status}, posCourts=${rPosCourts.status}, posShift=${rPosShifts.status}`
    );
  } catch (e) {
    record("TC-13", "Phân quyền RBAC (user → Admin/POS)", false, "ERR", e.message);
  }
}

async function cleanupAll() {
  try {
    if (mongoose.connection.readyState === 1) {
      if (cleanup.registrations.length) await Registration.deleteMany({ _id: { $in: cleanup.registrations } });
      if (cleanup.events.length) await Event.deleteMany({ _id: { $in: cleanup.events } });
      if (cleanup.eventTypes.length) await EventType.deleteMany({ _id: { $in: cleanup.eventTypes } });
      if (cleanup.maintenanceLogs.length) await MaintenanceLog.deleteMany({ _id: { $in: cleanup.maintenanceLogs } });
      if (cleanup.maintenances.length) await Maintenance.deleteMany({ _id: { $in: cleanup.maintenances } });
      if (cleanup.inspections.length) await Inspection.deleteMany({ _id: { $in: cleanup.inspections } });
      if (cleanup.shifts.length) await ShiftReport.deleteMany({ _id: { $in: cleanup.shifts } });
      if (cleanup.transactions.length) await Transaction.deleteMany({ _id: { $in: cleanup.transactions } });
      if (cleanup.serviceOrders.length) await ServiceOrder.deleteMany({ _id: { $in: cleanup.serviceOrders } });
      if (cleanup.bookings.length) await Booking.deleteMany({ _id: { $in: cleanup.bookings } });
      if (cleanup.racketTickets.length) await RacketServiceTicket.deleteMany({ _id: { $in: cleanup.racketTickets } });
      if (cleanup.products.length) await Product.deleteMany({ _id: { $in: cleanup.products } });
      if (cleanup.courts.length) await Court.deleteMany({ _id: { $in: cleanup.courts } });
      if (cleanup.users.length) await User.deleteMany({ _id: { $in: cleanup.users } });

      // Safety sweep by AUTO_TEST_ prefix
      const rx = new RegExp(`^${PREFIX}`, "i");
      await Promise.all([
        User.deleteMany({ name: rx }),
        Court.deleteMany({ name: rx }),
        Product.deleteMany({ name: rx }),
        Event.deleteMany({ name: rx }),
        EventType.deleteMany({ name: rx }),
        Maintenance.deleteMany({ title: rx }),
        RacketServiceTicket.deleteMany({ customerName: rx }),
      ]);

      // Verify 0 AUTO_TEST_ records remain
      const remaining = {
        users: await User.countDocuments({ name: rx }),
        courts: await Court.countDocuments({ name: rx }),
        products: await Product.countDocuments({ name: rx }),
        events: await Event.countDocuments({ name: rx }),
        maintenances: await Maintenance.countDocuments({ title: rx }),
        racketTickets: await RacketServiceTicket.countDocuments({ customerName: rx }),
      };
      console.log("\n=== CLEANUP VERIFICATION (AUTO_TEST_ remaining) ===");
      console.log(JSON.stringify(remaining));
    }
  } finally {
    if (spawnedServer) spawnedServer.kill();
    if (mongoose.connection.readyState === 1) await mongoose.disconnect();
  }
}

try {
  await main();
} finally {
  await cleanupAll();
}

console.log("\n=== BẢNG KẾT QUẢ KIỂM THỬ (TC-01 -> TC-13) ===");
console.log("| Mã | Chức năng | Trạng thái | HTTP Status | Ghi chú |");
console.log("| --- | --- | --- | --- | --- |");
for (const r of results) {
  console.log(`| ${r.tc} | ${r.name} | ${r.passed ? "ĐẠT" : "KHÔNG ĐẠT"} | ${r.status} | ${r.note} |`);
}
const passCount = results.filter((r) => r.passed).length;
console.log(`\nTổng kết: ${passCount}/${results.length} ĐẠT.`);
process.exit(passCount === results.length ? 0 : 1);
