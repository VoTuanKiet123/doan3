const User = require("../models/User");
const Booking = require("../models/Booking");
const bcrypt = require("bcryptjs");

// @desc    Lấy tất cả users kèm tổng chi tiêu & hạng thành viên (admin)
// @route   GET /api/users
const getUsers = async (req, res) => {
  try {
    const filter = {};
    if (req.query.role) {
      filter.role = req.query.role;
    }
    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search, "i");
      filter.$or = [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ];
    }

    const users = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 })
      .lean();

    const stats = await Booking.aggregate([
      { $match: { status: "confirmed" } },
      {
        $group: {
          _id: "$user",
          totalSpent: { $sum: "$totalPrice" },
          bookingCount: { $sum: 1 },
        },
      },
    ]);

    const statsMap = new Map(stats.map((s) => [String(s._id), s]));

    const enrichedUsers = users.map((u) => {
      const st = statsMap.get(String(u._id)) || {
        totalSpent: 0,
        bookingCount: 0,
      };
      const loyaltyTier =
        st.totalSpent >= 2000000
          ? "Vàng"
          : st.totalSpent >= 500000
            ? "Bạc"
            : "Đồng";
      return {
        ...u,
        totalSpent: st.totalSpent,
        bookingCount: st.bookingCount,
        loyaltyTier,
      };
    });

    res.json({
      success: true,
      count: enrichedUsers.length,
      users: enrichedUsers,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Lấy chi tiết user (admin)
// @route   GET /api/users/:id
const getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy người dùng" });
    }
    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Tạo user mới (admin tạo pos_staff)
// @route   POST /api/users
const createUser = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập tên, email và mật khẩu",
      });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ success: false, message: "Email đã được sử dụng" });
    }

    const user = await User.create({
      name,
      email,
      password,
      phone: phone || "",
      role: role || "user",
    });

    res.status(201).json({
      success: true,
      message: "Tạo người dùng thành công",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Cập nhật user (admin)
// @route   PUT /api/users/:id
const updateUser = async (req, res) => {
  try {
    const updates = {};
    if (req.body.name) updates.name = req.body.name;
    if (req.body.phone !== undefined) updates.phone = req.body.phone;
    if (req.body.role) updates.role = req.body.role;
    if (req.body.password) {
      updates.password = await bcrypt.hash(req.body.password, 10);
    }

    const user = await User.findByIdAndUpdate(req.params.id, updates, {
      new: true,
    });
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy người dùng" });
    }
    res.json({ success: true, message: "Cập nhật thành công", user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Xóa user (admin)
// @route   DELETE /api/users/:id
const deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "Không tìm thấy người dùng" });
    }
    res.json({ success: true, message: "Xóa người dùng thành công" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = { getUsers, getUserById, createUser, updateUser, deleteUser };