import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import toast from "react-hot-toast";
import {
  Wrench,
  User,
  Clock,
  CheckCircle,
  AlertTriangle,
  Ban,
  DollarSign,
  FileText,
  Search,
  ChevronDown,
  ChevronUp,
  Calendar,
  Store,
  Banknote,
  Printer,
  RefreshCw,
  X,
  ShieldAlert,
  ShoppingCart,
} from "lucide-react";

const ADMIN_ROUTES = {
  bookings: "/admin/bookings",
  pos: "/admin/pos",
  rentals: "/admin/rentals",
};

const RENTAL_STATUS_MAP = {
  in_use: {
    text: "Đang thuê",
    cls: "badge badge-pending",
    icon: <Clock size={12} />,
  },
  returned_good: {
    text: "Đã trả - Tốt",
    cls: "badge badge-confirmed",
    icon: <CheckCircle size={12} />,
  },
  returned_damaged: {
    text: "Đã trả - Hư",
    cls: "badge badge-pending",
    icon: <AlertTriangle size={12} />,
  },
  lost: {
    text: "Mất đồ",
    cls: "badge badge-cancelled",
    icon: <Ban size={12} />,
  },
};

const DAMAGE_FEE_PRESETS = [
  { label: "Trầy nhẹ / quấn cán", fee: 50000 },
  { label: "Đứt lưới", fee: 100000 },
  { label: "Trầy khung nặng", fee: 200000 },
  { label: "Nứt / cong khung", fee: 300000 },
];

const formatVNDate = (date) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return year && month && day ? `${year}-${month}-${day}` : "";
};

const getTodayVN = () => formatVNDate(new Date());

const toVNDateStr = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return formatVNDate(d);
};

const getBookingCode = (booking) => {
  if (!booking) return "";
  if (booking.checkInCode) return booking.checkInCode;
  const id = booking._id || booking;
  return id ? `BHUB-${String(id).slice(-6).toUpperCase()}` : "";
};

const isRentalItem = (item) =>
  Boolean(item.isRentable) ||
  Boolean(item.product?.isRentable) ||
  (item.depositPerItem || 0) > 0 ||
  item.productCategory === "rental" ||
  Boolean(item.rentalStatus);

const isRentalOrder = (order) =>
  (order.totalDeposit || 0) > 0 || (order.items || []).some(isRentalItem);

// Kiểm tra đơn thuê đã quá hạn trả chưa (qua giờ kết thúc sân hoặc quá 24h từ lúc giao)
const isOrderOverdue = (order, rentalItems) => {
  if (order.status !== "paid") return false;
  const hasInUse = rentalItems.some((i) => i.rentalStatus === "in_use");
  if (!hasInUse) return false;

  if (order.booking?.date && order.booking?.endTime) {
    const endIso = `${order.booking.date}T${order.booking.endTime}:00+07:00`;
    const endMs = new Date(endIso).getTime();
    if (!Number.isNaN(endMs) && Date.now() > endMs + 15 * 60 * 1000) {
      return true;
    }
  }

  const refTime = new Date(order.paidAt || order.createdAt).getTime();
  return Date.now() - refTime > 24 * 60 * 60 * 1000;
};

export default function AdminRentals() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState(""); // "" | pending_pay | in_use | returned_good | returned_damaged | lost
  const [expandedOrder, setExpandedOrder] = useState(null);

  // Modal xử lý trả thiết bị
  const [returnModal, setReturnModal] = useState(null); // { order, item }
  const [returnForm, setReturnForm] = useState({
    returnStatus: "returned_good",
    damageFee: "",
    note: "",
  });

  // Modal thu cọc & giao thiết bị cho đơn Chờ TT
  const [payingOrder, setPayingOrder] = useState(null);
  const [payMethod, setPayMethod] = useState("cash");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchOrders(false, dateFilter);
  }, [dateFilter]);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) {
      setSearch(q);
      setStatusFilter("");
      setDateFilter("");
    }
  }, [searchParams]);

  const fetchOrders = async (isRefresh = false, selectedDate = dateFilter) => {
    if (isRefresh) setRefreshing(true);
    try {
      const params = { limit: 200, rentalsOnly: "true" };
      if (selectedDate) params.date = selectedDate;
      const res = await api.get("/service-orders/admin/all", { params });
      setOrders(res.data.data || []);
    } catch {
      toast.error("Không tải được danh sách đơn thuê");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Lọc các đơn có thiết bị cho thuê
  const rentalOrders = orders.filter(isRentalOrder);

  // Tính KPI tổng hợp
  const kpi = rentalOrders.reduce(
    (acc, order) => {
      const items = (order.items || []).filter(isRentalItem);
      if (order.status === "paid") {
        items.forEach((item) => {
          const dep = (item.depositPerItem || 0) * (item.quantity || 1);
          if (item.rentalStatus === "in_use") {
            acc.inUseQty += item.quantity || 1;
            acc.holdingDeposit += dep;
          }
        });
        if (isOrderOverdue(order, items)) acc.overdueCount += 1;
        acc.totalRefund += order.refundAmount || 0;
        acc.totalDamageFee += order.damageFeeTotal || 0;
      }
      return acc;
    },
    {
      inUseQty: 0,
      holdingDeposit: 0,
      overdueCount: 0,
      totalRefund: 0,
      totalDamageFee: 0,
    },
  );

  // Số đếm cho từng chip lọc
  const counts = {
    all: rentalOrders.length,
    pending_pay: rentalOrders.filter((o) => o.status === "pending").length,
    in_use: rentalOrders.filter((o) =>
      o.items.some((i) => isRentalItem(i) && i.rentalStatus === "in_use"),
    ).length,
    returned_good: rentalOrders.filter((o) =>
      o.items.some(
        (i) => isRentalItem(i) && i.rentalStatus === "returned_good",
      ),
    ).length,
    returned_damaged: rentalOrders.filter((o) =>
      o.items.some(
        (i) => isRentalItem(i) && i.rentalStatus === "returned_damaged",
      ),
    ).length,
    lost: rentalOrders.filter((o) =>
      o.items.some((i) => isRentalItem(i) && i.rentalStatus === "lost"),
    ).length,
  };

  const todayStr = getTodayVN();

  const filteredOrders = rentalOrders.filter((order) => {
    if (dateFilter) {
      const createdDate = toVNDateStr(order.createdAt);
      const bookingDate = order.booking?.date || "";
      if (createdDate !== dateFilter && bookingDate !== dateFilter) return false;
    }

    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (order.orderNumber || "").toLowerCase().includes(q) ||
      (order.createdBy?.name || order.createdByName || "")
        .toLowerCase()
        .includes(q) ||
      (order.booking?.court?.name || "").toLowerCase().includes(q) ||
      getBookingCode(order.booking).toLowerCase().includes(q) ||
      (order.items || []).some((i) =>
        (i.productName || "").toLowerCase().includes(q),
      );

    if (!matchSearch) return false;
    if (!statusFilter) return true;
    if (statusFilter === "pending_pay") return order.status === "pending";
    return order.items.some(
      (item) => isRentalItem(item) && item.rentalStatus === statusFilter,
    );
  });

  // Tự mở rộng thẻ khi nhảy từ trang khác sang và lọc khớp đúng 1 đơn
  useEffect(() => {
    if (search.trim() && filteredOrders.length === 1) {
      setExpandedOrder(filteredOrders[0]._id);
    }
  }, [search, orders.length]);

  const openReturnModal = (order, item) => {
    setReturnModal({ order, item });
    setReturnForm({
      returnStatus: "returned_good",
      damageFee: "",
      note: "",
    });
  };

  const handleSelectDamagePreset = (preset) => {
    const presetLabels = DAMAGE_FEE_PRESETS.map((p) => p.label);
    const shouldReplaceNote =
      !returnForm.note.trim() || presetLabels.includes(returnForm.note.trim());

    setReturnForm((prev) => ({
      ...prev,
      damageFee: String(preset.fee),
      note: shouldReplaceNote ? preset.label : prev.note,
    }));
  };

  const handleReturnItem = async () => {
    if (!returnModal) return;
    if (returnForm.returnStatus === "returned_damaged") {
      const fee = Number(returnForm.damageFee);
      if (!fee || fee <= 0) {
        toast.error("Vui lòng nhập phí hư hỏng lớn hơn 0đ");
        return;
      }
      if (fee > modalDepositTotal) {
        toast.error(
          `Phí hư hỏng không được vượt quá tiền cọc (${modalDepositTotal.toLocaleString("vi-VN")}đ)`,
        );
        return;
      }
    }
    setSubmitting(true);
    try {
      const res = await api.put(
        `/service-orders/${returnModal.order._id}/return-item/${returnModal.item._id}`,
        {
          returnStatus: returnForm.returnStatus,
          damageFee: Number(returnForm.damageFee) || 0,
          note: returnForm.note,
        },
      );
      toast.success(
        res.data?.message || "Cập nhật trạng thái trả đồ thành công!",
      );
      setReturnModal(null);
      fetchOrders(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi cập nhật");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmPayAndDeliver = async () => {
    if (!payingOrder) return;
    setSubmitting(true);
    try {
      await api.put(`/service-orders/${payingOrder._id}/pay`, {
        paymentMethod: payMethod,
      });
      toast.success(
        `Đã thu tiền cọc & giao thiết bị cho đơn ${payingOrder.orderNumber}!`,
      );
      setPayingOrder(null);
      fetchOrders(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Thanh toán thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPendingOrder = async (order) => {
    if (
      !window.confirm(
        `Hủy đơn ${order.orderNumber}?\nSố lượng thiết bị/sản phẩm sẽ được hoàn lại vào kho.`,
      )
    ) {
      return;
    }
    setSubmitting(true);
    try {
      await api.put(`/service-orders/${order._id}/cancel`);
      toast.success("Đã hủy đơn và hoàn lại tồn kho");
      fetchOrders(true);
    } catch (err) {
      toast.error(err.response?.data?.message || "Hủy đơn thất bại");
    } finally {
      setSubmitting(false);
    }
  };

  // In phiếu trả thiết bị & hoàn cọc khổ K80
  const handlePrintReturnReceipt = (order) => {
    const printWindow = window.open("", "_blank", "width=400,height=660");
    if (!printWindow) {
      toast.error("Trình duyệt đang chặn popup. Vui lòng cho phép popup để in.");
      return;
    }

    const rentalItems = (order.items || []).filter(isRentalItem);
    const totalDeposit = rentalItems.reduce(
      (sum, i) => sum + (i.depositPerItem || 0) * (i.quantity || 1),
      0,
    );
    const customerName =
      order.createdBy?.name || order.createdByName || "Khách hàng";
    const bookingCode = getBookingCode(order.booking);
    const courtInfo = order.booking?.court?.name
      ? `${order.booking.court.name} (${order.booking.date} · ${order.booking.startTime}–${order.booking.endTime})`
      : "Thuê trực tiếp tại quầy";

    const rowsHtml = rentalItems
      .map((item) => {
        const dep = (item.depositPerItem || 0) * (item.quantity || 1);
        const statusText =
          RENTAL_STATUS_MAP[item.rentalStatus]?.text || "Chưa cập nhật";
        const feeText =
          item.rentalStatus === "lost"
            ? `Mất đồ (-${dep.toLocaleString("vi-VN")}đ)`
            : item.rentalDamageFee > 0
              ? `Phí hư hỏng: -${item.rentalDamageFee.toLocaleString("vi-VN")}đ`
              : "Không phát sinh phí";
        return `
          <tr>
            <td style="padding: 6px 0; border-bottom: 1px dotted #ccc;">
              <div style="font-weight: 700;">${item.productName} x${item.quantity}</div>
              <div style="font-size: 11px; color: #555;">Trạng thái: ${statusText}</div>
              <div style="font-size: 11px; color: #555;">${feeText}</div>
              ${item.rentalNote ? `<div style="font-size: 11px; color: #444;">Ghi chú: ${item.rentalNote}</div>` : ""}
            </td>
            <td style="padding: 6px 0; text-align: right; vertical-align: top; border-bottom: 1px dotted #ccc; white-space: nowrap;">
              Cọc:<br/><strong>${dep.toLocaleString("vi-VN")}đ</strong>
            </td>
          </tr>
        `;
      })
      .join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="vi">
        <head>
          <meta charset="UTF-8" />
          <title>Phiếu trả thiết bị ${order.orderNumber}</title>
          <style>
            @page { size: 80mm auto; margin: 4mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
              width: 72mm;
              margin: 0 auto;
              padding: 8px;
              color: #111;
              font-size: 12px;
              line-height: 1.45;
            }
            .center { text-align: center; }
            .divider { border-top: 1px dashed #999; margin: 8px 0; }
            .row { display: flex; justify-content: space-between; margin: 3px 0; gap: 8px; }
            table { width: 100%; border-collapse: collapse; }
          </style>
        </head>
        <body>
          <div class="center">
            <div style="font-size: 17px; font-weight: 800;">BADMINTONHUB</div>
            <div style="font-size: 11px; color: #555;">PHIẾU TRẢ THIẾT BỊ &amp; HOÀN CỌC</div>
          </div>

          <div class="divider"></div>
          <div class="row"><span>Mã đơn:</span><strong>${order.orderNumber}</strong></div>
          ${bookingCode ? `<div class="row"><span>Mã vé sân:</span><strong>${bookingCode}</strong></div>` : ""}
          <div class="row"><span>Ngày in:</span><span>${new Date().toLocaleString("vi-VN")}</span></div>
          <div class="row"><span>Khách hàng:</span><strong>${customerName}</strong></div>
          <div class="row"><span>Nguồn:</span><span style="text-align:right;">${courtInfo}</span></div>
          <div class="divider"></div>

          <table><tbody>${rowsHtml}</tbody></table>

          <div class="divider"></div>
          <div class="row"><span>Tổng cọc đã thu:</span><strong>${totalDeposit.toLocaleString("vi-VN")}đ</strong></div>
          <div class="row"><span>Phí hư hỏng / mất:</span><strong>-${(order.damageFeeTotal || 0).toLocaleString("vi-VN")}đ</strong></div>
          <div class="row" style="font-size: 15px; font-weight: 800; margin-top: 6px;">
            <span>TIỀN CỌC HOÀN KHÁCH:</span>
            <span>${(order.refundAmount || 0).toLocaleString("vi-VN")}đ</span>
          </div>

          <div class="divider"></div>
          <div style="display:flex; justify-content:space-between; margin-top: 14px; font-size: 11px; text-align:center;">
            <div style="width:45%;">Nhân viên<br/><br/><br/>(Ký tên)</div>
            <div style="width:45%;">Khách hàng nhận cọc<br/><br/><br/>(Ký tên)</div>
          </div>
          <script>
            window.onload = function() { window.focus(); window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  if (loading) return <div className="admin-loading">Đang tải...</div>;

  const modalDepositTotal = returnModal
    ? (returnModal.item.depositPerItem || 0) * (returnModal.item.quantity || 1)
    : 0;
  const modalPreviewFee =
    returnForm.returnStatus === "lost"
      ? modalDepositTotal
      : returnForm.returnStatus === "returned_damaged"
        ? Math.min(
            modalDepositTotal,
            Math.max(0, Number(returnForm.damageFee) || 0),
          )
        : 0;
  const modalPreviewRefund = Math.max(0, modalDepositTotal - modalPreviewFee);

  return (
    <div className="admin-rentals">
      <div className="admin-page-header flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="admin-page-title">
            <Wrench size={22} /> Theo dõi Thuê thiết bị
          </h2>
          <p className="admin-page-subtitle">
            Quản lý thiết bị đang cho thuê, đối soát tiền cọc và xử lý trả đồ
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchOrders(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-600 cursor-pointer"
        >
          <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          Làm mới
        </button>
      </div>

      {/* ===== 4 THẺ KPI TỔNG QUAN ===== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-1">
            <span>ĐANG CHO THUÊ</span>
            <Clock size={16} className="text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-800">
            {kpi.inUseQty}{" "}
            <span className="text-sm font-semibold text-slate-400">món</span>
          </div>
          {kpi.overdueCount > 0 ? (
            <div className="text-xs font-bold text-red-600 mt-1 flex items-center gap-1">
              <ShieldAlert size={13} /> {kpi.overdueCount} đơn quá hạn trả
            </div>
          ) : (
            <div className="text-xs text-emerald-600 font-medium mt-1">
              Chưa có đơn quá hạn
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-1">
            <span>TIỀN CỌC ĐANG GIỮ</span>
            <Banknote size={16} className="text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600">
            {kpi.holdingDeposit.toLocaleString("vi-VN")}đ
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Cần hoàn khi khách trả đủ đồ
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-1">
            <span>ĐÃ HOÀN CỌC</span>
            <CheckCircle size={16} className="text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700">
            {kpi.totalRefund.toLocaleString("vi-VN")}đ
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {counts.returned_good} đơn đã trả tốt
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 mb-1">
            <span>PHÍ HƯ HỎNG / MẤT</span>
            <AlertTriangle size={16} className="text-red-500" />
          </div>
          <div className="text-2xl font-extrabold text-red-600">
            {kpi.totalDamageFee.toLocaleString("vi-VN")}đ
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {counts.returned_damaged} hư hỏng · {counts.lost} mất đồ
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="admin-toolbar flex-wrap gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <div className="admin-search-box relative">
            <Search size={16} />
            <input
              type="text"
              placeholder="Tìm mã SO/BHUB, khách, sân, thiết bị..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  if (searchParams.get("q")) setSearchParams({});
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-200 rounded-xl bg-white outline-none focus:border-emerald-500"
          />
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
        </div>

        <div className="admin-filter-chips">
          <button
            className={`admin-chip ${!statusFilter ? "active" : ""}`}
            onClick={() => setStatusFilter("")}
          >
            Tất cả ({counts.all})
          </button>
          <button
            className={`admin-chip ${statusFilter === "in_use" ? "active" : ""}`}
            onClick={() => setStatusFilter("in_use")}
          >
            <Clock size={14} /> Đang thuê ({counts.in_use})
          </button>
          <button
            className={`admin-chip ${statusFilter === "pending_pay" ? "active" : ""}`}
            onClick={() => setStatusFilter("pending_pay")}
          >
            <Banknote size={14} /> Chờ thu cọc ({counts.pending_pay})
          </button>
          <button
            className={`admin-chip ${statusFilter === "returned_good" ? "active" : ""}`}
            onClick={() => setStatusFilter("returned_good")}
          >
            <CheckCircle size={14} /> Đã trả ({counts.returned_good})
          </button>
          <button
            className={`admin-chip ${statusFilter === "returned_damaged" ? "active" : ""}`}
            onClick={() => setStatusFilter("returned_damaged")}
          >
            <AlertTriangle size={14} /> Hư hỏng ({counts.returned_damaged})
          </button>
          <button
            className={`admin-chip ${statusFilter === "lost" ? "active" : ""}`}
            onClick={() => setStatusFilter("lost")}
          >
            <Ban size={14} /> Mất ({counts.lost})
          </button>
        </div>
      </div>

      {/* Orders with Rental Items */}
      <div className="admin-rentals-list">
        {filteredOrders.length === 0 ? (
          <div className="admin-empty">Không có đơn thuê nào phù hợp</div>
        ) : (
          filteredOrders.map((order) => {
            const rentalItems = (order.items || []).filter(isRentalItem);
            const isExpanded = expandedOrder === order._id;
            const isBooking =
              order.orderType === "booking" || Boolean(order.booking);
            const bookingCode = getBookingCode(order.booking);
            const overdue = isOrderOverdue(order, rentalItems);
            const totalOrderDeposit = rentalItems.reduce(
              (sum, i) => sum + (i.depositPerItem || 0) * (i.quantity || 1),
              0,
            );
            const hasReturnedItem = rentalItems.some(
              (i) => i.rentalStatus && i.rentalStatus !== "in_use",
            );
            const courtLabel = order.booking?.court?.name || "Đặt sân";
            const slotLabel =
              order.booking?.startTime && order.booking?.endTime
                ? `${order.booking.startTime}–${order.booking.endTime}`
                : "";

            return (
              <div
                key={order._id}
                className={`admin-rental-card ${overdue ? "border-red-300" : ""}`}
              >
                {/* Order Header */}
                <div
                  className="admin-rental-card-header"
                  onClick={() =>
                    setExpandedOrder(isExpanded ? null : order._id)
                  }
                >
                  <div className="admin-rental-card-info flex-wrap">
                    <span className="font-mono font-bold text-sm">
                      {order.orderNumber}
                    </span>

                    {isBooking ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (bookingCode) {
                            navigate(
                              `${ADMIN_ROUTES.bookings}?q=${encodeURIComponent(bookingCode)}`,
                            );
                          }
                        }}
                        title="Bấm để xem lịch đặt sân tương ứng"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 cursor-pointer"
                      >
                        <Calendar size={11} />
                        {courtLabel}
                        {slotLabel ? ` · ${slotLabel}` : ""}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        <Store size={11} /> Tại quầy
                      </span>
                    )}

                    {bookingCode && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(
                            `${ADMIN_ROUTES.bookings}?q=${encodeURIComponent(bookingCode)}`,
                          );
                        }}
                        title="Mở lịch đặt sân theo mã vé này"
                        className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 cursor-pointer"
                      >
                        {bookingCode}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          `${ADMIN_ROUTES.pos}?q=${encodeURIComponent(order.orderNumber)}`,
                        );
                      }}
                      title="Mở đơn này bên Bán hàng (POS)"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer"
                    >
                      <ShoppingCart size={10} /> POS
                    </button>

                    <span className="flex items-center gap-1 text-sm text-slate-700 font-medium">
                      <User size={14} />{" "}
                      {order.createdBy?.name || order.createdByName || "—"}
                    </span>

                    <span className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-medium">
                      {rentalItems
                        .map((i) => `${i.productName} x${i.quantity}`)
                        .join(", ")}
                    </span>

                    <span className="text-xs font-bold text-amber-600">
                      Cọc: {totalOrderDeposit.toLocaleString("vi-VN")}đ
                    </span>

                    <span className="text-xs text-muted">
                      {new Date(order.createdAt).toLocaleString("vi-VN")}
                    </span>
                  </div>

                  <div className="admin-rental-card-status">
                    {overdue && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                        <ShieldAlert size={11} /> Quá hạn trả
                      </span>
                    )}
                    <span
                      className={`badge ${
                        order.status === "paid"
                          ? "badge-confirmed"
                          : order.status === "cancelled"
                            ? "badge-cancelled"
                            : "badge-pending"
                      }`}
                    >
                      {order.status === "paid"
                        ? "Đã TT"
                        : order.status === "cancelled"
                          ? "Đã hủy"
                          : "Chờ TT"}
                    </span>
                    {isExpanded ? (
                      <ChevronUp size={18} />
                    ) : (
                      <ChevronDown size={18} />
                    )}
                  </div>
                </div>

                {/* Expanded: Rental Items Detail */}
                {isExpanded && (
                  <div className="admin-rental-card-body">
                    {/* Banner thu cọc cho đơn Chờ TT */}
                    {order.status === "pending" && (
                      <div className="mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-amber-800 font-medium">
                          Đơn chưa thanh toán tiền thuê &amp; tiền cọc. Xác nhận
                          thu tiền để giao thiết bị và bắt đầu tính trạng thái{" "}
                          <strong>Đang thuê</strong>.
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCancelPendingOrder(order)}
                            disabled={submitting}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-600 font-bold cursor-pointer"
                          >
                            <Ban size={13} /> Hủy đơn
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPayingOrder(order);
                              setPayMethod("cash");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            <Banknote size={13} /> Thu cọc &amp; Giao đồ (
                            {(order.totalAmount || 0).toLocaleString("vi-VN")}đ)
                          </button>
                        </div>
                      </div>
                    )}

                    <table className="admin-table admin-table-sm">
                      <thead>
                        <tr>
                          <th>Thiết bị</th>
                          <th>SL</th>
                          <th>Giá thuê</th>
                          <th>Tiền cọc</th>
                          <th>Trạng thái</th>
                          <th>Ngày trả</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rentalItems.map((item) => (
                          <tr key={item._id}>
                            <td>
                              <div className="font-semibold">
                                {item.productName}
                              </div>
                              {item.rentalNote && (
                                <div className="text-[11px] text-slate-400">
                                  Ghi chú: {item.rentalNote}
                                </div>
                              )}
                            </td>
                            <td>{item.quantity}</td>
                            <td>{item.unitPrice.toLocaleString("vi-VN")}đ</td>
                            <td className="font-semibold text-amber-600">
                              {(
                                item.depositPerItem * item.quantity
                              ).toLocaleString("vi-VN")}
                              đ
                            </td>
                            <td>
                              {order.status === "pending" ? (
                                <span className="badge badge-pending">
                                  Chờ giao đồ
                                </span>
                              ) : order.status === "cancelled" ? (
                                <span className="badge badge-cancelled">
                                  Đã hủy
                                </span>
                              ) : (
                                <span
                                  className={
                                    RENTAL_STATUS_MAP[item.rentalStatus]?.cls ||
                                    "badge"
                                  }
                                >
                                  {RENTAL_STATUS_MAP[item.rentalStatus]?.icon}
                                  {RENTAL_STATUS_MAP[item.rentalStatus]?.text ||
                                    "—"}
                                </span>
                              )}
                            </td>
                            <td className="text-sm text-muted">
                              {item.rentalReturnedAt
                                ? new Date(
                                    item.rentalReturnedAt,
                                  ).toLocaleString("vi-VN")
                                : "—"}
                            </td>
                            <td>
                              {item.rentalStatus === "in_use" &&
                                order.status === "paid" && (
                                  <button
                                    className="admin-btn admin-btn-sm admin-btn-outline"
                                    onClick={() => openReturnModal(order, item)}
                                  >
                                    <FileText size={14} /> Xử lý trả
                                  </button>
                                )}
                              {item.rentalStatus &&
                                item.rentalStatus !== "in_use" && (
                                  <span className="text-xs text-muted">
                                    {item.rentalDamageFee > 0
                                      ? `Phí hư: ${item.rentalDamageFee.toLocaleString("vi-VN")}đ`
                                      : item.rentalStatus === "returned_good"
                                        ? "Hoàn cọc đủ"
                                        : "Trừ hết cọc"}
                                  </span>
                                )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>

                    {(order.refundAmount > 0 ||
                      order.damageFeeTotal > 0 ||
                      hasReturnedItem) && (
                      <div className="admin-rental-refund flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-4">
                          {order.refundAmount > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <DollarSign size={16} /> Đã hoàn cọc:{" "}
                              <strong>
                                {order.refundAmount.toLocaleString("vi-VN")}đ
                              </strong>
                            </span>
                          )}
                          {order.damageFeeTotal > 0 && (
                            <span className="text-red-600">
                              Phí hư hỏng/mất:{" "}
                              <strong>
                                {order.damageFeeTotal.toLocaleString("vi-VN")}đ
                              </strong>
                            </span>
                          )}
                        </div>
                        {hasReturnedItem && (
                          <button
                            type="button"
                            onClick={() => handlePrintReturnReceipt(order)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
                          >
                            <Printer size={14} /> In phiếu trả đồ (K80)
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ============ RETURN MODAL ============ */}
      {returnModal && (
        <div
          className="admin-modal-overlay"
          onClick={() => setReturnModal(null)}
        >
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3>Xử lý trả thiết bị</h3>
              <button onClick={() => setReturnModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="admin-modal-body">
              <div className="bg-slate-50 rounded-xl p-3 mb-4 text-sm space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Thiết bị:</span>
                  <span className="font-bold text-slate-800">
                    {returnModal.item.productName} x{returnModal.item.quantity}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tiền cọc đang giữ:</span>
                  <span className="font-bold text-amber-600">
                    {modalDepositTotal.toLocaleString("vi-VN")}đ
                  </span>
                </div>
              </div>

              <div className="admin-form-group">
                <label>Trạng thái trả *</label>
                <div className="admin-return-status-options">
                  {[
                    {
                      value: "returned_good",
                      label: "Đã trả - Tốt",
                      desc: "Hoàn cọc đầy đủ & cộng lại kho",
                      icon: <CheckCircle size={18} />,
                      color: "green",
                    },
                    {
                      value: "returned_damaged",
                      label: "Đã trả - Hư hỏng",
                      desc: "Trừ phí hư hỏng vào tiền cọc",
                      icon: <AlertTriangle size={18} />,
                      color: "amber",
                    },
                    {
                      value: "lost",
                      label: "Mất đồ",
                      desc: "Trừ toàn bộ tiền cọc",
                      icon: <Ban size={18} />,
                      color: "red",
                    },
                  ].map((opt) => (
                    <label
                      key={opt.value}
                      className={`admin-return-option ${returnForm.returnStatus === opt.value ? `active-${opt.color}` : ""}`}
                    >
                      <input
                        type="radio"
                        name="returnStatus"
                        style={{ width: "auto", flexShrink: 0 }}
                        value={opt.value}
                        checked={returnForm.returnStatus === opt.value}
                        onChange={(e) =>
                          setReturnForm({
                            ...returnForm,
                            returnStatus: e.target.value,
                            damageFee: "",
                          })
                        }
                      />
                      <span className="admin-return-option-icon">
                        {opt.icon}
                      </span>
                      <div>
                        <strong>{opt.label}</strong>
                        <small>{opt.desc}</small>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {returnForm.returnStatus === "returned_damaged" && (
                <div className="admin-form-group">
                  <label>Phí hư hỏng (VNĐ) *</label>
                  <div className="grid grid-cols-2 gap-1.5 mb-2">
                    {DAMAGE_FEE_PRESETS.map((preset) => {
                      const disabled = preset.fee > modalDepositTotal;
                      const active =
                        Number(returnForm.damageFee) === preset.fee;
                      return (
                        <button
                          key={preset.fee}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleSelectDamagePreset(preset)}
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            active
                              ? "border-amber-500 bg-amber-50 text-amber-800"
                              : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span className="truncate pr-1">{preset.label}</span>
                          <span className="font-bold text-amber-700 shrink-0">
                            {(preset.fee / 1000).toLocaleString("vi-VN")}k
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="number"
                    value={returnForm.damageFee}
                    onChange={(e) =>
                      setReturnForm({
                        ...returnForm,
                        damageFee: e.target.value,
                      })
                    }
                    min="0"
                    max={modalDepositTotal}
                    placeholder="Hoặc nhập số tiền khác trừ vào cọc..."
                  />
                </div>
              )}

              <div className="admin-form-group">
                <label>Ghi chú</label>
                <textarea
                  value={returnForm.note}
                  onChange={(e) =>
                    setReturnForm({ ...returnForm, note: e.target.value })
                  }
                  rows={2}
                  placeholder="Ghi chú tình trạng trả đồ (vd: đứt lưới, trầy khung...)..."
                />
              </div>

              {/* Tóm tắt tiền hoàn cọc trước khi bấm xác nhận */}
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 mb-4 text-sm space-y-1">
                <div className="flex justify-between text-slate-600">
                  <span>Phí khấu trừ:</span>
                  <span className="font-bold text-red-600">
                    {modalPreviewFee > 0
                      ? `-${modalPreviewFee.toLocaleString("vi-VN")}đ`
                      : "0đ"}
                  </span>
                </div>
                <div className="flex justify-between font-extrabold text-emerald-800 text-base">
                  <span>Hoàn lại cho khách:</span>
                  <span>{modalPreviewRefund.toLocaleString("vi-VN")}đ</span>
                </div>
              </div>

              <div className="admin-modal-footer">
                <button
                  className="admin-btn admin-btn-outline"
                  onClick={() => setReturnModal(null)}
                >
                  Hủy
                </button>
                <button
                  className="admin-btn admin-btn-primary"
                  onClick={handleReturnItem}
                  disabled={submitting}
                >
                  {submitting ? "Đang xử lý..." : "Xác nhận trả đồ"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============ MODAL THU CỌC & GIAO THIẾT BỊ ============ */}
      {payingOrder && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setPayingOrder(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-slate-800 m-0">
                Thu cọc &amp; Giao thiết bị
              </h3>
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 mb-4 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Mã đơn:</span>
                <span className="font-mono font-bold">
                  {payingOrder.orderNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Tổng thu (gồm cọc):</span>
                <span className="font-extrabold text-emerald-700 text-base">
                  {(payingOrder.totalAmount || 0).toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-5">
              {[
                { key: "cash", label: "Tiền mặt", icon: <Banknote size={16} /> },
                {
                  key: "transfer",
                  label: "Chuyển khoản",
                  icon: <CheckCircle size={16} />,
                },
              ].map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setPayMethod(m.key)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 text-xs font-bold cursor-pointer transition ${
                    payMethod === m.key
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-600"
                  }`}
                >
                  {m.icon} {m.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPayingOrder(null)}
                className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-sm font-semibold cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleConfirmPayAndDeliver}
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Đang xử lý..." : "Xác nhận giao"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}