import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import toast from "react-hot-toast";
import {
  User,
  Wallet,
  Award,
  Lock,
  Phone,
  Mail,
  Calendar,
  Save,
  Eye,
  EyeOff,
  ArrowUpRight,
  ArrowDownLeft,
  Wrench,
  Star,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  Camera,
  Trash2,
} from "lucide-react";

const TIER_STYLES = {
  Đồng: {
    gradient: "from-amber-700 via-orange-700 to-amber-800",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    desc: "Hạng mặc định khi đăng ký tài khoản",
  },
  Bạc: {
    gradient: "from-slate-500 via-slate-600 to-slate-700",
    badge: "bg-slate-100 text-slate-800 border-slate-300",
    desc: "Tự động giảm 5% cho mọi lượt đặt sân",
  },
  Vàng: {
    gradient: "from-amber-400 via-yellow-500 to-amber-600",
    badge: "bg-yellow-100 text-yellow-800 border-yellow-300",
    desc: "Hạng cao nhất — tự động giảm 10% mọi lượt đặt sân",
  },
};

const TIER_TABLE = [
  {
    name: "Đồng",
    minSpent: "0đ",
    discount: "0%",
    perk: "Tích lũy chi tiêu tự động theo các lịch đã xác nhận",
  },
  {
    name: "Bạc",
    minSpent: "Từ 500.000đ",
    discount: "Giảm 5%",
    perk: "Tự động trừ 5% tiền sân (làm tròn xuống 1.000đ) khi đặt sân",
  },
  {
    name: "Vàng",
    minSpent: "Từ 2.000.000đ",
    discount: "Giảm 10%",
    perk: "Tự động trừ 10% tiền sân cho cả đặt lẻ và lịch cố định tháng",
  },
];

// Cắt vuông giữa ảnh & nén nhẹ 256x256px trước khi lưu Base64
const resizeAvatarToBase64 = (file, size = 256) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh"));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error("File không phải ảnh hợp lệ"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });

export default function ProfilePage() {
  const navigate = useNavigate();
  const { updateUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "info";

  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);

  // Dữ liệu hồ sơ, ví, hạng thành viên & nhắc nhở
  const [user, setUser] = useState(null);
  const [loyalty, setLoyalty] = useState(null);
  const [wallet, setWallet] = useState({
    balance: 0,
    monthlyRefundUsed: 0,
    monthlyRefundLimit: 3,
    monthlyRefundRemaining: 3,
    transactions: [],
  });
  const [activeRentals, setActiveRentals] = useState([]);
  const [reviewableCount, setReviewableCount] = useState(0);

  // Form thông tin cá nhân & ảnh đại diện
  const [profileForm, setProfileForm] = useState({ name: "", phone: "" });
  const [savingProfile, setSavingProfile] = useState(false);
  const fileInputRef = useRef(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Form đổi mật khẩu
  const [pwdForm, setPwdForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showPwd, setShowPwd] = useState({
    current: false,
    next: false,
    confirm: false,
  });
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t && ["info", "wallet", "loyalty", "password"].includes(t)) {
      setActiveTab(t);
    }
  }, [searchParams]);

  const handleSwitchTab = (tabKey) => {
    setActiveTab(tabKey);
    setSearchParams({ tab: tabKey });
  };

  useEffect(() => {
    let mounted = true;
    const loadAll = async () => {
      setLoading(true);
      try {
        const [profileRes, bookingRes, walletRes, ordersRes, reviewRes] =
          await Promise.allSettled([
            api.get("/auth/profile"),
            api.get("/bookings"),
            api.get("/bookings/my-wallet"),
            api.get("/service-orders"),
            api.get("/bookings/reviewable"),
          ]);

        if (!mounted) return;

        if (profileRes.status === "fulfilled" && profileRes.value.data?.user) {
          const u = profileRes.value.data.user;
          setUser(u);
          setProfileForm({ name: u.name || "", phone: u.phone || "" });
          updateUser({
            name: u.name,
            phone: u.phone,
            avatar: u.avatar || "",
          });
        }

        if (bookingRes.status === "fulfilled") {
          setLoyalty(bookingRes.value.data?.loyalty || null);
        }

        if (walletRes.status === "fulfilled" && walletRes.value.data?.wallet) {
          setWallet(walletRes.value.data.wallet);
        }

        if (ordersRes.status === "fulfilled") {
          const list = ordersRes.value.data?.data || [];
          const inUse = [];
          list.forEach((o) => {
            if (o.status !== "paid") return;
            (o.items || []).forEach((it) => {
              if (it.rentalStatus === "in_use") {
                inUse.push({
                  orderNumber: o.orderNumber,
                  productName: it.productName,
                  quantity: it.quantity,
                  deposit: (it.depositPerItem || 0) * (it.quantity || 1),
                });
              }
            });
          });
          setActiveRentals(inUse);
        }

        if (reviewRes.status === "fulfilled") {
          setReviewableCount(reviewRes.value.data?.count || 0);
        }
      } catch {
        toast.error("Không tải được thông tin tài khoản");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadAll();
    return () => {
      mounted = false;
    };
  }, []);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Vui lòng chọn file ảnh (JPG, PNG, WEBP)");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Ảnh gốc không được vượt quá 5MB");
      return;
    }

    setUploadingAvatar(true);
    try {
      const base64 = await resizeAvatarToBase64(file, 256);
      const res = await api.put("/auth/avatar", { avatar: base64 });
      const updated = res.data.user;
      setUser(updated);
      updateUser({ avatar: updated.avatar || "" });
      toast.success(res.data.message || "Đổi ảnh đại diện thành công!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Đổi ảnh thất bại");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!user?.avatar) return;
    setUploadingAvatar(true);
    try {
      const res = await api.put("/auth/avatar", { avatar: "" });
      const updated = res.data.user;
      setUser(updated);
      updateUser({ avatar: "" });
      toast.success("Đã xóa ảnh đại diện");
    } catch (err) {
      toast.error(err.response?.data?.message || "Xóa ảnh thất bại");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await api.put("/auth/profile", profileForm);
      const updated = res.data.user;
      setUser(updated);
      updateUser({ name: updated.name, phone: updated.phone });
      toast.success(res.data.message || "Đã cập nhật thông tin!");
    } catch (err) {
      toast.error(err.response?.data?.message || "Cập nhật thất bại");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwdForm.newPassword.length < 6) {
      toast.error("Mật khẩu mới phải có ít nhất 6 ký tự");
      return;
    }
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      toast.error("Mật khẩu nhập lại không khớp");
      return;
    }

    setSavingPwd(true);
    try {
      const res = await api.put("/auth/change-password", {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      });
      toast.success(res.data.message || "Đổi mật khẩu thành công!");
      setPwdForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
    } catch (err) {
      toast.error(err.response?.data?.message || "Đổi mật khẩu thất bại");
    } finally {
      setSavingPwd(false);
    }
  };

  const tierName = loyalty?.tier || "Đồng";
  const tierStyle = TIER_STYLES[tierName] || TIER_STYLES["Đồng"];
  const progressPercent = loyalty?.nextTier
    ? Math.min(
        100,
        Math.round(((loyalty.totalSpent || 0) / loyalty.nextTierTarget) * 100),
      )
    : 100;

  const initials = (user?.name || "U")
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-slate-500 text-sm">
        Đang tải thông tin tài khoản...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* ===== BANNER ĐẦU TRANG ===== */}
      <div className="bg-gradient-to-r from-[#0b7f47] to-emerald-600 text-white">
        <div className="max-w-5xl mx-auto px-4 py-7 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {/* Avatar có nút đổi & xóa ảnh */}
            <div className="relative shrink-0">
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                title="Bấm để đổi ảnh đại diện"
                className="group relative w-16 h-16 rounded-2xl bg-white/20 backdrop-blur border border-white/30 flex items-center justify-center text-2xl font-black tracking-wide overflow-hidden cursor-pointer disabled:opacity-60"
              >
                {user?.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user?.name || "Avatar"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
                <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                  <Camera size={20} className="text-white" />
                </span>
              </button>

              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => fileInputRef.current?.click()}
                title="Đổi ảnh đại diện"
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-full bg-white text-emerald-700 shadow-md border border-emerald-100 flex items-center justify-center hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
              >
                <Camera size={13} />
              </button>

              {user?.avatar && (
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={handleRemoveAvatar}
                  title="Xóa ảnh đại diện"
                  className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-red-500 text-white shadow flex items-center justify-center hover:bg-red-600 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 size={11} />
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold m-0">
                  {user?.name || "Thành viên BadmintonHub"}
                </h1>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-white/20 border border-white/30">
                  Hạng {tierName}
                  {loyalty?.discountPercent > 0
                    ? ` (-${loyalty.discountPercent}%)`
                    : ""}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-emerald-100 mt-1 mb-0">
                {user?.email}
                {user?.phone ? ` · ${user.phone}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSwitchTab("wallet")}
              className="bg-white/15 hover:bg-white/25 border border-white/25 rounded-xl px-4 py-2.5 text-left transition cursor-pointer"
            >
              <div className="text-[11px] text-emerald-100 font-medium">
                Số dư Ví BadmintonHub
              </div>
              <div className="text-lg font-black">
                {(wallet.balance || 0).toLocaleString("vi-VN")}đ
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 -mt-4">
        {/* ===== THANH NHẮC NHỞ THÔNG MINH (THUÊ VỢT / CHỜ ĐÁNH GIÁ) ===== */}
        {(activeRentals.length > 0 || reviewableCount > 0) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
            {activeRentals.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                    <Wrench size={18} />
                  </div>
                  <div className="text-xs">
                    <div className="font-extrabold text-amber-900">
                      Đang thuê {activeRentals.length} thiết bị chưa trả
                    </div>
                    <div className="text-amber-800 mt-0.5">
                      {activeRentals
                        .map((r) => `${r.productName} x${r.quantity}`)
                        .join(", ")}{" "}
                      · Tổng cọc:{" "}
                      <strong>
                        {activeRentals
                          .reduce((s, r) => s + r.deposit, 0)
                          .toLocaleString("vi-VN")}
                        đ
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {reviewableCount > 0 && (
              <button
                type="button"
                onClick={() => navigate("/my-bookings")}
                className="bg-white border border-emerald-200 hover:border-emerald-400 rounded-2xl p-3.5 flex items-center justify-between gap-3 shadow-sm text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 shrink-0">
                    <Star size={18} />
                  </div>
                  <div className="text-xs">
                    <div className="font-extrabold text-slate-800">
                      Bạn có {reviewableCount} buổi chơi chờ đánh giá
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      Chia sẻ trải nghiệm sân để giúp cộng đồng chọn sân tốt hơn
                    </div>
                  </div>
                </div>
                <ChevronRight size={16} className="text-emerald-600 shrink-0" />
              </button>
            )}
          </div>
        )}

        {/* ===== BỐ CỤC 2 CỘT: SIDEBAR TAB + NỘI DUNG ===== */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 mt-5">
          {/* Cột trái: Menu Tab */}
          <div className="md:col-span-4 lg:col-span-3 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-2 shadow-sm space-y-1">
              {[
                { key: "info", label: "Thông tin cá nhân", icon: User },
                { key: "wallet", label: "Ví BadmintonHub", icon: Wallet },
                { key: "loyalty", label: "Hạng thành viên", icon: Award },
                { key: "password", label: "Đổi mật khẩu", icon: Lock },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => handleSwitchTab(tab.key)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                      active
                        ? "bg-emerald-50 text-emerald-700"
                        : "text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon size={17} /> {tab.label}
                    </span>
                    {tab.key === "wallet" && wallet.balance > 0 && (
                      <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        {(wallet.balance / 1000).toLocaleString("vi-VN")}k
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Lối tắt nhanh */}
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm space-y-2 text-xs">
              <div className="font-bold text-slate-400 uppercase tracking-wider text-[11px]">
                Lối tắt nhanh
              </div>
              <button
                type="button"
                onClick={() => navigate("/my-bookings")}
                className="w-full flex items-center justify-between py-1.5 text-slate-700 hover:text-emerald-700 font-semibold cursor-pointer"
              >
                <span>Lịch đặt sân của tôi</span>
                <ChevronRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => navigate("/courts")}
                className="w-full flex items-center justify-between py-1.5 text-slate-700 hover:text-emerald-700 font-semibold cursor-pointer"
              >
                <span>Đặt sân mới</span>
                <ChevronRight size={14} />
              </button>
            </div>
          </div>

          {/* Cột phải: Nội dung từng Tab */}
          <div className="md:col-span-8 lg:col-span-9">
            {/* ===== TAB 1: THÔNG TIN CÁ NHÂN ===== */}
            {activeTab === "info" && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <h2 className="text-lg font-extrabold text-slate-800 m-0">
                  Thông tin cá nhân
                </h2>
                <p className="text-xs text-slate-500 mt-1 mb-5">
                  Cập nhật họ tên, số điện thoại và ảnh đại diện để quầy dễ liên
                  hệ khi bạn đặt sân hoặc thuê thiết bị.
                </p>

                <form onSubmit={handleSaveProfile} className="space-y-4 max-w-lg">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                      Họ và tên *
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        required
                        value={profileForm.name}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            name: e.target.value,
                          })
                        }
                        placeholder="Nhập họ và tên"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                      Số điện thoại
                    </label>
                    <div className="relative">
                      <Phone
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="tel"
                        value={profileForm.phone}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            phone: e.target.value,
                          })
                        }
                        placeholder="VD: 0912345678"
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                      Email đăng nhập (không thể thay đổi)
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="email"
                        value={user?.email || ""}
                        disabled
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-sm cursor-not-allowed"
                      />
                    </div>
                  </div>

                  {user?.createdAt && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 pt-1">
                      <Calendar size={14} />
                      <span>
                        Thành viên từ ngày{" "}
                        <strong>
                          {new Date(user.createdAt).toLocaleDateString("vi-VN")}
                        </strong>
                      </span>
                    </div>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
                    >
                      <Save size={16} />
                      {savingProfile ? "Đang lưu..." : "Lưu thay đổi"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* ===== TAB 2: VÍ BADMINTONHUB ===== */}
            {activeTab === "wallet" && (
              <div className="space-y-4">
                <div className="bg-gradient-to-br from-[#0b7f47] to-emerald-700 rounded-2xl p-6 text-white shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">
                        Số dư khả dụng
                      </div>
                      <div className="text-3xl sm:text-4xl font-black mt-1">
                        {(wallet.balance || 0).toLocaleString("vi-VN")}đ
                      </div>
                      <p className="text-xs text-emerald-100 mt-2 mb-0 max-w-md">
                        Dùng để trừ trực tiếp khi đặt sân. Tiền hoàn khi hủy
                        lịch đúng quy định sẽ tự động cộng ngay vào ví này.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate("/courts")}
                      className="px-4 py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-extrabold cursor-pointer transition"
                    >
                      Đặt sân dùng ví →
                    </button>
                  </div>

                  {/* Hạn mức hoàn tiền tháng */}
                  <div className="mt-5 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      Lượt hủy có hoàn tiền trong tháng:{" "}
                      <strong>
                        {wallet.monthlyRefundUsed}/{wallet.monthlyRefundLimit}{" "}
                        lượt
                      </strong>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 font-bold">
                      Còn lại {wallet.monthlyRefundRemaining} lượt
                    </span>
                  </div>
                </div>

                {/* Tóm tắt chính sách hoàn tiền */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm text-xs text-slate-600 space-y-1.5">
                  <div className="font-extrabold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck size={15} className="text-emerald-600" />
                    Chính sách hoàn tiền vào Ví BadmintonHub
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    <div className="bg-emerald-50 rounded-xl p-2.5 text-emerald-900">
                      <strong>Trước ≥ 24 giờ:</strong> Hoàn 100% vào ví
                    </div>
                    <div className="bg-amber-50 rounded-xl p-2.5 text-amber-900">
                      <strong>Trước 2 – 24 giờ:</strong> Hoàn 50% vào ví
                    </div>
                    <div className="bg-slate-100 rounded-xl p-2.5 text-slate-700">
                      <strong>Dưới 2 giờ / Quá 3 lượt:</strong> Không hoàn tiền
                    </div>
                  </div>
                </div>

                {/* Lịch sử giao dịch ví */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-base font-extrabold text-slate-800 m-0 mb-3">
                    Lịch sử giao dịch ví ({wallet.transactions?.length || 0})
                  </h3>

                  {!wallet.transactions || wallet.transactions.length === 0 ? (
                    <div className="text-center py-8 text-xs text-slate-400">
                      Chưa có giao dịch ví nào.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {wallet.transactions.map((tx, idx) => {
                        const isCredit = Number(tx.amount) > 0;
                        return (
                          <div
                            key={tx._id || idx}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-3">
                              <div
                                className={`p-2 rounded-xl shrink-0 ${
                                  isCredit
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {isCredit ? (
                                  <ArrowDownLeft size={16} />
                                ) : (
                                  <ArrowUpRight size={16} />
                                )}
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-slate-800">
                                  {tx.description ||
                                    (isCredit
                                      ? "Hoàn tiền vào ví"
                                      : "Thanh toán đặt sân")}
                                </div>
                                <div className="text-xs text-slate-400 mt-0.5">
                                  {tx.createdAt
                                    ? new Date(tx.createdAt).toLocaleString(
                                        "vi-VN",
                                      )
                                    : ""}
                                </div>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`text-sm font-extrabold ${
                                  isCredit
                                    ? "text-emerald-700"
                                    : "text-slate-800"
                                }`}
                              >
                                {isCredit ? "+" : ""}
                                {Number(tx.amount || 0).toLocaleString("vi-VN")}
                                đ
                              </div>
                              <div className="text-[11px] text-slate-400">
                                Số dư:{" "}
                                {Number(tx.balanceAfter || 0).toLocaleString(
                                  "vi-VN",
                                )}
                                đ
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ===== TAB 3: HẠNG THÀNH VIÊN ===== */}
            {activeTab === "loyalty" && (
              <div className="space-y-4">
                <div
                  className={`bg-gradient-to-br ${tierStyle.gradient} rounded-2xl p-6 text-white shadow-md`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-white/20 px-2.5 py-0.5 rounded-full">
                        <Sparkles size={13} /> Thẻ thành viên BadmintonHub
                      </div>
                      <h2 className="text-2xl sm:text-3xl font-black mt-2 mb-1">
                        Hạng {tierName}
                      </h2>
                      <p className="text-xs text-white/90 m-0">
                        {tierStyle.desc}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-white/80">Ưu đãi hiện tại</div>
                      <div className="text-3xl font-black">
                        -{loyalty?.discountPercent || 0}%
                      </div>
                    </div>
                  </div>

                  {/* Thanh tiến độ lên hạng */}
                  <div className="mt-5 pt-4 border-t border-white/20">
                    <div className="flex justify-between text-xs mb-1.5">
                      <span>
                        Tổng chi tiêu đã xác nhận:{" "}
                        <strong>
                          {(loyalty?.totalSpent || 0).toLocaleString("vi-VN")}đ
                        </strong>{" "}
                        ({loyalty?.bookingCount || 0} buổi)
                      </span>
                      <span>
                        {loyalty?.nextTier
                          ? `Mốc ${loyalty.nextTier}: ${loyalty.nextTierTarget.toLocaleString("vi-VN")}đ`
                          : "Đã đạt hạng cao nhất"}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-black/20 overflow-hidden">
                      <div
                        className="h-full bg-white rounded-full transition-all"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    {loyalty?.nextTier && (
                      <div className="text-xs text-white/90 mt-1.5">
                        Còn thiếu{" "}
                        <strong>
                          {(loyalty.remainingToNext || 0).toLocaleString(
                            "vi-VN",
                          )}
                          đ
                        </strong>{" "}
                        để lên hạng <strong>{loyalty.nextTier}</strong>.
                      </div>
                    )}
                  </div>
                </div>

                {/* Bảng quyền lợi 3 hạng */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                  <h3 className="text-base font-extrabold text-slate-800 m-0 mb-3">
                    Bảng quyền lợi các hạng thành viên
                  </h3>
                  <div className="space-y-2.5">
                    {TIER_TABLE.map((row) => {
                      const isCurrent = row.name === tierName;
                      return (
                        <div
                          key={row.name}
                          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                            isCurrent
                              ? "border-emerald-400 bg-emerald-50/60"
                              : "border-slate-200 bg-white"
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-extrabold text-sm text-slate-800">
                                Hạng {row.name}
                              </span>
                              <span className="text-xs font-semibold text-slate-500">
                                ({row.minSpent})
                              </span>
                              {isCurrent && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                  <CheckCircle2 size={11} /> Hạng hiện tại
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-1 mb-0">
                              {row.perk}
                            </p>
                          </div>
                          <span className="text-sm font-black text-emerald-700">
                            {row.discount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ===== TAB 4: ĐỔI MẬT KHẨU ===== */}
            {activeTab === "password" && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                <h2 className="text-lg font-extrabold text-slate-800 m-0">
                  Đổi mật khẩu
                </h2>
                <p className="text-xs text-slate-500 mt-1 mb-5">
                  Đặt mật khẩu mạnh tối thiểu 6 ký tự để bảo vệ tài khoản và số
                  dư ví của bạn.
                </p>

                <form
                  onSubmit={handleChangePassword}
                  className="space-y-4 max-w-lg"
                >
                  {[
                    {
                      field: "currentPassword",
                      toggleKey: "current",
                      label: "Mật khẩu hiện tại *",
                      placeholder: "Nhập mật khẩu hiện tại",
                    },
                    {
                      field: "newPassword",
                      toggleKey: "next",
                      label: "Mật khẩu mới *",
                      placeholder: "Tối thiểu 6 ký tự",
                    },
                    {
                      field: "confirmPassword",
                      toggleKey: "confirm",
                      label: "Xác nhận mật khẩu mới *",
                      placeholder: "Nhập lại mật khẩu mới",
                    },
                  ].map((item) => (
                    <div key={item.field}>
                      <label className="block text-xs font-bold text-slate-600 mb-1.5">
                        {item.label}
                      </label>
                      <div className="relative">
                        <Lock
                          size={16}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type={showPwd[item.toggleKey] ? "text" : "password"}
                          required
                          value={pwdForm[item.field]}
                          onChange={(e) =>
                            setPwdForm({
                              ...pwdForm,
                              [item.field]: e.target.value,
                            })
                          }
                          placeholder={item.placeholder}
                          className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setShowPwd((prev) => ({
                              ...prev,
                              [item.toggleKey]: !prev[item.toggleKey],
                            }))
                          }
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showPwd[item.toggleKey] ? (
                            <EyeOff size={16} />
                          ) : (
                            <Eye size={16} />
                          )}
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={savingPwd}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white text-sm font-bold transition cursor-pointer disabled:opacity-60"
                    >
                      <Lock size={16} />
                      {savingPwd ? "Đang cập nhật..." : "Cập nhật mật khẩu"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}