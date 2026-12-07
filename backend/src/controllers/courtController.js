const Court = require("../models/Court");

const SERVICES_A = [
  "Thảm Taraflex cao cấp thi đấu",
  "Đèn LED 800-1000 Lux chống lóa",
  "Điều hòa / Quạt mát công suất lớn",
  "Nước uống đóng chai miễn phí (2 chai)",
  "Wifi tốc độ cao miễn phí",
  "Dịch vụ lau thảm & Tủ đồ khóa từ",
];

const SERVICES_B = [
  "Thảm cao su tiêu chuẩn BWF",
  "Đèn LED 600 Lux chống lóa",
  "Quạt mát công suất lớn & Ghế chờ",
  "Wifi miễn phí",
  "Nước giải khát bán kèm",
];

const SERVICES_C = [
  "Sàn acrylic / thảm cao su cơ bản",
  "Hệ thống đèn chiếu sáng tiêu chuẩn",
  "Quạt xoay & Ghế ngồi nghỉ",
  "Cây nước uống miễn phí tự phục vụ",
];

// @desc    Lấy tất cả sân
// @route   GET /api/courts
const getCourts = async (req, res) => {
  try {
    const courts = await Court.find().sort({ createdAt: 1 });
    res.json({ success: true, count: courts.length, courts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy chi tiết một sân
// @route   GET /api/courts/:id
const getCourtById = async (req, res) => {
  try {
    const court = await Court.findById(req.params.id);
    if (!court) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy sân" });
    }
    res.json({ success: true, court });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const parseJsonOrArray = (val) => {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((x) => String(x).trim()).filter(Boolean);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((x) => String(x).trim()).filter(Boolean);
        }
      } catch {
        return [];
      }
    }
    return trimmed
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
  }
  return [];
};

// @desc    Thêm sân mới (admin)
// @route   POST /api/courts
const createCourt = async (req, res) => {
  try {
    const {
      name,
      description,
      pricePerHour,
      status,
      imageUrls,
      keepImages,
      type,
      services,
    } = req.body;

    const parsedPrice = Number(pricePerHour);
    if (!name || !String(name).trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Vui lòng nhập tên sân" });
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      return res
        .status(400)
        .json({ success: false, message: "Giá thuê theo giờ không hợp lệ" });
    }

    const servicesArray = parseJsonOrArray(services);

    // Gom ảnh: từ keepImages/imageUrls (URL nhập tay) + từ file upload (multer)
    const images = [
      ...parseJsonOrArray(keepImages),
      ...parseJsonOrArray(imageUrls),
    ];

    if (req.files && req.files.length > 0) {
      req.files.forEach((file) => {
        images.push("/uploads/" + file.filename);
      });
    }

    const court = await Court.create({
      name: String(name).trim(),
      description: description !== undefined ? String(description).trim() : "",
      type: type || "A",
      pricePerHour: parsedPrice,
      status: status || "active",
      services: servicesArray,
      images,
    });

    res
      .status(201)
      .json({ success: true, message: "Thêm sân thành công", court });
  } catch (error) {
    const statusCode = error.name === "ValidationError" ? 400 : 500;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// @desc    Cập nhật sân (admin)
// @route   PUT /api/courts/:id
const updateCourt = async (req, res) => {
  try {
    const {
      name,
      description,
      pricePerHour,
      status,
      imageUrls,
      keepImages,
      type,
      services,
    } = req.body;

    const parsedPrice = Number(pricePerHour);
    if (!name || !String(name).trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Vui lòng nhập tên sân" });
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      return res
        .status(400)
        .json({ success: false, message: "Giá thuê theo giờ không hợp lệ" });
    }

    const servicesArray = parseJsonOrArray(services);

    // Gom ảnh: ảnh giữ lại (local + URL) + ảnh mới từ URL (nếu có) + ảnh mới upload (multer)
    const finalImages = [
      ...parseJsonOrArray(keepImages),
      ...parseJsonOrArray(imageUrls),
    ];

    if (req.files && req.files.length > 0) {
      req.files.forEach((file) => {
        finalImages.push("/uploads/" + file.filename);
      });
    }

    const updateData = {
      name: String(name).trim(),
      description: description !== undefined ? String(description).trim() : "",
      pricePerHour: parsedPrice,
      status: status || "active",
      images: finalImages,
    };
    if (type) updateData.type = type;
    if (services !== undefined) updateData.services = servicesArray;

    const court = await Court.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    });
    if (!court) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy sân" });
    }
    res.json({ success: true, message: "Cập nhật sân thành công", court });
  } catch (error) {
    const statusCode =
      error.name === "ValidationError" || error.name === "CastError" ? 400 : 500;
    res.status(statusCode).json({ success: false, message: error.message });
  }
};

// @desc    Xóa sân (admin)
// @route   DELETE /api/courts/:id
const deleteCourt = async (req, res) => {
  try {
    const court = await Court.findByIdAndDelete(req.params.id);
    if (!court) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy sân" });
    }
    res.json({ success: true, message: "Xóa sân thành công" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  getCourts,
  getCourtById,
  createCourt,
  updateCourt,
  deleteCourt,
};
