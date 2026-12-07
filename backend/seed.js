const dns = require("dns");
dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();
const mongoose = require("mongoose");

const fmtDate = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }); // YYYY-MM-DD
};

const codeDate8 = (offsetDays = 0) => fmtDate(offsetDays).replace(/-/g, ""); // YYYYMMDD
const codeDate6 = (offsetDays = 0) => codeDate8(offsetDays).slice(2); // YYMMDD

const dateObj = (offsetDays = 0, hour = 10, min = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, min, 0, 0);
  return d;
};

// Đảm bảo mốc giờ hôm nay luôn thuộc ngày hôm nay và <= thời điểm hiện tại (kể cả khi chạy lúc 0h sáng)
const safeToday = (hour, min, fallbackSecAgo = 15) => {
  const now = new Date();
  const target = dateObj(0, hour, min);
  if (target <= now) return target;
  const startOfToday = dateObj(0, 0, 0);
  return new Date(Math.max(startOfToday.getTime(), now.getTime() - fallbackSecAgo * 1000));
};

async function run() {
  if (!process.env.MONGODB_URI) {
    throw new Error("Thiếu MONGODB_URI trong backend/.env");
  }

  console.log("⏳ Đang kết nối MongoDB Atlas...");
  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  console.log("✅ Đã kết nối:", db.databaseName, "| Ngày seed:", fmtDate(0));

  const d0_6 = codeDate6(0);
  const d0_8 = codeDate8(0);
  const d1_6 = codeDate6(-1);
  const d2_6 = codeDate6(-2);
  const d3_6 = codeDate6(-3);

  // 1. Tự tạo tài khoản nền nếu chưa có + sửa tên POS + đồng bộ Ví khách hàng
  let bcrypt;
  try {
    bcrypt = require("bcryptjs");
  } catch {
    bcrypt = require("bcrypt");
  }
  const hashedPassword = await bcrypt.hash("123456", 10);

  await db.collection("users").updateMany(
    { email: "posstaff@badminton.com" },
    { $set: { name: "Nhân Viên Quầy" } }
  );

  let admin = await db.collection("users").findOne({ role: "admin" });
  if (!admin) {
    const res = await db.collection("users").insertOne({
      name: "Quản Trị Viên",
      email: "admin@badminton.com",
      password: hashedPassword,
      phone: "0901000001",
      role: "admin",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    admin = await db.collection("users").findOne({ _id: res.insertedId });
  }

  let posStaff = await db.collection("users").findOne({ role: "pos_staff" });
  if (!posStaff) {
    const res = await db.collection("users").insertOne({
      name: "Nhân Viên Quầy",
      email: "posstaff@badminton.com",
      password: hashedPassword,
      phone: "0901000002",
      role: "pos_staff",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    posStaff = await db.collection("users").findOne({ _id: res.insertedId });
  }

  let customer =
    (await db
      .collection("users")
      .findOne({ email: "nguyenhuynhvanthuan1012@gmail.com" })) ||
    (await db.collection("users").findOne({ role: "user" }));
  if (!customer) {
    const res = await db.collection("users").insertOne({
      name: "Nguyễn Huỳnh Văn Thuận",
      email: "nguyenhuynhvanthuan1012@gmail.com",
      password: hashedPassword,
      phone: "0794729278",
      role: "user",
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    customer = await db.collection("users").findOne({ _id: res.insertedId });
  }

  const customerPhone = customer.phone || "0794729278";
  await db.collection("users").updateOne(
    { _id: customer._id },
    {
      $set: {
        name: "Nguyễn Huỳnh Văn Thuận",
        phone: customerPhone,
        walletBalance: 200000,
        walletTransactions: [
          {
            type: "refund",
            amount: 270000,
            balanceAfter: 270000,
            description: "Hoàn tiền 100% hủy đặt sân trước 24h (BHUB-RF0001)",
            createdAt: dateObj(-1, 14, 20),
          },
          {
            type: "payment",
            amount: -70000,
            balanceAfter: 200000,
            description: "Thanh toán đặt Sân A2 - VIP bằng Ví BadmintonHub",
            createdAt: safeToday(8, 15, 40),
          },
        ],
      },
    }
  );
  customer.name = "Nguyễn Huỳnh Văn Thuận";
  customer.phone = customerPhone;

  // 2. Dọn sạch dữ liệu demo cũ (KHÔNG xóa users, systemsettings, cancellationpolicies)
  const collectionsToReset = [
    "courts",
    "pricingrules",
    "products",
    "checklisttemplates",
    "inspections",
    "maintenances",
    "events",
    "registrations",
    "racketservicetickets",
    "bookings",
    "serviceorders",
    "transactions",
    "shiftreports",
  ];
  for (const col of collectionsToReset) {
    await db.collection(col).deleteMany({});
  }

  // 3. Tạo 6 sân chuẩn kèm ảnh minh họa
  const now = new Date();
  const courtImgA =
    "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?auto=format&fit=crop&w=800&q=80";
  const courtImgB =
    "https://images.unsplash.com/photo-1613918108466-292b78a8ef95?auto=format&fit=crop&w=800&q=80";
  const courtImgC =
    "https://images.unsplash.com/photo-1521537634581-0dced2fee2ef?auto=format&fit=crop&w=800&q=80";

  const courtsData = [
    {
      name: "Sân A1 - VIP",
      description: "Thảm Taraflex cao cấp thi đấu, đèn LED chống lóa, điều hòa mát lạnh",
      type: "A",
      pricePerHour: 70000,
      services: ["Thảm Taraflex", "Đèn LED 1000 Lux", "Điều hòa", "Nước suối miễn phí", "Wifi tốc độ cao", "Tủ đồ khóa từ"],
      images: [courtImgA],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Sân A2 - VIP",
      description: "Sân VIP đạt chuẩn thi đấu quốc tế, không gian rộng rãi thoáng mát",
      type: "A",
      pricePerHour: 70000,
      services: ["Thảm Taraflex", "Đèn LED 1000 Lux", "Điều hòa", "Nước suối miễn phí", "Wifi tốc độ cao", "Tủ đồ khóa từ"],
      images: [courtImgA],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Sân B1",
      description: "Thảm cao su tiêu chuẩn BWF, phù hợp tập luyện và giao lưu CLB",
      type: "B",
      pricePerHour: 50000,
      services: ["Thảm cao su BWF", "Đèn LED 600 Lux", "Quạt mát công suất lớn", "Ghế chờ", "Wifi miễn phí"],
      images: [courtImgB],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Sân B2",
      description: "Thảm cao su đàn hồi tốt, vị trí thoáng gần khu vực nghỉ ngơi",
      type: "B",
      pricePerHour: 50000,
      services: ["Thảm cao su BWF", "Đèn LED 600 Lux", "Quạt mát công suất lớn", "Ghế chờ", "Wifi miễn phí"],
      images: [courtImgB],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Sân C1",
      description: "Sân phong trào tiết kiệm chi phí, phù hợp sinh viên và người mới",
      type: "C",
      pricePerHour: 30000,
      services: ["Thảm tiêu chuẩn", "Đèn chiếu sáng", "Quạt xoay", "Ghế ngồi nghỉ"],
      images: [courtImgC],
      status: "active",
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Sân C2",
      description: "Sân phong trào khu vực cuối nhà thi đấu (đang bảo trì đèn LED)",
      type: "C",
      pricePerHour: 30000,
      services: ["Thảm tiêu chuẩn", "Đèn chiếu sáng", "Quạt xoay", "Ghế ngồi nghỉ"],
      images: [courtImgC],
      status: "maintenance",
      createdAt: now,
      updatedAt: now,
    },
  ];
  const courtRes = await db.collection("courts").insertMany(courtsData);
  const [cA1, cA2, cB1, cB2, cC1, cC2] = Object.values(courtRes.insertedIds);

  // 4. Quy tắc giá động (để Bản đồ giá lên đủ màu)
  await db.collection("pricingrules").insertMany([
    {
      name: "Giờ vàng buổi tối",
      type: "peak",
      daysOfWeek: [1, 2, 3, 4, 5],
      startHour: 17,
      endHour: 21,
      priceMultiplier: 1.2,
      priority: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Giá cuối tuần",
      type: "weekend",
      daysOfWeek: [0, 6],
      startHour: 6,
      endHour: 22,
      priceMultiplier: 1.3,
      priority: 2,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      name: "Phụ thu cao điểm cuối tuần",
      type: "holiday",
      daysOfWeek: [0, 6],
      startHour: 17,
      endHour: 21,
      priceMultiplier: 1.5,
      priority: 3,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // 5. Sản phẩm & Kho (đủ 4 danh mục)
  const productsData = [
    { name: "Nước suối Aquafina", category: "drink", price: 10000, unit: "chai", stockQuantity: 45, lowStockThreshold: 10, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Revive chanh muối", category: "drink", price: 15000, unit: "chai", stockQuantity: 32, lowStockThreshold: 10, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Trà đào cam sả", category: "drink", price: 20000, unit: "ly", stockQuantity: 24, lowStockThreshold: 5, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Bánh mì ngọt", category: "snack", price: 15000, unit: "ổ", stockQuantity: 18, lowStockThreshold: 5, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Quấn cán vợt Yonex", category: "consumable", price: 25000, unit: "cái", stockQuantity: 40, lowStockThreshold: 10, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Ống cầu lông Yonex AS-02", category: "consumable", price: 220000, unit: "ống", stockQuantity: 16, lowStockThreshold: 5, isRentable: false, depositAmount: 0, isActive: true, createdAt: now, updatedAt: now },
    { name: "Thuê vợt cầu lông Yonex", category: "rental", price: 50000, unit: "cây", stockQuantity: 10, lowStockThreshold: 3, isRentable: true, depositAmount: 500000, isActive: true, createdAt: now, updatedAt: now },
    { name: "Thuê giày cầu lông Lining", category: "rental", price: 30000, unit: "đôi", stockQuantity: 8, lowStockThreshold: 3, isRentable: true, depositAmount: 200000, isActive: true, createdAt: now, updatedAt: now },
  ];
  const prodRes = await db.collection("products").insertMany(productsData);
  const pIds = Object.values(prodRes.insertedIds);

  // 6. Checklist mẫu + Báo cáo kiểm tra sân + Phiếu bảo trì
  await db.collection("checklisttemplates").insertMany([
    { item: "Độ phẳng và độ bám thảm sân", category: "floor", isActive: true, createdAt: now, updatedAt: now },
    { item: "Hệ thống đèn LED chiếu sáng", category: "lighting", isActive: true, createdAt: now, updatedAt: now },
    { item: "Lưới cầu lông và trụ căng lưới", category: "net_post", isActive: true, createdAt: now, updatedAt: now },
    { item: "Vạch kẻ biên sân rõ nét", category: "line_marking", isActive: true, createdAt: now, updatedAt: now },
    { item: "Quạt mát và hệ thống thông gió", category: "ventilation", isActive: true, createdAt: now, updatedAt: now },
  ]);

  await db.collection("inspections").insertMany([
    {
      court: cA1,
      type: "routine",
      date: fmtDate(0),
      inspectedBy: posStaff._id,
      items: [
        { item: "Độ phẳng và độ bám thảm sân", status: "ok", note: "" },
        { item: "Hệ thống đèn LED chiếu sáng", status: "ok", note: "" },
      ],
      severity: "none",
      note: "Sân hoạt động ổn định",
      createdAt: safeToday(7, 30, 50),
      updatedAt: safeToday(7, 30, 50),
    },
    {
      court: cC2,
      type: "routine",
      date: fmtDate(0),
      inspectedBy: posStaff._id,
      items: [
        { item: "Hệ thống đèn LED chiếu sáng", status: "damaged", note: "Bóng góc cuối sân bị chập chờn" },
        { item: "Lưới cầu lông và trụ căng lưới", status: "ok", note: "" },
      ],
      severity: "needs_repair",
      note: "Cần thay bộ nguồn và bóng đèn LED góc phải Sân C2",
      createdAt: safeToday(8, 0, 45),
      updatedAt: safeToday(8, 0, 45),
    },
  ]);

  await db.collection("maintenances").insertMany([
    {
      ticketCode: `BT-${d0_6}-001`,
      court: cC2,
      title: "Thay bóng đèn LED và kiểm tra bộ nguồn",
      description: "Thay mới 2 bóng LED 150W bị chập chờn góc cuối Sân C2",
      startDate: fmtDate(0),
      endDate: fmtDate(1),
      startTime: "08:00",
      endTime: "18:00",
      maintenanceType: "emergency",
      category: "lighting",
      priority: "high",
      requiresClosure: true,
      status: "in_progress",
      costLabor: 150000,
      costMaterial: 250000,
      costContractor: 0,
      costTotal: 400000,
      executorType: "in_house",
      isUnderWarranty: false,
      createdBy: admin._id,
      isDeleted: false,
      statusHistory: [
        { status: "pending", note: "Tạo phiếu từ báo cáo kiểm tra", changedAt: safeToday(8, 15, 40) },
        { status: "in_progress", note: "Nhân viên bắt đầu thay đèn", changedAt: safeToday(9, 0, 30) },
      ],
      createdAt: safeToday(8, 15, 40),
      updatedAt: safeToday(9, 0, 30),
    },
    {
      ticketCode: `BT-${d0_6}-002`,
      court: cB2,
      title: "Kiểm tra định kỳ độ căng lưới và trụ sân",
      description: "Bảo dưỡng định kỳ hàng tháng không cần đóng sân",
      startDate: fmtDate(2),
      endDate: fmtDate(2),
      startTime: "13:00",
      endTime: "15:00",
      maintenanceType: "periodic",
      category: "net_post",
      priority: "low",
      requiresClosure: false,
      status: "pending",
      costLabor: 0,
      costMaterial: 0,
      costContractor: 0,
      costTotal: 0,
      executorType: "in_house",
      isUnderWarranty: false,
      createdBy: admin._id,
      isDeleted: false,
      statusHistory: [{ status: "pending", note: "Lên lịch bảo dưỡng định kỳ", changedAt: now }],
      createdAt: now,
      updatedAt: now,
    },
  ]);

  // 7. Loại sự kiện, Giải đấu & Đăng ký giải đấu
  const defaultEventTypes = [
    { name: "Giải cá nhân", isActive: true, note: "Thi đấu đơn nam / đơn nữ loại trực tiếp" },
    { name: "Giải đôi", isActive: true, note: "Thi đấu đôi nam, đôi nữ hoặc đôi nam nữ (2 VĐV/đội)" },
    { name: "Giải đồng đội", isActive: true, note: "Thi đấu theo CLB gồm nhiều nội dung" },
    { name: "Giải giao hữu", isActive: true, note: "Giao lưu cọ xát phong trào" },
  ];
  const eventTypeIds = {};
  for (const et of defaultEventTypes) {
    const res = await db.collection("eventtypes").findOneAndUpdate(
      { name: et.name },
      { $setOnInsert: { ...et, createdAt: now, updatedAt: now } },
      { upsert: true, returnDocument: "after" }
    );
    eventTypeIds[et.name] = res._id;
  }

  const eventRes = await db.collection("events").insertMany([
    {
      name: "Giải Cầu Lông Mở Rộng BadmintonHub 2026",
      type: eventTypeIds["Giải đôi"],
      court: cA1,
      posterUrl: courtImgA,
      startDate: dateObj(14, 7, 30),
      endDate: dateObj(15, 18, 0),
      registrationDeadline: dateObj(12, 23, 59),
      maxRegistrations: 16,
      registeredCount: 1,
      sponsors: ["Yonex Việt Nam", "Lining Cần Thơ"],
      status: "published",
      results: [],
      description: "Giải đấu phong trào thường niên quy tụ các tay vợt xuất sắc khu vực Cần Thơ.",
      isDeleted: false,
      createdAt: dateObj(-3),
      updatedAt: now,
    },
    {
      name: "Giải Giao Hữu Mùa Thu BadmintonHub 2026",
      type: eventTypeIds["Giải cá nhân"],
      court: cB1,
      posterUrl: courtImgB,
      startDate: dateObj(-20, 8, 0),
      endDate: dateObj(-19, 17, 0),
      registrationDeadline: dateObj(-22, 23, 59),
      maxRegistrations: 16,
      registeredCount: 12,
      sponsors: ["Victor Sport", "BadmintonHub"],
      status: "published",
      results: [
        { rank: 1, name: "Nguyễn Minh Khoa" },
        { rank: 2, name: "Trần Quốc Bảo" },
        { rank: 3, name: "Lê Hoàng Nam" },
        { rank: 4, name: "Phạm Gia Huy" },
        { rank: 5, name: "Võ Tuấn Kiệt" },
      ],
      description: "Giải giao lưu đơn nam/nữ chào mùa thu dành cho hội viên thân thiết.",
      isDeleted: false,
      createdAt: dateObj(-30),
      updatedAt: dateObj(-18),
    },
  ]);
  const [ev1] = Object.values(eventRes.insertedIds);

  await db.collection("registrations").insertOne({
    event: ev1,
    user: customer._id,
    name: customer.name,
    phone: customer.phone,
    gender: "Nam",
    skillLevel: "Khá",
    partnerOrTeamName: "Team CTUT",
    note: "Đăng ký nội dung đôi nam",
    status: "registered",
    createdAt: dateObj(-1),
    updatedAt: dateObj(-1),
  });

  // 8. Dịch vụ căng vợt (3 phiếu đủ trạng thái; phiếu 1 khớp SĐT khách hàng)
  await db.collection("racketservicetickets").insertMany([
    {
      ticketCode: `SV-${d0_6}-001`,
      customer: customer._id,
      customerName: customer.name,
      customerPhone: customer.phone,
      racketBrand: "Yonex Astrox 88D Pro",
      racketDescription: "Màu đen vàng, khung nguyên vẹn",
      conditionAtReceive: "Đứt dây giữa mặt vợt",
      serviceType: "stringing",
      stringName: "Yonex BG65 Ti",
      isCustomerString: false,
      tensionLbs: 26,
      serviceFee: 40000,
      materialFee: 110000,
      totalAmount: 150000,
      paymentStatus: "unpaid",
      status: "in_progress",
      statusHistory: [
        { status: "received", note: "Tiếp nhận tại quầy", changedAt: safeToday(9, 0, 35) },
        { status: "in_progress", note: "Đang tiến hành căng dây 26 lbs", changedAt: safeToday(10, 30, 20) },
      ],
      receivedAt: safeToday(9, 0, 35),
      estimatedReadyAt: dateObj(0, 18, 0),
      receivedBy: posStaff._id,
      createdAt: safeToday(9, 0, 35),
      updatedAt: safeToday(10, 30, 20),
    },
    {
      ticketCode: `SV-${d0_6}-002`,
      customerName: "Lê Quốc Huy",
      customerPhone: "0939111222",
      racketBrand: "Lining Axforce 90",
      racketDescription: "Vợt 4U",
      conditionAtReceive: "Quấn cán cũ bị mòn",
      serviceType: "grip",
      stringName: "",
      isCustomerString: false,
      tensionLbs: null,
      serviceFee: 10000,
      materialFee: 25000,
      totalAmount: 35000,
      paymentStatus: "unpaid",
      status: "received",
      statusHistory: [{ status: "received", note: "Chờ kỹ thuật viên xử lý", changedAt: safeToday(11, 0, 15) }],
      receivedAt: safeToday(11, 0, 15),
      estimatedReadyAt: dateObj(0, 17, 0),
      receivedBy: posStaff._id,
      createdAt: safeToday(11, 0, 15),
      updatedAt: safeToday(11, 0, 15),
    },
    {
      ticketCode: `SV-${d0_6}-003`,
      customerName: "Phạm Thảo Vy",
      customerPhone: "0907555666",
      racketBrand: "Victor Thruster F",
      racketDescription: "Vợt 4U trắng xanh",
      conditionAtReceive: "Thay dây mới",
      serviceType: "stringing",
      stringName: "Yonex BG80",
      isCustomerString: false,
      tensionLbs: 25,
      serviceFee: 40000,
      materialFee: 140000,
      totalAmount: 180000,
      paymentStatus: "paid",
      status: "completed",
      statusHistory: [
        { status: "received", note: "Tiếp nhận vợt", changedAt: dateObj(-1, 15, 0) },
        { status: "in_progress", note: "Đang căng dây", changedAt: dateObj(-1, 16, 0) },
        { status: "completed", note: "Đã căng xong, chờ khách đến lấy", changedAt: safeToday(8, 30, 25) },
      ],
      receivedAt: dateObj(-1, 15, 0),
      estimatedReadyAt: dateObj(0, 10, 0),
      completedAt: safeToday(8, 30, 25),
      receivedBy: posStaff._id,
      createdAt: dateObj(-1, 15, 0),
      updatedAt: safeToday(8, 30, 25),
    },
  ]);

  // 9. Ca làm việc POS (1 ca đã đóng hôm qua + 1 ca đang mở hôm nay)
  const shiftOpenTime = safeToday(6, 0, 55);
  const shiftRes = await db.collection("shiftreports").insertMany([
    {
      staff: posStaff._id,
      staffName: "Nhân Viên Quầy",
      shiftDate: fmtDate(-1),
      openedAt: dateObj(-1, 6, 0),
      closedAt: dateObj(-1, 22, 0),
      floatAmount: 500000,
      cashRevenue: 320000,
      cashRefundOut: 0,
      expectedCash: 820000,
      actualCashCounted: 820000,
      discrepancy: 0,
      amountWithdrawn: 320000,
      amountLeftForNextShift: 500000,
      totalTransferIn: 240000,
      bookingCount: 4,
      walkInCount: 1,
      serviceOrderCount: 2,
      refundCount: 0,
      handoverStatus: "confirmed",
      handoverConfirmedBy: posStaff._id,
      handoverConfirmedByName: "Nhân Viên Quầy",
      handoverConfirmedAt: shiftOpenTime,
      handoverReceivedAmount: 500000,
      status: "closed",
      createdAt: dateObj(-1, 6, 0),
      updatedAt: dateObj(-1, 22, 0),
    },
    {
      staff: posStaff._id,
      staffName: "Nhân Viên Quầy",
      shiftDate: fmtDate(0),
      openedAt: shiftOpenTime,
      floatAmount: 500000,
      cashRevenue: 430000,
      cashRefundOut: 0,
      expectedCash: 930000,
      totalTransferIn: 210000,
      bookingCount: 3,
      walkInCount: 1,
      serviceOrderCount: 3,
      refundCount: 0,
      handoverStatus: "pending",
      status: "open",
      createdAt: shiftOpenTime,
      updatedAt: now,
    },
  ]);
  const [closedShiftId, openShiftId] = Object.values(shiftRes.insertedIds);

  // 10. Bookings trải đều 3 ngày trước + hôm nay + ngày mai
  const mkBreakdown = (startH, pricePerSlot, ruleType = "normal", ruleName = "Giá thường") => [
    { timeSlot: `${String(startH).padStart(2, "0")}:00 - ${String(startH).padStart(2, "0")}:30`, price: pricePerSlot, ruleType, ruleName },
    { timeSlot: `${String(startH).padStart(2, "0")}:30 - ${String(startH + 1).padStart(2, "0")}:00`, price: pricePerSlot, ruleType, ruleName },
  ];

  const bookingsData = [
    {
      user: customer._id,
      court: cA1,
      bookingType: "casual",
      date: fmtDate(0),
      startTime: "18:00",
      endTime: "19:00",
      originalPrice: 84000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 84000,
      priceBreakdown: mkBreakdown(18, 42000, "peak", "Giờ vàng buổi tối"),
      walletUsed: 0,
      payableAmount: 84000,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-TD0001",
      checkedIn: true,
      checkedInAt: safeToday(17, 55, 25),
      checkedInBy: posStaff._id,
      createdAt: safeToday(9, 10, 35),
      updatedAt: safeToday(17, 55, 25),
    },
    {
      user: customer._id,
      court: cB1,
      bookingType: "walk-in",
      date: fmtDate(0),
      startTime: "19:00",
      endTime: "20:00",
      originalPrice: 60000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 60000,
      priceBreakdown: mkBreakdown(19, 30000, "peak", "Giờ vàng buổi tối"),
      walletUsed: 0,
      payableAmount: 60000,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-WI0002",
      checkedIn: true,
      checkedInAt: safeToday(19, 0, 20),
      checkedInBy: posStaff._id,
      customerPhone: "0918222333",
      note: "Khách vãng lai tại quầy",
      createdAt: safeToday(18, 55, 22),
      updatedAt: safeToday(19, 0, 20),
    },
    {
      user: customer._id,
      court: cA2,
      bookingType: "casual",
      date: fmtDate(1),
      startTime: "08:00",
      endTime: "09:00",
      originalPrice: 70000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 70000,
      priceBreakdown: mkBreakdown(8, 35000),
      walletUsed: 70000,
      payableAmount: 0,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-WL0003",
      checkedIn: false,
      createdAt: safeToday(8, 15, 40),
      updatedAt: safeToday(8, 15, 40),
    },
    {
      user: customer._id,
      court: cB2,
      bookingType: "casual",
      date: fmtDate(1),
      startTime: "16:00",
      endTime: "17:00",
      originalPrice: 50000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 50000,
      priceBreakdown: mkBreakdown(16, 25000),
      walletUsed: 0,
      payableAmount: 50000,
      refundToWallet: false,
      status: "pending",
      paymentStatus: "unpaid",
      checkInCode: "BHUB-PD0004",
      checkedIn: false,
      createdAt: safeToday(11, 20, 10),
      updatedAt: safeToday(11, 20, 10),
    },
    {
      user: customer._id,
      court: cA1,
      bookingType: "casual",
      date: fmtDate(3),
      startTime: "09:00",
      endTime: "11:00",
      originalPrice: 140000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 140000,
      priceBreakdown: mkBreakdown(9, 35000),
      walletUsed: 0,
      payableAmount: 140000,
      refundToWallet: true,
      status: "cancelled",
      paymentStatus: "refunded",
      checkInCode: "BHUB-RF0001",
      checkedIn: false,
      cancelledAt: dateObj(-1, 14, 20),
      refundPercent: 100,
      refundAmount: 140000,
      createdAt: dateObj(-2, 10, 0),
      updatedAt: dateObj(-1, 14, 20),
    },
    {
      user: customer._id,
      court: cA1,
      bookingType: "casual",
      date: fmtDate(-1),
      startTime: "17:00",
      endTime: "19:00",
      originalPrice: 168000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 168000,
      priceBreakdown: mkBreakdown(17, 42000, "peak", "Giờ vàng buổi tối"),
      walletUsed: 0,
      payableAmount: 168000,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-HS0005",
      checkedIn: true,
      review: { rating: 5, comment: "Sân VIP thảm đẹp, đèn sáng không chói mắt!", createdAt: dateObj(-1, 20, 0) },
      createdAt: dateObj(-2, 16, 0),
      updatedAt: dateObj(-1, 20, 0),
    },
    {
      user: customer._id,
      court: cB1,
      bookingType: "casual",
      date: fmtDate(-2),
      startTime: "18:00",
      endTime: "20:00",
      originalPrice: 120000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 120000,
      priceBreakdown: mkBreakdown(18, 30000, "peak", "Giờ vàng buổi tối"),
      walletUsed: 0,
      payableAmount: 120000,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-HS0006",
      checkedIn: true,
      createdAt: dateObj(-3, 14, 0),
      updatedAt: dateObj(-2, 20, 0),
    },
    {
      user: customer._id,
      court: cC1,
      bookingType: "casual",
      date: fmtDate(-3),
      startTime: "15:00",
      endTime: "17:00",
      originalPrice: 60000,
      loyaltyTierApplied: "Đồng",
      discountPercent: 0,
      discountAmount: 0,
      totalPrice: 60000,
      priceBreakdown: mkBreakdown(15, 15000),
      walletUsed: 0,
      payableAmount: 60000,
      refundToWallet: false,
      status: "confirmed",
      paymentStatus: "paid",
      checkInCode: "BHUB-HS0007",
      checkedIn: true,
      createdAt: dateObj(-4, 11, 0),
      updatedAt: dateObj(-3, 17, 0),
    },
  ];
  const bkRes = await db.collection("bookings").insertMany(bookingsData);
  const bIds = Object.values(bkRes.insertedIds);

  // 11. Đơn bán hàng POS & Thuê thiết bị
  const soRes = await db.collection("serviceorders").insertMany([
    {
      orderNumber: `SO-${d0_8}-1001`,
      createdBy: posStaff._id,
      createdByName: "Nhân Viên Quầy",
      booking: bIds[0],
      items: [
        { product: pIds[1], productName: "Revive chanh muối", productCategory: "drink", quantity: 2, unitPrice: 15000, subtotal: 30000, isRentable: false, depositPerItem: 0, rentalStatus: null },
        { product: pIds[5], productName: "Ống cầu lông Yonex AS-02", productCategory: "consumable", quantity: 1, unitPrice: 220000, subtotal: 220000, isRentable: false, depositPerItem: 0, rentalStatus: null },
      ],
      subtotalAmount: 250000,
      totalDeposit: 0,
      totalAmount: 250000,
      refundAmount: 0,
      damageFeeTotal: 0,
      status: "paid",
      paymentMethod: "cash",
      paidAt: safeToday(18, 5, 18),
      orderType: "booking",
      note: "Giao ra Sân A1 - VIP",
      createdAt: safeToday(18, 5, 18),
      updatedAt: safeToday(18, 5, 18),
    },
    {
      orderNumber: `SO-${d0_8}-1002`,
      createdBy: posStaff._id,
      createdByName: "Nhân Viên Quầy",
      booking: bIds[0],
      items: [
        {
          product: pIds[6],
          productName: "Thuê vợt cầu lông Yonex",
          productCategory: "rental",
          quantity: 1,
          unitPrice: 50000,
          subtotal: 50000,
          isRentable: true,
          depositPerItem: 500000,
          rentalStatus: "in_use",
          rentalDamageFee: 0,
        },
      ],
      subtotalAmount: 50000,
      totalDeposit: 500000,
      totalAmount: 550000,
      refundAmount: 0,
      damageFeeTotal: 0,
      status: "paid",
      paymentMethod: "cash",
      paidAt: safeToday(18, 10, 14),
      orderType: "booking",
      note: "Khách thuê vợt đánh ca tối",
      createdAt: safeToday(18, 10, 14),
      updatedAt: safeToday(18, 10, 14),
    },
    {
      orderNumber: `SO-${d0_8}-1003`,
      createdBy: posStaff._id,
      createdByName: "Nhân Viên Quầy",
      items: [
        {
          product: pIds[7],
          productName: "Thuê giày cầu lông Lining",
          productCategory: "rental",
          quantity: 1,
          unitPrice: 30000,
          subtotal: 30000,
          isRentable: true,
          depositPerItem: 200000,
          rentalStatus: "returned_good",
          rentalReturnedAt: safeToday(11, 30, 8),
          rentalDamageFee: 0,
        },
      ],
      subtotalAmount: 30000,
      totalDeposit: 200000,
      totalAmount: 230000,
      refundAmount: 200000,
      damageFeeTotal: 0,
      status: "paid",
      paymentMethod: "cash",
      paidAt: safeToday(9, 30, 30),
      orderType: "pos",
      note: "Đã trả giày nguyên vẹn, hoàn cọc 200.000đ",
      createdAt: safeToday(9, 30, 30),
      updatedAt: safeToday(11, 30, 8),
    },
  ]);
  const soIds = Object.values(soRes.insertedIds);

  // 12. Giao dịch tài chính (nuôi Dashboard + Biểu đồ Thống kê nhiều ngày)
  await db.collection("transactions").insertMany([
    { transactionCode: `TX-${d3_6}-01`, type: "booking_payment", amount: 60000, paymentMethod: "transfer", booking: bIds[7], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", status: "completed", paidAt: dateObj(-3, 14, 0), createdAt: dateObj(-3, 14, 0), updatedAt: dateObj(-3, 14, 0) },
    { transactionCode: `TX-${d2_6}-01`, type: "booking_payment", amount: 120000, paymentMethod: "qr", booking: bIds[6], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", status: "completed", paidAt: dateObj(-2, 16, 0), createdAt: dateObj(-2, 16, 0), updatedAt: dateObj(-2, 16, 0) },
    { transactionCode: `TX-${d1_6}-01`, type: "booking_payment", amount: 168000, paymentMethod: "qr", booking: bIds[5], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: closedShiftId, status: "completed", paidAt: dateObj(-1, 17, 0), createdAt: dateObj(-1, 17, 0), updatedAt: dateObj(-1, 17, 0) },
    { transactionCode: `TX-${d1_6}-02`, type: "service_payment", amount: 150000, paymentMethod: "cash", customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: closedShiftId, status: "completed", paidAt: dateObj(-1, 18, 30), createdAt: dateObj(-1, 18, 30), updatedAt: dateObj(-1, 18, 30) },
    { transactionCode: `TX-${d0_6}-01`, type: "booking_payment", amount: 84000, paymentMethod: "qr", booking: bIds[0], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(9, 12, 34), createdAt: safeToday(9, 12, 34), updatedAt: safeToday(9, 12, 34) },
    { transactionCode: `TX-${d0_6}-02`, type: "booking_payment", amount: 60000, paymentMethod: "cash", booking: bIds[1], customer: customer._id, customerName: "Trần Minh Tâm", staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(19, 0, 20), createdAt: safeToday(19, 0, 20), updatedAt: safeToday(19, 0, 20) },
    { transactionCode: `TX-${d0_6}-03`, type: "service_payment", amount: 250000, paymentMethod: "cash", serviceOrder: soIds[0], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(18, 5, 18), createdAt: safeToday(18, 5, 18), updatedAt: safeToday(18, 5, 18) },
    { transactionCode: `TX-${d0_6}-04`, type: "service_payment", amount: 50000, paymentMethod: "cash", serviceOrder: soIds[1], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(18, 10, 14), createdAt: safeToday(18, 10, 14), updatedAt: safeToday(18, 10, 14) },
    { transactionCode: `TX-${d0_6}-05`, type: "deposit", amount: 500000, paymentMethod: "cash", serviceOrder: soIds[1], customer: customer._id, customerName: customer.name, staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(18, 10, 14), createdAt: safeToday(18, 10, 14), updatedAt: safeToday(18, 10, 14) },
    { transactionCode: `TX-${d0_6}-06`, type: "service_payment", amount: 30000, paymentMethod: "cash", serviceOrder: soIds[2], customer: customer._id, customerName: "Khách lẻ", staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(9, 30, 30), createdAt: safeToday(9, 30, 30), updatedAt: safeToday(9, 30, 30) },
    { transactionCode: `TX-${d0_6}-07`, type: "deposit_return", amount: 200000, paymentMethod: "cash", serviceOrder: soIds[2], customer: customer._id, customerName: "Khách lẻ", staff: posStaff._id, staffName: "Nhân Viên Quầy", shift: openShiftId, status: "completed", paidAt: safeToday(11, 30, 8), createdAt: safeToday(11, 30, 8), updatedAt: safeToday(11, 30, 8) },
  ]);

  console.log("🎉 Đã nạp FULL DATA DEMO cho ngày", fmtDate(0), "lên MongoDB Atlas thành công!");
  process.exit(0);
}

run().catch((err) => {
  console.error("❌ Lỗi khi seed:", err.message);
  process.exit(1);
});