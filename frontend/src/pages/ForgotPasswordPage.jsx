import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api from "../services/api";
import toast from "react-hot-toast";
import {
  Mail,
  KeyRound,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  // 1: Nhập email | 2: Nhập OTP 6 số | 3: Đặt mật khẩu mới
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPwd, setShowPwd] = useState({ next: false, confirm: false });
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // Đếm ngược 60 giây trước khi cho gửi lại OTP
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Bước 1: Gửi mã OTP về Gmail
  const handleSendOtp = async (e) => {
    e?.preventDefault();
    const cleanedEmail = email.trim().toLowerCase();
    if (!cleanedEmail) {
      toast.error("Vui lòng nhập email đã đăng ký");
      return;
    }

    setLoading(true);
    try {
      const res = await api.post("/auth/forgot-password", {
        email: cleanedEmail,
      });
      toast.success(res.data.message || "Đã gửi mã OTP 6 số đến email!");
      setEmail(cleanedEmail);
      setStep(2);
      setCooldown(60);
    } catch (err) {
      toast.error(err.response?.data?.message || "Gửi mã OTP thất bại");
    } finally {
      setLoading(false);
    }
  };

  // Bước 2: Kiểm tra mã OTP 6 số
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp)) {
      toast.error("Vui lòng nhập đủ 6 chữ số OTP");
      return;
    }

    setLoading(true);
    try {
      const res = await api.post("/auth/verify-reset-otp", { email, otp });
      toast.success(res.data.message || "Xác thực OTP thành công!");
      setStep(3);
    } catch (err) {
      toast.error(err.response?.data?.message || "Mã OTP không đúng");
    } finally {
      setLoading(false);
    }
  };

  // Bước 3: Đặt lại mật khẩu mới
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Mật khẩu mới phải có ít nhất 6 ký tự");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Mật khẩu xác nhận không khớp");
      return;
    }

    setLoading(true);
    try {
      const res = await api.post("/auth/reset-password", {
        email,
        otp,
        newPassword,
      });
      toast.success(res.data.message || "Đặt lại mật khẩu thành công!");
      navigate("/login");
    } catch (err) {
      toast.error(err.response?.data?.message || "Đặt lại mật khẩu thất bại");
    } finally {
      setLoading(false);
    }
  };

  const steps = [
    { num: 1, label: "Email" },
    { num: 2, label: "Mã OTP" },
    { num: 3, label: "Mật khẩu mới" },
  ];

  return (
    <div className="min-h-[80vh] bg-slate-50 flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-lg p-6 sm:p-8">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-50 border border-emerald-200 text-[#0b7f47] flex items-center justify-center mb-3">
            <ShieldCheck size={28} />
          </div>
          <h1 className="text-2xl font-extrabold text-slate-800 m-0">
            Quên mật khẩu
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1.5 mb-0">
            {step === 1 && "Nhập email tài khoản để nhận mã xác thực OTP 6 số"}
            {step === 2 && `Nhập mã 6 số đã được gửi tới ${email}`}
            {step === 3 && "Tạo mật khẩu mới cho tài khoản BadmintonHub"}
          </p>
        </div>

        {/* Thanh tiến độ 3 bước */}
        <div className="flex items-center justify-between mb-6 px-2">
          {steps.map((s, idx) => {
            const done = step > s.num;
            const current = step === s.num;
            return (
              <div key={s.num} className="flex items-center flex-1 last:flex-none">
                <div className="flex flex-col items-center">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold border-2 transition ${
                      done
                        ? "bg-[#0b7f47] border-[#0b7f47] text-white"
                        : current
                          ? "bg-emerald-50 border-[#0b7f47] text-[#0b7f47]"
                          : "bg-slate-50 border-slate-200 text-slate-400"
                    }`}
                  >
                    {done ? <CheckCircle2 size={15} /> : s.num}
                  </div>
                  <span
                    className={`text-[11px] font-bold mt-1 ${
                      current || done ? "text-emerald-700" : "text-slate-400"
                    }`}
                  >
                    {s.label}
                  </span>
                </div>
                {idx < steps.length - 1 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 -mt-4 rounded ${
                      step > s.num ? "bg-[#0b7f47]" : "bg-slate-200"
                    }`}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* ===== BƯỚC 1: NHẬP EMAIL ===== */}
        {step === 1 && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Email đăng ký *
              </label>
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="vd: nguyenthuan@gmail.com"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white text-sm font-extrabold transition cursor-pointer disabled:opacity-60"
            >
              {loading ? "Đang gửi mã OTP..." : "Gửi mã OTP 6 số"}
            </button>
          </form>
        )}

        {/* ===== BƯỚC 2: NHẬP OTP 6 SỐ ===== */}
        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Mã OTP (6 chữ số) *
              </label>
              <div className="relative">
                <KeyRound
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 text-center text-xl font-extrabold tracking-[0.4em] text-emerald-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 mb-0">
                Kiểm tra cả hộp thư đến và mục Thư rác (Spam). Mã có hiệu lực 5
                phút.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="w-full py-3 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white text-sm font-extrabold transition cursor-pointer disabled:opacity-60"
            >
              {loading ? "Đang xác thực..." : "Xác nhận mã OTP"}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setOtp("");
                }}
                className="text-slate-500 hover:text-slate-700 font-semibold cursor-pointer"
              >
                ← Đổi email khác
              </button>

              <button
                type="button"
                disabled={cooldown > 0 || loading}
                onClick={handleSendOtp}
                className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-800 disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw size={12} />
                {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã OTP"}
              </button>
            </div>
          </form>
        )}

        {/* ===== BƯỚC 3: ĐẶT MẬT KHẨU MỚI ===== */}
        {step === 3 && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Mật khẩu mới *
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type={showPwd.next ? "text" : "password"}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPwd((p) => ({ ...p, next: !p.next }))
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd.next ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5">
                Xác nhận mật khẩu mới *
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type={showPwd.confirm ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Nhập lại mật khẩu mới"
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() =>
                    setShowPwd((p) => ({ ...p, confirm: !p.confirm }))
                  }
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPwd.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white text-sm font-extrabold transition cursor-pointer disabled:opacity-60"
            >
              {loading ? "Đang cập nhật..." : "Đặt lại mật khẩu"}
            </button>
          </form>
        )}

        {/* Footer quay về đăng nhập */}
        <div className="mt-6 pt-4 border-t border-slate-100 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-700"
          >
            <ArrowLeft size={14} /> Quay lại trang Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}