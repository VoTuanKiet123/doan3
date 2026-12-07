import { useEffect, useState, useRef, Fragment } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import toast from "react-hot-toast";
import InvoicePrintModal from "../../components/InvoicePrintModal";
import {
  Volleyball,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  CalendarX,
  QrCode,
  Camera,
  Keyboard,
  X,
  UserCheck,
  Printer,
  Search,
  Copy,
  ShoppingCart,
  Wrench,
  Calendar,
  AlertTriangle,
} from "lucide-react";

const ADMIN_ROUTES = {
  bookings: "/admin/bookings",
  pos: "/admin/pos",
  rentals: "/admin/rentals",
};

const STATUS_MAP = {
  pending: { text: "Chờ xác nhận", cls: "badge badge-pending" },
  confirmed: { text: "Đã xác nhận", cls: "badge badge-confirmed" },
  cancelled: { text: "Đã huỷ", cls: "badge badge-cancelled" },
};

const getTodayVN = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

export default function AdminBookings() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [dateFilter, setDateFilter] = useState("");
  const [expandedRows, setExpandedRows] = useState({});
  const [printBooking, setPrintBooking] = useState(null);

  // Modal Quét QR Check-in
  const [showCheckInModal, setShowCheckInModal] = useState(false);
  const [scanMode, setScanMode] = useState("manual"); // 'manual' | 'camera'
  const [manualCode, setManualCode] = useState("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInResult, setCheckInResult] = useState(null); // { ok, message, booking, pendingServiceOrders }
  const scannerRef = useRef(null);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) {
      setSearch(q);
      setFilter("all");
      setDateFilter("");
    }
  }, [searchParams]);

  const toggleRow = (id) => {
    setExpandedRows((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const fetchBookings = () => {
    api
      .get("/bookings")
      .then((res) => {
        setBookings(res.data.bookings || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  // Quản lý Camera QR Scanner
  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      } catch {
        // Bỏ qua lỗi khi camera đã dừng
      }
      scannerRef.current = null;
    }
  };

  useEffect(() => {
    if (!showCheckInModal || scanMode !== "camera") {
      stopCamera();
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const scanner = new Html5Qrcode("admin-qr-reader");
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            await stopCamera();
            setScanMode("manual");
            setManualCode(decodedText);
            submitCheckInCode(decodedText);
          },
          () => {},
        );
      } catch {
        toast.error("Không mở được camera. Hãy nhập mã vé thủ công.");
        setScanMode("manual");
      }
    })();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [showCheckInModal, scanMode]);

  const submitCheckInCode = async (codeValue) => {
    const code = String(codeValue ?? manualCode).trim();
    if (!code) {
      toast.error("Vui lòng nhập mã vé (VD: BHUB-A1B2C3)");
      return;
    }
    setCheckingIn(true);
    setCheckInResult(null);
    try {
      const res = await api.put("/bookings/check-in-code", { code });
      toast.success(res.data.message);
      setCheckInResult({
        ok: true,
        message: res.data.message,
        booking: res.data.booking,
        pendingServiceOrders: res.data.pendingServiceOrders || [],
      });
      setManualCode("");
      fetchBookings();
    } catch (err) {
      const msg = err.response?.data?.message || "Check-in thất bại";
      toast.error(msg);
      setCheckInResult({
        ok: false,
        message: msg,
        booking: err.response?.data?.booking || null,
        pendingServiceOrders: err.response?.data?.pendingServiceOrders || [],
      });
    } finally {
      setCheckingIn(false);
    }
  };

  const handleQuickCheckIn = async (id) => {
    try {
      const res = await api.put(`/bookings/${id}/checkin`);
      toast.success("Check-in thành công!");
      const pendingOrders = res.data?.pendingServiceOrders || [];
      if (pendingOrders.length > 0) {
        const totalDue = pendingOrders.reduce(
          (sum, o) => sum + (o.totalAmount || 0),
          0,
        );
        toast(
          `Lưu ý: Khách còn ${pendingOrders.length} đơn dịch vụ Chờ TT (${totalDue.toLocaleString("vi-VN")}đ). Bấm "Đơn POS" để thu tiền!`,
          { icon: "⚠️", duration: 6000 },
        );
      }
      fetchBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi check-in");
    }
  };

  const handleStatus = async (id, status) => {
    try {
      const res = await api.put(`/bookings/${id}/status`, { status });
      toast.success(res.data?.message || "Cập nhật trạng thái thành công");
      fetchBookings();
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi cập nhật");
    }
  };

  const closeCheckInModal = () => {
    stopCamera();
    setShowCheckInModal(false);
    setCheckInResult(null);
    setManualCode("");
    setScanMode("manual");
  };

  const handleCopyCode = (code) => {
    navigator.clipboard.writeText(code);
    toast.success(`Đã sao chép mã ${code}`);
  };

  const handleClearFilters = () => {
    setSearch("");
    setDateFilter("");
    setFilter("all");
    if (searchParams.get("q")) {
      setSearchParams({});
    }
  };

  const todayStr = getTodayVN();

  // Tầng 1: Lọc theo ngày & từ khóa tìm kiếm (dùng để đếm số trên thanh tab)
  const baseFiltered = bookings.filter((b) => {
    if (dateFilter && b.date !== dateFilter) return false;

    const q = search.trim().toLowerCase();
    if (q) {
      const ticketCode = (
        b.checkInCode || `BHUB-${String(b._id).slice(-6).toUpperCase()}`
      ).toLowerCase();
      const name = (b.user?.name || "").toLowerCase();
      const phone = (b.user?.phone || b.customerPhone || "").toLowerCase();
      const courtName = (b.court?.name || "").toLowerCase();
      return (
        ticketCode.includes(q) ||
        name.includes(q) ||
        phone.includes(q) ||
        courtName.includes(q)
      );
    }
    return true;
  });

  const tabCounts = {
    all: baseFiltered.length,
    pending: baseFiltered.filter((b) => b.status === "pending").length,
    confirmed: baseFiltered.filter((b) => b.status === "confirmed").length,
    cancelled: baseFiltered.filter((b) => b.status === "cancelled").length,
  };

  // Tầng 2: Lọc tiếp theo tab trạng thái đang chọn để hiển thị bảng
  const filtered =
    filter === "all"
      ? baseFiltered
      : baseFiltered.filter((b) => b.status === filter);

  const resultPendingOrders = checkInResult?.pendingServiceOrders || [];
  const resultPendingTotal = resultPendingOrders.reduce(
    (s, o) => s + (o.totalAmount || 0),
    0,
  );
  const resultHasDeposit = resultPendingOrders.some(
    (o) => (o.totalDeposit || 0) > 0,
  );
  const resultTicketCode = checkInResult?.booking
    ? checkInResult.booking.checkInCode ||
      `BHUB-${String(checkInResult.booking._id).slice(-6).toUpperCase()}`
    : "";

  return (
    <div className="admin-page-content">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Quản lý đặt sân</h1>
          <p className="admin-page-subtitle">
            Xem, xác nhận lịch đặt sân và quét mã QR Check-in tại quầy
          </p>
        </div>
        <button
          onClick={() => {
            setCheckInResult(null);
            setShowCheckInModal(true);
          }}
          className="admin-header-btn"
        >
          <QrCode size={16} /> Quét QR Check-in
        </button>
      </div>

      {/* Thanh tìm kiếm & lọc ngày */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-sm">
            <Search
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã BHUB-..., khách, SĐT, sân..."
              className="w-full pl-9 pr-8 py-2 text-xs border border-slate-200 rounded-xl bg-white outline-none focus:border-emerald-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  if (searchParams.get("q")) setSearchParams({});
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5">
            <div className="relative">
              <Calendar
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="pl-8 pr-2.5 py-2 text-xs border border-slate-200 rounded-xl bg-white outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setDateFilter(dateFilter === todayStr ? "" : todayStr)
              }
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                dateFilter === todayStr
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              Hôm nay
            </button>
            {(search || dateFilter || filter !== "all") && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
              >
                Xóa lọc
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="admin-filter-tabs">
        {[
          { key: "all", label: "Tất cả" },
          { key: "pending", label: "Chờ xác nhận" },
          { key: "confirmed", label: "Đã xác nhận" },
          { key: "cancelled", label: "Đã huỷ" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`admin-filter-tab ${filter === tab.key ? "admin-filter-tab--active" : ""}`}
          >
            {tab.label}
            <span className="admin-filter-tab-count">
              {tabCounts[tab.key]}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="admin-loading">
          <div className="admin-loading-spinner"></div>
          <span>Đang tải dữ liệu...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="admin-empty">
          <span className="admin-empty-icon">
            <CalendarX size={40} />
          </span>
          <p>Không có booking nào phù hợp</p>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Khách hàng &amp; Mã vé</th>
                <th>Sân</th>
                <th>Ngày</th>
                <th>Giờ</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => {
                const s = STATUS_MAP[b.status];
                const isExpanded = expandedRows[b._id];
                const ticketCode =
                  b.checkInCode ||
                  `BHUB-${String(b._id).slice(-6).toUpperCase()}`;
                return (
                  <Fragment key={b._id}>
                    <tr>
                      <td>
                        <div className="admin-user-cell">
                          <div>
                            <div className="admin-user-name">
                              {b.user?.name || "Khách lẻ"}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                              <button
                                type="button"
                                onClick={() => handleCopyCode(ticketCode)}
                                title="Bấm để sao chép mã vé"
                                className="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 cursor-pointer"
                              >
                                {ticketCode} <Copy size={10} />
                              </button>
                              {b.user?.phone && (
                                <span className="admin-text-muted text-[11px]">
                                  {b.user.phone}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `${ADMIN_ROUTES.pos}?q=${encodeURIComponent(ticketCode)}`,
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                                title="Tra các đơn dịch vụ POS gắn với lịch sân này"
                              >
                                <ShoppingCart size={11} /> Đơn POS
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(
                                    `${ADMIN_ROUTES.rentals}?q=${encodeURIComponent(ticketCode)}`,
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 hover:underline cursor-pointer"
                                title="Tra thiết bị thuê gắn với lịch sân này"
                              >
                                <Wrench size={11} /> Thuê đồ
                              </button>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="admin-text-secondary">
                        <Volleyball size={14} style={{ color: "#0D9D57" }} />{" "}
                        {b.court?.name}
                      </td>
                      <td className="admin-text-secondary">{b.date}</td>
                      <td className="admin-text-secondary">
                        {b.startTime} - {b.endTime}
                      </td>
                      <td>
                        <div
                          className="admin-price-cell"
                          style={{ display: "flex", flexDirection: "column" }}
                        >
                          <span
                            className="admin-text-price"
                            style={{ fontWeight: "bold" }}
                          >
                            {b.totalPrice?.toLocaleString("vi-VN")}đ
                          </span>
                          {b.paymentStatus === "paid" && (
                            <span className="text-[11px] font-semibold text-emerald-700">
                              ✓ Đã thanh toán
                            </span>
                          )}
                          {b.priceBreakdown && b.priceBreakdown.length > 0 && (
                            <button
                              onClick={() => toggleRow(b._id)}
                              className="admin-detail-toggle-btn"
                              style={{
                                border: "none",
                                background: "none",
                                color: "#10b981",
                                fontSize: "11px",
                                fontWeight: "bold",
                                cursor: "pointer",
                                padding: "2px 0",
                                textDecoration: "underline",
                                textAlign: "left",
                                marginTop: "2px",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 3,
                              }}
                            >
                              {isExpanded ? (
                                <>
                                  <ChevronUp size={12} /> Ẩn chi tiết
                                </>
                              ) : (
                                <>
                                  <ChevronDown size={12} /> Chi tiết giá
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="flex flex-col items-start gap-1">
                          <span className={s?.cls}>{s?.text}</span>
                          {b.checkedIn && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                              ✓ Đã Check-in
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="admin-action-group">
                          {b.status === "pending" && (
                            <button
                              onClick={() => handleStatus(b._id, "confirmed")}
                              className="admin-action-btn admin-action-btn--confirm"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <CheckCircle size={13} /> Xác nhận
                            </button>
                          )}
                          {b.status === "confirmed" && !b.checkedIn && (
                            <button
                              onClick={() => handleQuickCheckIn(b._id)}
                              className="admin-action-btn admin-action-btn--edit"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <UserCheck size={13} /> Check-in
                            </button>
                          )}
                          {b.status !== "cancelled" && (
                            <button
                              onClick={() => setPrintBooking(b)}
                              className="admin-action-btn"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                background: "#f1f5f9",
                                color: "#334155",
                                border: "1px solid #cbd5e1",
                              }}
                              title="In hóa đơn gộp (Tiền sân + Dịch vụ POS + Tiền cọc)"
                            >
                              <Printer size={13} /> In bill
                            </button>
                          )}
                          {b.status !== "cancelled" && !b.checkedIn && (
                            <button
                              onClick={() => handleStatus(b._id, "cancelled")}
                              className="admin-action-btn admin-action-btn--danger"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                              }}
                            >
                              <XCircle size={13} /> Huỷ
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExpanded &&
                      b.priceBreakdown &&
                      b.priceBreakdown.length > 0 && (
                        <tr
                          className="admin-expanded-row"
                          style={{ backgroundColor: "#f8fafc" }}
                        >
                          <td
                            colSpan="7"
                            style={{
                              padding: "16px 24px",
                              borderBottom: "1px solid #e2e8f0",
                            }}
                          >
                            <div className="admin-breakdown-container">
                              <h4
                                style={{
                                  margin: "0 0 10px 0",
                                  fontSize: "11px",
                                  fontWeight: "800",
                                  color: "#64748b",
                                  textTransform: "uppercase",
                                  letterSpacing: "0.5px",
                                }}
                              >
                                Chi tiết phân bổ giá động từng khung giờ (30 phút)
                              </h4>
                              <div
                                style={{
                                  display: "grid",
                                  gridTemplateColumns:
                                    "repeat(auto-fill, minmax(220px, 1fr))",
                                  gap: "8px",
                                }}
                              >
                                {b.priceBreakdown.map((seg, idx) => {
                                  const isNormal = seg.ruleType === "normal";
                                  const isPeak = seg.ruleType === "peak";
                                  const isWeekend = seg.ruleType === "weekend";
                                  const dotColor = isNormal
                                    ? "#10b981"
                                    : isPeak
                                      ? "#f59e0b"
                                      : isWeekend
                                        ? "#ef4444"
                                        : "#8b5cf6";
                                  const tagBg = isNormal
                                    ? "#ecfdf5"
                                    : isPeak
                                      ? "#fffbeb"
                                      : isWeekend
                                        ? "#fef2f2"
                                        : "#f5f3ff";
                                  const borderColor = isNormal
                                    ? "#a7f3d0"
                                    : isPeak
                                      ? "#fde68a"
                                      : isWeekend
                                        ? "#fca5a5"
                                        : "#ddd6fe";
                                  return (
                                    <div
                                      key={idx}
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "8px 12px",
                                        borderRadius: "10px",
                                        backgroundColor: tagBg,
                                        border: `1px solid ${borderColor}`,
                                        fontSize: "11px",
                                      }}
                                    >
                                      <div
                                        style={{
                                          display: "flex",
                                          alignItems: "center",
                                          gap: "6px",
                                        }}
                                      >
                                        <span
                                          style={{
                                            width: "6px",
                                            height: "6px",
                                            borderRadius: "50%",
                                            backgroundColor: dotColor,
                                          }}
                                        />
                                        <span
                                          style={{
                                            fontWeight: "bold",
                                            color: "#1e293b",
                                          }}
                                        >
                                          {seg.timeSlot}
                                        </span>
                                        {seg.ruleName && (
                                          <span
                                            style={{
                                              color: "#64748b",
                                              fontSize: "10px",
                                              marginLeft: "4px",
                                            }}
                                          >
                                            ({seg.ruleName})
                                          </span>
                                        )}
                                      </div>
                                      <span
                                        style={{
                                          fontWeight: "bold",
                                          color: "#0f172a",
                                        }}
                                      >
                                        {seg.price?.toLocaleString("vi-VN")}đ
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── MODAL QUÉT QR / NHẬP MÃ VÉ CHECK-IN ── */}
      {showCheckInModal && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={closeCheckInModal}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h2 className="font-extrabold text-lg text-slate-900">
                Check-in vé QR tại quầy
              </h2>
              <button
                onClick={closeCheckInModal}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500"
              >
                <X size={18} />
              </button>
            </div>

            {/* Chọn chế độ Nhập mã / Camera */}
            <div className="grid grid-cols-2 gap-2 mt-4 bg-gray-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setScanMode("manual")}
                className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  scanMode === "manual"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-gray-600"
                }`}
              >
                <Keyboard size={14} /> Nhập / Dán mã vé
              </button>
              <button
                type="button"
                onClick={() => setScanMode("camera")}
                className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  scanMode === "camera"
                    ? "bg-white text-emerald-700 shadow-sm"
                    : "text-gray-600"
                }`}
              >
                <Camera size={14} /> Quét bằng Camera
              </button>
            </div>

            {scanMode === "camera" ? (
              <div className="mt-4">
                <div
                  id="admin-qr-reader"
                  className="w-full rounded-xl overflow-hidden border border-gray-200 bg-black/5 min-h-[240px]"
                />
                <p className="text-xs text-gray-500 text-center mt-2">
                  Đưa mã QR trên điện thoại khách vào khung hình
                </p>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitCheckInCode();
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1">
                    Mã vé Check-in
                  </label>
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    placeholder="VD: BHUB-A1B2C3"
                    autoFocus
                    className="w-full border border-gray-300 rounded-xl px-3.5 py-2.5 text-sm font-bold tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={checkingIn}
                  className="w-full py-2.5 rounded-xl bg-[#0b7f47] hover:bg-[#08653a] text-white font-bold text-sm transition disabled:opacity-60"
                >
                  {checkingIn ? "Đang kiểm tra..." : "Xác nhận Check-in"}
                </button>
              </form>
            )}

            {/* Kết quả Check-in */}
            {checkInResult && (
              <div
                className={`mt-4 p-3.5 rounded-xl border text-xs space-y-1.5 ${
                  checkInResult.ok
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-red-50 border-red-200 text-red-800"
                }`}
              >
                <p className="font-bold text-sm">{checkInResult.message}</p>
                {checkInResult.booking && (
                  <div className="pt-1 border-t border-black/10 space-y-1">
                    <p>
                      Khách:{" "}
                      <strong>{checkInResult.booking.user?.name || "—"}</strong>
                    </p>
                    <p>
                      Sân:{" "}
                      <strong>
                        {checkInResult.booking.court?.name || "—"}
                      </strong>
                    </p>
                    <p>
                      Khung giờ:{" "}
                      <strong>
                        {checkInResult.booking.date} ·{" "}
                        {checkInResult.booking.startTime}–
                        {checkInResult.booking.endTime}
                      </strong>
                    </p>
                  </div>
                )}

                {/* Nhắc đơn dịch vụ Chờ TT gắn với lịch sân */}
                {resultPendingOrders.length > 0 && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
                    <div className="flex items-start gap-1.5 font-bold text-xs">
                      <AlertTriangle
                        size={15}
                        className="text-amber-600 shrink-0 mt-0.5"
                      />
                      <span>
                        Khách còn {resultPendingOrders.length} đơn dịch vụ Chờ
                        TT ({resultPendingTotal.toLocaleString("vi-VN")}đ)
                      </span>
                    </div>
                    <div className="space-y-0.5 pl-5 text-[11px]">
                      {resultPendingOrders.map((o) => (
                        <div key={o._id} className="flex justify-between">
                          <span className="font-mono font-semibold">
                            {o.orderNumber} ({o.itemCount} món)
                          </span>
                          <span className="font-bold">
                            {o.totalAmount.toLocaleString("vi-VN")}đ
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          closeCheckInModal();
                          navigate(
                            `${ADMIN_ROUTES.pos}?q=${encodeURIComponent(resultTicketCode)}`,
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <ShoppingCart size={12} /> Thu tiền tại POS
                      </button>
                      {resultHasDeposit && (
                        <button
                          type="button"
                          onClick={() => {
                            closeCheckInModal();
                            navigate(
                              `${ADMIN_ROUTES.rentals}?q=${encodeURIComponent(resultTicketCode)}`,
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-800 text-[11px] font-bold cursor-pointer"
                        >
                          <Wrench size={12} /> Thu cọc &amp; Giao đồ
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL XEM TRƯỚC & IN HÓA ĐƠN GỘP ── */}
      {printBooking && (
        <InvoicePrintModal
          booking={printBooking}
          onClose={() => setPrintBooking(null)}
        />
      )}
    </div>
  );
}