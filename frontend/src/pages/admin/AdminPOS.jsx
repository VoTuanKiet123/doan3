import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import api from "../../services/api";
import toast from "react-hot-toast";
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Search,
  Coffee,
  Cookie,
  Zap,
  Wrench,
  Banknote,
  X,
  CheckCircle,
  ClipboardList,
  Package,
  Eye,
  Printer,
  Ban,
  RefreshCw,
  Calendar,
  Store,
} from "lucide-react";

const ADMIN_ROUTES = {
  bookings: "/admin/bookings",
  pos: "/admin/pos",
  rentals: "/admin/rentals",
};

// ============ CONSTANTS ============
const CATEGORY_ICONS = {
  drink: <Coffee size={16} />,
  snack: <Cookie size={16} />,
  consumable: <Zap size={16} />,
  rental: <Wrench size={16} />,
};

const CATEGORY_LABELS = {
  drink: "Đồ uống",
  snack: "Đồ ăn nhẹ",
  consumable: "Vật tư tiêu hao",
  rental: "Cho thuê",
};

const CATEGORY_COLORS = {
  drink: "bg-blue-100 text-blue-700",
  snack: "bg-orange-100 text-orange-700",
  consumable: "bg-purple-100 text-purple-700",
  rental: "bg-amber-100 text-amber-700",
};

const PAYMENT_METHOD_LABELS = {
  cash: "Tiền mặt",
  transfer: "Chuyển khoản",
};

const getTodayVN = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

const toVNDateStr = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
};

const getBookingCode = (booking) => {
  if (!booking) return "";
  if (booking.checkInCode) return booking.checkInCode;
  const id = booking._id || booking;
  return id ? `BHUB-${String(id).slice(-6).toUpperCase()}` : "";
};

export default function AdminPOS() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const recentSectionRef = useRef(null);

  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [orderNote, setOrderNote] = useState("");
  const [recentOrders, setRecentOrders] = useState([]);

  // Bộ lọc bảng Đơn hàng gần đây
  const [orderFilter, setOrderFilter] = useState("all"); // all | pending | paid | booking | pos | cancelled
  const [orderSearch, setOrderSearch] = useState(
    () => searchParams.get("q") || "",
  );
  const [orderDate, setOrderDate] = useState("");
  const [refreshingOrders, setRefreshingOrders] = useState(false);

  // Modal chi tiết đơn & Modal thu tiền đơn Chờ TT
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [payingOrder, setPayingOrder] = useState(null);
  const [payModalMethod, setPayModalMethod] = useState("cash");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchProducts();
    fetchRecentOrders();
  }, []);

  useEffect(() => {
    const q = searchParams.get("q");
    if (q !== null) {
      setOrderSearch(q);
      setOrderFilter("all");
      setOrderDate("");
      if (q) {
        setTimeout(() => {
          recentSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "start",
          });
        }, 150);
      }
    }
  }, [searchParams]);

  const fetchProducts = async () => {
    try {
      const res = await api.get("/products?includeInactive=false");
      setProducts(res.data.data || []);
    } catch {
      toast.error("Không tải được danh sách sản phẩm");
    }
  };

  const fetchRecentOrders = async () => {
    setRefreshingOrders(true);
    try {
      const res = await api.get("/service-orders/admin/all?limit=100");
      setRecentOrders(res.data.data || []);
    } catch {
      // Silently fail
    } finally {
      setRefreshingOrders(false);
    }
  };

  const filteredProducts = products.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter ? p.category === categoryFilter : true;
    return matchSearch && matchCat && p.isActive;
  });

  const addToCart = (product) => {
    if (product.stockQuantity <= 0) {
      toast.error(`${product.name} đã hết hàng!`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((item) => item.product === product._id);
      if (existing) {
        if (existing.quantity >= product.stockQuantity) {
          toast.error(
            `Chỉ còn ${product.stockQuantity} ${product.unit} trong kho`,
          );
          return prev;
        }
        return prev.map((item) =>
          item.product === product._id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...prev,
        {
          product: product._id,
          productName: product.name,
          productCategory: product.category,
          quantity: 1,
          unitPrice: product.price,
          unit: product.unit,
          depositPerItem: product.depositAmount || 0,
          stockAvailable: product.stockQuantity,
        },
      ];
    });
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.product !== productId));
  };

  const updateQuantity = (productId, delta) => {
    setCart((prev) =>
      prev.map((item) => {
        if (item.product !== productId) return item;
        const newQty = item.quantity + delta;
        if (newQty < 1) return item;
        if (newQty > item.stockAvailable) {
          toast.error(`Chỉ còn ${item.stockAvailable} ${item.unit} trong kho`);
          return item;
        }
        return { ...item, quantity: newQty };
      }),
    );
  };

  const cartSubtotal = cart.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const cartDeposit = cart.reduce(
    (sum, item) => sum + item.depositPerItem * item.quantity,
    0,
  );
  const cartTotal = cartSubtotal + cartDeposit;

  const handleSubmitOrder = async () => {
    if (cart.length === 0) return toast.error("Giỏ hàng trống!");
    setSubmitting(true);
    try {
      const items = cart.map((item) => ({
        product: item.product,
        quantity: item.quantity,
      }));
      const res = await api.post("/service-orders", {
        items,
        note: orderNote,
        orderType: "pos",
      });

      let finalOrder = res.data.data;
      if (showCheckout) {
        const payRes = await api.put(
          `/service-orders/${res.data.data._id}/pay`,
          { paymentMethod },
        );
        finalOrder = payRes.data.data || finalOrder;
        toast.success("Tạo đơn và thanh toán thành công!");
        setSelectedOrder(finalOrder);
      } else {
        toast.success("Tạo đơn thành công!");
      }

      setCart([]);
      setShowCheckout(false);
      setOrderNote("");
      fetchProducts();
      fetchRecentOrders();
    } catch (err) {
      const msg = err.response?.data?.message || "Lỗi tạo đơn";
      toast.error(msg);
      if (err.response?.data?.errors) {
        err.response.data.errors.forEach((e) => toast.error(e.message));
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Xác nhận thu tiền cho đơn Chờ TT
  const handleConfirmPayOrder = async () => {
    if (!payingOrder) return;
    setActionLoading(true);
    try {
      const res = await api.put(`/service-orders/${payingOrder._id}/pay`, {
        paymentMethod: payModalMethod,
      });
      const updated = res.data.data;
      toast.success(`Đã thu tiền đơn ${payingOrder.orderNumber}!`);
      setPayingOrder(null);
      if (selectedOrder?._id === payingOrder._id) {
        setSelectedOrder(updated);
      }
      fetchRecentOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || "Thanh toán thất bại");
    } finally {
      setActionLoading(false);
    }
  };

  // Hủy đơn Chờ TT + hoàn tồn kho
  const handleCancelOrder = async (order) => {
    if (
      !window.confirm(
        `Xác nhận hủy đơn ${order.orderNumber}?\nSố lượng sản phẩm sẽ được cộng trả lại vào kho.`,
      )
    ) {
      return;
    }
    setActionLoading(true);
    try {
      await api.put(`/service-orders/${order._id}/cancel`);
      toast.success("Đã hủy đơn và hoàn lại tồn kho");
      if (selectedOrder?._id === order._id) {
        setSelectedOrder(null);
      }
      fetchProducts();
      fetchRecentOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || "Hủy đơn thất bại");
    } finally {
      setActionLoading(false);
    }
  };

  // In hóa đơn khổ K80
  const handlePrintBill = (order) => {
    const printWindow = window.open("", "_blank", "width=400,height=680");
    if (!printWindow) {
      toast.error("Trình duyệt đang chặn popup in bill. Vui lòng cho phép popup.");
      return;
    }

    const isBooking = order.orderType === "booking" || Boolean(order.booking);
    const courtName = order.booking?.court?.name || "Sân đặt trước";
    const bookingCode = getBookingCode(order.booking);
    const bookingTime = order.booking
      ? `${order.booking.date || ""} (${order.booking.startTime || ""} - ${order.booking.endTime || ""})`
      : "";
    const customerName =
      order.createdBy?.name || order.createdByName || "Khách vãng lai";
    const timeStr = new Date(order.paidAt || order.createdAt).toLocaleString(
      "vi-VN",
    );
    const pmLabel =
      PAYMENT_METHOD_LABELS[order.paymentMethod] ||
      order.paymentMethod ||
      "Tiền mặt";

    const itemsRows = (order.items || [])
      .map((item) => {
        const lineSub =
          item.subtotal ?? (item.unitPrice || 0) * (item.quantity || 1);
        const lineDep = (item.depositPerItem || 0) * (item.quantity || 1);
        return `
          <tr>
            <td style="padding: 5px 0; vertical-align: top;">
              <div style="font-weight: 600;">${item.productName}</div>
              <div style="font-size: 11px; color: #555;">
                ${(item.unitPrice || 0).toLocaleString("vi-VN")}đ x ${item.quantity}
                ${lineDep > 0 ? ` · Cọc: ${lineDep.toLocaleString("vi-VN")}đ` : ""}
              </div>
            </td>
            <td style="padding: 5px 0; text-align: right; vertical-align: top; font-weight: 600; white-space: nowrap;">
              ${lineSub.toLocaleString("vi-VN")}đ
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
          <title>Hóa đơn ${order.orderNumber}</title>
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
            .total { font-size: 15px; font-weight: 800; }
          </style>
        </head>
        <body>
          <div class="center">
            <div style="font-size: 17px; font-weight: 800; letter-spacing: 0.5px;">BADMINTONHUB</div>
            <div style="font-size: 11px; color: #555;">HÓA ĐƠN DỊCH VỤ TẠI QUẦY</div>
          </div>

          <div class="divider"></div>

          <div class="row"><span>Mã đơn:</span><strong>${order.orderNumber}</strong></div>
          <div class="row"><span>Thời gian:</span><span>${timeStr}</span></div>
          <div class="row"><span>Khách hàng:</span><strong>${customerName}</strong></div>
          <div class="row">
            <span>Nguồn đơn:</span>
            <span>${isBooking ? `Kèm đặt sân (${courtName})` : "Mua tại quầy (POS)"}</span>
          </div>
          ${
            isBooking && bookingTime
              ? `<div class="row"><span>Lịch sân:</span><span>${bookingTime}</span></div>`
              : ""
          }
          ${
            bookingCode
              ? `<div class="row"><span>Mã check-in:</span><strong>${bookingCode}</strong></div>`
              : ""
          }
          <div class="row"><span>Thanh toán:</span><span>${pmLabel}</span></div>

          <div class="divider"></div>

          <table>
            <thead>
              <tr style="border-bottom: 1px solid #ddd;">
                <th style="text-align: left; padding-bottom: 4px;">Sản phẩm</th>
                <th style="text-align: right; padding-bottom: 4px;">Thành tiền</th>
              </tr>
            </thead>
            <tbody>${itemsRows}</tbody>
          </table>

          <div class="divider"></div>

          <div class="row">
            <span>Tiền hàng:</span>
            <span>${(order.subtotalAmount || 0).toLocaleString("vi-VN")}đ</span>
          </div>
          ${
            (order.totalDeposit || 0) > 0
              ? `<div class="row">
                  <span>Tiền cọc thiết bị:</span>
                  <span>${order.totalDeposit.toLocaleString("vi-VN")}đ</span>
                </div>`
              : ""
          }
          <div class="row total" style="margin-top: 6px;">
            <span>TỔNG CỘNG:</span>
            <span>${(order.totalAmount || 0).toLocaleString("vi-VN")}đ</span>
          </div>

          ${
            order.note
              ? `<div class="divider"></div><div style="font-size: 11px; color: #444;">Ghi chú: ${order.note}</div>`
              : ""
          }

          <div class="divider"></div>
          <div class="center" style="font-size: 11px; color: #555; margin-top: 6px;">
            Cảm ơn quý khách đã sử dụng dịch vụ!<br/>Hẹn gặp lại tại BadmintonHub
          </div>

          <script>
            window.onload = function() {
              window.focus();
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  const todayStr = getTodayVN();

  // Lọc danh sách đơn hàng gần đây
  const filteredOrders = recentOrders.filter((order) => {
    const isBooking = order.orderType === "booking" || Boolean(order.booking);
    if (orderFilter === "pending" && order.status !== "pending") return false;
    if (orderFilter === "paid" && order.status !== "paid") return false;
    if (orderFilter === "cancelled" && order.status !== "cancelled")
      return false;
    if (orderFilter === "booking" && !isBooking) return false;
    if (orderFilter === "pos" && isBooking) return false;

    if (orderDate) {
      const createdDate = toVNDateStr(order.createdAt);
      const bookingDate = order.booking?.date || "";
      if (createdDate !== orderDate && bookingDate !== orderDate) return false;
    }

    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase();
      const matchCode = (order.orderNumber || "").toLowerCase().includes(q);
      const matchCustomer = (
        order.createdBy?.name ||
        order.createdByName ||
        ""
      )
        .toLowerCase()
        .includes(q);
      const matchCourt = (order.booking?.court?.name || "")
        .toLowerCase()
        .includes(q);
      const matchCheckIn = getBookingCode(order.booking)
        .toLowerCase()
        .includes(q);
      return matchCode || matchCustomer || matchCourt || matchCheckIn;
    }
    return true;
  });

  const pendingCount = recentOrders.filter((o) => o.status === "pending").length;

  const statusMap = {
    pending: { text: "Chờ TT", cls: "badge badge-pending" },
    paid: { text: "Đã TT", cls: "badge badge-confirmed" },
    cancelled: { text: "Đã hủy", cls: "badge badge-cancelled" },
  };

  return (
    <div className="admin-pos">
      <div className="admin-pos-header">
        <div>
          <h2 className="admin-page-title">
            <ShoppingCart size={22} /> Bán hàng tại quầy (POS)
          </h2>
          <p className="admin-page-subtitle">
            Tạo đơn nhanh cho khách vãng lai, thu tiền đơn đặt kèm sân và in hóa
            đơn...
          </p>
        </div>
      </div>

      <div className="admin-pos-grid">
        {/* ===== LEFT: PRODUCT LIST ===== */}
        <div className="admin-pos-products">
          {/* Search & Filter */}
          <div className="admin-pos-toolbar">
            <div className="admin-pos-search">
              <Search size={16} />
              <input
                type="text"
                placeholder="Tìm sản phẩm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="admin-pos-categories">
              <button
                className={`admin-pos-cat-btn ${!categoryFilter ? "active" : ""}`}
                onClick={() => setCategoryFilter("")}
              >
                Tất cả
              </button>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  className={`admin-pos-cat-btn ${categoryFilter === key ? "active" : ""}`}
                  onClick={() => setCategoryFilter(key)}
                >
                  {CATEGORY_ICONS[key]} {label}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="admin-pos-product-grid">
            {filteredProducts.map((product) => (
              <button
                key={product._id}
                className={`admin-pos-product-card ${product.stockQuantity <= 0 ? "out-of-stock" : ""}`}
                onClick={() => addToCart(product)}
                disabled={product.stockQuantity <= 0}
              >
                <span
                  className={`admin-pos-cat-tag ${CATEGORY_COLORS[product.category]}`}
                >
                  {CATEGORY_ICONS[product.category]}{" "}
                  {CATEGORY_LABELS[product.category]}
                </span>
                <span className="admin-pos-product-name">{product.name}</span>
                <span className="admin-pos-product-price">
                  {product.price.toLocaleString("vi-VN")}đ/{product.unit}
                </span>
                <span
                  className={`admin-pos-product-stock ${product.stockQuantity <= product.lowStockThreshold ? "low" : ""}`}
                >
                  {product.stockQuantity <= 0
                    ? "HẾT HÀNG"
                    : `Còn: ${product.stockQuantity}`}
                </span>
                {product.isRentable && (
                  <span className="admin-pos-deposit-tag">
                    Cọc: {product.depositAmount.toLocaleString("vi-VN")}đ
                  </span>
                )}
              </button>
            ))}
          </div>
          {filteredProducts.length === 0 && (
            <div className="admin-empty">Không tìm thấy sản phẩm nào</div>
          )}
        </div>

        {/* ===== RIGHT: CART ===== */}
        <div className="admin-pos-cart">
          <h3 className="admin-pos-cart-title">
            <ClipboardList size={18} /> Giỏ hàng ({cart.length})
          </h3>

          {cart.length === 0 ? (
            <div className="admin-pos-cart-empty">
              <Package size={48} strokeWidth={1} />
              <p>Chọn sản phẩm bên trái</p>
              <span>Nhấp vào sản phẩm để thêm vào giỏ</span>
            </div>
          ) : (
            <>
              <div className="admin-pos-cart-items">
                {cart.map((item) => (
                  <div key={item.product} className="admin-pos-cart-item">
                    <div className="admin-pos-cart-item-info">
                      <span className="admin-pos-cart-item-name">
                        {item.productName}
                      </span>
                      <span className="admin-pos-cart-item-price">
                        {item.unitPrice.toLocaleString("vi-VN")}đ/{item.unit}
                      </span>
                      {item.depositPerItem > 0 && (
                        <span className="admin-pos-cart-item-deposit">
                          + Cọc:{" "}
                          {(item.depositPerItem * item.quantity).toLocaleString(
                            "vi-VN",
                          )}
                          đ
                        </span>
                      )}
                    </div>
                    <div className="admin-pos-cart-item-qty">
                      <button onClick={() => updateQuantity(item.product, -1)}>
                        <Minus size={14} />
                      </button>
                      <span>{item.quantity}</span>
                      <button onClick={() => updateQuantity(item.product, 1)}>
                        <Plus size={14} />
                      </button>
                    </div>
                    <div className="admin-pos-cart-item-total">
                      {(item.unitPrice * item.quantity).toLocaleString("vi-VN")}
                      đ
                    </div>
                    <button
                      className="admin-pos-cart-item-remove"
                      onClick={() => removeFromCart(item.product)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="admin-pos-cart-summary">
                <div className="admin-pos-cart-row">
                  <span>Tạm tính</span>
                  <span>{cartSubtotal.toLocaleString("vi-VN")}đ</span>
                </div>
                {cartDeposit > 0 && (
                  <div className="admin-pos-cart-row deposit">
                    <span>Tiền cọc</span>
                    <span>{cartDeposit.toLocaleString("vi-VN")}đ</span>
                  </div>
                )}
                <div className="admin-pos-cart-row total">
                  <span>Tổng cộng</span>
                  <span>{cartTotal.toLocaleString("vi-VN")}đ</span>
                </div>
              </div>

              {/* Note */}
              <input
                type="text"
                className="admin-pos-note-input"
                placeholder="Ghi chú đơn hàng (tùy chọn)..."
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
              />

              {/* Action Buttons */}
              {!showCheckout ? (
                <div className="admin-pos-cart-actions">
                  <button
                    className="admin-btn admin-btn-outline"
                    onClick={() => setCart([])}
                  >
                    <X size={16} /> Xóa giỏ
                  </button>
                  <button
                    className="admin-btn admin-btn-primary"
                    onClick={() => setShowCheckout(true)}
                  >
                    <Banknote size={16} /> Thanh toán
                  </button>
                </div>
              ) : (
                <div className="admin-pos-checkout">
                  <h4>Chọn phương thức thanh toán</h4>
                  <div className="admin-pos-payment-methods">
                    <label
                      className={`admin-pos-pm ${paymentMethod === "cash" ? "active" : ""}`}
                    >
                      <input
                        type="radio"
                        name="pm"
                        value="cash"
                        checked={paymentMethod === "cash"}
                        onChange={() => setPaymentMethod("cash")}
                      />
                      <Banknote size={18} /> Tiền mặt
                    </label>
                    <label
                      className={`admin-pos-pm ${paymentMethod === "transfer" ? "active" : ""}`}
                    >
                      <input
                        type="radio"
                        name="pm"
                        value="transfer"
                        checked={paymentMethod === "transfer"}
                        onChange={() => setPaymentMethod("transfer")}
                      />
                      <CheckCircle size={18} /> Chuyển khoản
                    </label>
                  </div>
                  <div className="admin-pos-cart-actions">
                    <button
                      className="admin-btn admin-btn-outline"
                      onClick={() => setShowCheckout(false)}
                    >
                      Quay lại
                    </button>
                    <button
                      className="admin-btn admin-btn-primary"
                      onClick={handleSubmitOrder}
                      disabled={submitting}
                    >
                      {submitting
                        ? "Đang xử lý..."
                        : `Xác nhận (${cartTotal.toLocaleString("vi-VN")}đ)`}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ===== RECENT ORDERS ===== */}
      <div ref={recentSectionRef} className="admin-pos-recent">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h3 className="admin-pos-recent-title m-0">
            <ClipboardList size={18} /> Đơn hàng gần đây ({filteredOrders.length})
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                placeholder="Tìm mã SO/BHUB, khách, sân..."
                className="pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500 w-56"
              />
              {orderSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderSearch("");
                    if (searchParams.get("q")) setSearchParams({});
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <input
              type="date"
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={() =>
                setOrderDate(orderDate === todayStr ? "" : todayStr)
              }
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                orderDate === todayStr
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              Hôm nay
            </button>

            <button
              type="button"
              onClick={fetchRecentOrders}
              disabled={refreshingOrders}
              className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
            >
              <RefreshCw
                size={13}
                className={refreshingOrders ? "animate-spin" : ""}
              />
              Làm mới
            </button>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex flex-wrap gap-1.5 mb-3">
          {[
            { key: "all", label: "Tất cả" },
            {
              key: "pending",
              label: `Chờ TT${pendingCount > 0 ? ` (${pendingCount})` : ""}`,
            },
            { key: "paid", label: "Đã TT" },
            { key: "booking", label: "🏸 Kèm đặt sân" },
            { key: "pos", label: "🏪 Tại quầy" },
            { key: "cancelled", label: "Đã hủy" },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setOrderFilter(tab.key)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer border ${
                orderFilter === tab.key
                  ? "bg-emerald-700 text-white border-emerald-700"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Mã đơn &amp; Nguồn</th>
                <th>Khách</th>
                <th>Sản phẩm</th>
                <th>Tổng tiền</th>
                <th>Trạng thái</th>
                <th>Thời gian</th>
                <th className="text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="text-center py-8 text-sm text-slate-400"
                  >
                    Không có đơn hàng nào phù hợp bộ lọc
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const isBooking =
                    order.orderType === "booking" || Boolean(order.booking);
                  const hiddenItems = order.items.slice(2);
                  const courtLabel = order.booking?.court?.name || "Đặt sân";
                  const bookingCode = getBookingCode(order.booking);
                  const slotLabel =
                    order.booking?.startTime && order.booking?.endTime
                      ? `${order.booking.startTime}–${order.booking.endTime}`
                      : "";

                  return (
                    <tr key={order._id}>
                      <td>
                        <button
                          type="button"
                          onClick={() => setSelectedOrder(order)}
                          className="font-mono text-sm font-semibold text-slate-800 hover:text-emerald-700 cursor-pointer text-left"
                        >
                          {order.orderNumber}
                        </button>
                        <div className="mt-1">
                          {isBooking ? (
                            <button
                              type="button"
                              onClick={() =>
                                bookingCode &&
                                navigate(
                                  `${ADMIN_ROUTES.bookings}?q=${encodeURIComponent(bookingCode)}`,
                                )
                              }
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
                        </div>
                      </td>

                      <td>
                        <div className="font-medium text-slate-800">
                          {order.createdBy?.name || order.createdByName || "—"}
                        </div>
                        {bookingCode && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `${ADMIN_ROUTES.bookings}?q=${encodeURIComponent(bookingCode)}`,
                              )
                            }
                            title="Mở lịch đặt sân theo mã vé này"
                            className="text-[11px] font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            {bookingCode}
                          </button>
                        )}
                      </td>

                      <td>
                        <div className="flex flex-wrap items-center gap-1">
                          {order.items.slice(0, 2).map((item) => (
                            <span
                              key={item._id}
                              className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full"
                            >
                              {item.productName} x{item.quantity}
                            </span>
                          ))}
                          {hiddenItems.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              title={hiddenItems
                                .map((i) => `${i.productName} x${i.quantity}`)
                                .join(", ")}
                              className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 cursor-pointer"
                            >
                              +{hiddenItems.length} món
                            </button>
                          )}
                        </div>
                      </td>

                      <td>
                        <div className="font-semibold text-slate-800">
                          {(order.totalAmount || 0).toLocaleString("vi-VN")}đ
                        </div>
                        {(order.totalDeposit || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `${ADMIN_ROUTES.rentals}?q=${encodeURIComponent(order.orderNumber)}`,
                              )
                            }
                            title="Bấm để mở trang Thuê thiết bị xử lý trả đồ"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 hover:text-amber-800 hover:underline cursor-pointer"
                          >
                            <Wrench size={10} /> Gồm cọc:{" "}
                            {order.totalDeposit.toLocaleString("vi-VN")}đ
                          </button>
                        )}
                      </td>

                      <td>
                        <span
                          className={statusMap[order.status]?.cls || "badge"}
                        >
                          {statusMap[order.status]?.text || order.status}
                        </span>
                        {order.status === "paid" && order.paymentMethod && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {PAYMENT_METHOD_LABELS[order.paymentMethod] ||
                              order.paymentMethod}
                          </div>
                        )}
                      </td>

                      <td className="text-xs text-slate-500 whitespace-nowrap">
                        {new Date(order.createdAt).toLocaleString("vi-VN")}
                      </td>

                      <td>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedOrder(order)}
                            title="Xem chi tiết đơn"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            <Eye size={14} />
                          </button>

                          {order.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayingOrder(order);
                                  setPayModalMethod("cash");
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                              >
                                <Banknote size={13} /> Thu tiền
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancelOrder(order)}
                                disabled={actionLoading}
                                title="Hủy đơn và hoàn kho"
                                className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer disabled:opacity-50"
                              >
                                <Ban size={14} />
                              </button>
                            </>
                          )}

                          {order.status === "paid" && (
                            <button
                              type="button"
                              onClick={() => handlePrintBill(order)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
                            >
                              <Printer size={13} /> In bill
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ===== MODAL CHI TIẾT ĐƠN HÀNG ===== */}
      {selectedOrder && (
        <div
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-extrabold text-slate-800 m-0">
                    {selectedOrder.orderNumber}
                  </h3>
                  <span
                    className={
                      statusMap[selectedOrder.status]?.cls || "badge"
                    }
                  >
                    {statusMap[selectedOrder.status]?.text ||
                      selectedOrder.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 mb-0">
                  Tạo lúc:{" "}
                  {new Date(selectedOrder.createdAt).toLocaleString("vi-VN")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* Thông tin khách & nguồn đơn */}
            <div className="mt-4 bg-slate-50 rounded-xl p-3.5 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">Khách hàng:</span>
                <span className="font-semibold text-slate-800">
                  {selectedOrder.createdBy?.name ||
                    selectedOrder.createdByName ||
                    "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Nguồn đơn:</span>
                <span className="font-semibold text-slate-800">
                  {selectedOrder.orderType === "booking" ||
                  selectedOrder.booking
                    ? `🏸 Kèm đặt sân (${selectedOrder.booking?.court?.name || "Đặt sân"})`
                    : "🏪 Mua tại quầy (POS)"}
                </span>
              </div>
              {selectedOrder.booking && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Lịch sân:</span>
                  <span className="font-semibold text-emerald-700">
                    {selectedOrder.booking.date} ·{" "}
                    {selectedOrder.booking.startTime}–
                    {selectedOrder.booking.endTime}
                  </span>
                </div>
              )}
              {getBookingCode(selectedOrder.booking) && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Mã check-in:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const code = getBookingCode(selectedOrder.booking);
                      setSelectedOrder(null);
                      navigate(
                        `${ADMIN_ROUTES.bookings}?q=${encodeURIComponent(code)}`,
                      );
                    }}
                    className="font-mono font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    {getBookingCode(selectedOrder.booking)} →
                  </button>
                </div>
              )}
              {selectedOrder.status === "paid" && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Thanh toán:</span>
                  <span className="font-semibold text-slate-800">
                    {PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod] ||
                      selectedOrder.paymentMethod ||
                      "Tiền mặt"}
                    {selectedOrder.paidAt
                      ? ` · ${new Date(selectedOrder.paidAt).toLocaleString("vi-VN")}`
                      : ""}
                  </span>
                </div>
              )}
              {selectedOrder.note && (
                <div className="flex justify-between gap-4 pt-1 border-t border-slate-200/70">
                  <span className="text-slate-500 shrink-0">Ghi chú:</span>
                  <span className="text-slate-700 text-right">
                    {selectedOrder.note}
                  </span>
                </div>
              )}
            </div>

            {/* Danh sách toàn bộ sản phẩm */}
            <div className="mt-4">
              <div className="text-xs font-bold uppercase text-slate-500 mb-2">
                Danh sách sản phẩm ({selectedOrder.items?.length || 0} món)
              </div>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                {(selectedOrder.items || []).map((item) => {
                  const lineSub =
                    item.subtotal ??
                    (item.unitPrice || 0) * (item.quantity || 1);
                  const lineDep =
                    (item.depositPerItem || 0) * (item.quantity || 1);
                  return (
                    <div
                      key={item._id}
                      className="p-3 flex items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <div className="font-semibold text-slate-800">
                          {item.productName}{" "}
                          <span className="text-emerald-700">
                            x{item.quantity}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500">
                          Đơn giá:{" "}
                          {(item.unitPrice || 0).toLocaleString("vi-VN")}đ
                          {lineDep > 0 && (
                            <span className="text-amber-600 font-semibold ml-2">
                              + Cọc: {lineDep.toLocaleString("vi-VN")}đ
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="font-bold text-slate-800 whitespace-nowrap">
                        {lineSub.toLocaleString("vi-VN")}đ
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tổng tiền */}
            <div className="mt-4 pt-3 border-t border-slate-200 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Tiền hàng:</span>
                <span>
                  {(selectedOrder.subtotalAmount || 0).toLocaleString("vi-VN")}đ
                </span>
              </div>
              {(selectedOrder.totalDeposit || 0) > 0 && (
                <div className="flex justify-between text-amber-600 font-semibold">
                  <span>Tiền cọc thiết bị:</span>
                  <span>
                    {selectedOrder.totalDeposit.toLocaleString("vi-VN")}đ
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-1">
                <span>Tổng cộng:</span>
                <span className="text-emerald-700">
                  {(selectedOrder.totalAmount || 0).toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>

            {/* Nút hành động trong Modal */}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {(selectedOrder.totalDeposit || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const orderNum = selectedOrder.orderNumber;
                    setSelectedOrder(null);
                    navigate(
                      `${ADMIN_ROUTES.rentals}?q=${encodeURIComponent(orderNum)}`,
                    );
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                >
                  <Wrench size={14} /> Theo dõi thuê đồ
                </button>
              )}

              {selectedOrder.status === "pending" && (
                <>
                  <button
                    type="button"
                    onClick={() => handleCancelOrder(selectedOrder)}
                    disabled={actionLoading}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-sm font-bold cursor-pointer"
                  >
                    <Ban size={15} /> Hủy đơn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayingOrder(selectedOrder);
                      setPayModalMethod("cash");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
                  >
                    <Banknote size={15} /> Thu tiền ngay
                  </button>
                </>
              )}

              {selectedOrder.status === "paid" && (
                <button
                  type="button"
                  onClick={() => handlePrintBill(selectedOrder)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
                >
                  <Printer size={15} /> In bill (K80)
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== MODAL THU TIỀN ĐƠN CHỜ TT ===== */}
      {payingOrder && (
        <div
          className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4"
          onClick={() => setPayingOrder(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-extrabold text-slate-800 m-0">
                Xác nhận thu tiền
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
                <span className="text-slate-500">Số tiền thu:</span>
                <span className="font-extrabold text-emerald-700 text-base">
                  {(payingOrder.totalAmount || 0).toLocaleString("vi-VN")}đ
                </span>
              </div>
              {(payingOrder.totalDeposit || 0) > 0 && (
                <div className="text-xs text-amber-600 font-semibold">
                  (Đã bao gồm{" "}
                  {payingOrder.totalDeposit.toLocaleString("vi-VN")}đ tiền cọc
                  thiết bị)
                </div>
              )}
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
                  onClick={() => setPayModalMethod(m.key)}
                  className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl border-2 text-xs font-bold cursor-pointer transition ${
                    payModalMethod === m.key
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
                onClick={handleConfirmPayOrder}
                disabled={actionLoading}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                {actionLoading ? "Đang xử lý..." : "Xác nhận thu"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}