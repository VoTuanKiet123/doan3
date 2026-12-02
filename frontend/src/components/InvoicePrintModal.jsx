import { useEffect, useState } from "react";
import api from "../services/api";
import { Printer, X } from "lucide-react";

const PAYMENT_METHOD_LABELS = {
  cash: "Tiền mặt",
  transfer: "Chuyển khoản",
};

const RENTAL_STATUS_LABELS = {
  in_use: "Đang thuê",
  returned_good: "Đã trả - Tốt",
  returned_damaged: "Đã trả - Hư hỏng",
  lost: "Mất đồ",
};

export default function InvoicePrintModal({ booking, onClose }) {
  const [serviceOrders, setServiceOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!booking?._id) return;
    let active = true;
    setLoading(true);

    const fetchLinkedOrders = async () => {
      try {
        const res = await api.get("/service-orders/admin/all", {
          params: { booking: booking._id },
        });
        return res.data.data || [];
      } catch {
        const res = await api.get("/service-orders", {
          params: { booking: booking._id },
        });
        return res.data.data || res.data.orders || [];
      }
    };

    fetchLinkedOrders()
      .then((list) => {
        if (!active) return;
        const matched = list.filter(
          (o) =>
            o.status !== "cancelled" &&
            String(o.booking?._id || o.booking || o.bookingId) ===
              String(booking._id),
        );
        setServiceOrders(matched);
      })
      .catch(() => {
        if (active) setServiceOrders([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [booking]);

  if (!booking) return null;

  const courtFee = Number(booking.totalPrice || 0);
  const discountAmount = Number(booking.discountAmount || 0);
  const originalCourtFee =
    discountAmount > 0
      ? Number(booking.originalPrice || courtFee + discountAmount)
      : courtFee;
  const isCourtPaid =
    booking.paymentStatus === "paid" || booking.status === "confirmed";

  // Chuẩn hóa từng đơn dịch vụ đi kèm (gồm cả trạng thái trả đồ, phí hư hỏng và hoàn cọc)
  const normalizedOrders = serviceOrders.map((o) => {
    const items = (o.items || []).map((it) => {
      const qty = Number(it.quantity || 1);
      const price = Number(it.unitPrice ?? it.price ?? it.product?.price ?? 0);
      const deposit = Number(
        it.depositPerItem ??
          it.depositAmount ??
          it.product?.depositAmount ??
          0,
      );
      return {
        name: it.product?.name || it.productName || "Dịch vụ",
        qty,
        price,
        deposit,
        lineSubtotal: price * qty,
        lineDeposit: deposit * qty,
        rentalStatus: it.rentalStatus || null,
        rentalDamageFee: Number(it.rentalDamageFee || 0),
        rentalNote: it.rentalNote || "",
      };
    });

    const subtotal = items.reduce((s, i) => s + i.lineSubtotal, 0);
    const deposit = items.reduce((s, i) => s + i.lineDeposit, 0);
    const refundAmount = Number(o.refundAmount || 0);
    const damageFeeTotal = Number(o.damageFeeTotal || 0);
    const isPaid = o.status === "paid";

    return {
      _id: o._id,
      orderNumber: o.orderNumber || "Dịch vụ",
      isPaid,
      paymentMethod: o.paymentMethod,
      items,
      subtotal,
      deposit,
      refundAmount,
      damageFeeTotal,
      total: subtotal + deposit,
    };
  });

  const serviceFee = normalizedOrders.reduce((s, o) => s + o.subtotal, 0);
  const depositFee = normalizedOrders.reduce((s, o) => s + o.deposit, 0);
  const totalRefundedDeposit = normalizedOrders.reduce(
    (s, o) => s + o.refundAmount,
    0,
  );
  const totalDamageFee = normalizedOrders.reduce(
    (s, o) => s + o.damageFeeTotal,
    0,
  );
  const paidServiceTotal = normalizedOrders
    .filter((o) => o.isPaid)
    .reduce((s, o) => s + o.total, 0);

  const grandTotal = courtFee + serviceFee + depositFee;
  const totalPaid = (isCourtPaid ? courtFee : 0) + paidServiceTotal;
  const remainingDue = Math.max(0, grandTotal - totalPaid);
  const netCustomerSpent = Math.max(0, grandTotal - totalRefundedDeposit);

  const code =
    booking.checkInCode ||
    `BHUB-${String(booking._id).slice(-6).toUpperCase()}`;

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=420,height=720");
    if (!win) return;

    const courtStatusText = isCourtPaid ? "Đã thanh toán" : "Chưa thanh toán";

    const courtRows =
      discountAmount > 0
        ? `
        <tr>
          <td>Tiền thuê sân (giá gốc)</td>
          <td style="text-align:right">${originalCourtFee.toLocaleString("vi-VN")}đ</td>
        </tr>
        <tr>
          <td>Ưu đãi hạng ${booking.loyaltyTierApplied || "thành viên"} (-${booking.discountPercent || 0}%)</td>
          <td style="text-align:right">-${discountAmount.toLocaleString("vi-VN")}đ</td>
        </tr>
        <tr>
          <td>
            <strong>Tiền sân sau giảm</strong>
            <div style="font-size:10px; color:#555;">${courtStatusText}</div>
          </td>
          <td style="text-align:right"><strong>${courtFee.toLocaleString("vi-VN")}đ</strong></td>
        </tr>`
        : `
        <tr>
          <td>
            <strong>Tiền thuê sân</strong>
            <div style="font-size:10px; color:#555;">${courtStatusText}</div>
          </td>
          <td style="text-align:right"><strong>${courtFee.toLocaleString("vi-VN")}đ</strong></td>
        </tr>`;

    const serviceSections = normalizedOrders
      .map((o) => {
        const pmText = o.paymentMethod
          ? ` (${PAYMENT_METHOD_LABELS[o.paymentMethod] || o.paymentMethod})`
          : "";
        const stLabel = o.isPaid
          ? `Đã TT tại quầy${pmText}`
          : "Chưa TT — thu tại quầy";

        const rows = o.items
          .map((it) => {
            const rentalStatusText = it.rentalStatus
              ? RENTAL_STATUS_LABELS[it.rentalStatus] || it.rentalStatus
              : "";
            const damageLine =
              it.rentalStatus === "returned_damaged"
                ? `<div style="font-size:10px; color:#b91c1c;">${rentalStatusText}${it.rentalNote ? ` (${it.rentalNote})` : ""} · Phí: ${it.rentalDamageFee.toLocaleString("vi-VN")}đ</div>`
                : it.rentalStatus === "lost"
                  ? `<div style="font-size:10px; color:#b91c1c;">${rentalStatusText}${it.rentalNote ? ` (${it.rentalNote})` : ""} · Trừ hết cọc</div>`
                  : it.rentalStatus === "returned_good"
                    ? `<div style="font-size:10px; color:#047857;">${rentalStatusText} (Hoàn đủ cọc)</div>`
                    : "";

            return `
          <tr>
            <td>
              ${it.name} x${it.qty}
              ${it.lineDeposit > 0 ? `<div style="font-size:10px; color:#555;">+ Cọc thiết bị: ${it.lineDeposit.toLocaleString("vi-VN")}đ</div>` : ""}
              ${damageLine}
            </td>
            <td style="text-align:right; white-space:nowrap;">${it.lineSubtotal.toLocaleString("vi-VN")}đ</td>
          </tr>`;
          })
          .join("");

        return `
          <tr>
            <td colspan="2" style="padding-top:8px; font-size:11px; color:#333;">
              <strong>Đơn ${o.orderNumber}</strong> · ${stLabel}
            </td>
          </tr>
          ${rows}
        `;
      })
      .join("");

    win.document.write(`
      <!doctype html>
      <html lang="vi">
      <head>
        <meta charset="utf-8" />
        <title>Hóa đơn tổng hợp ${code}</title>
        <style>
          @page { size: 80mm auto; margin: 4mm; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            color: #111;
            margin: 0 auto;
            padding: 8px;
            width: 72mm;
            font-size: 12px;
            line-height: 1.45;
          }
          .center { text-align: center; }
          .line { border-top: 1px dashed #999; margin: 8px 0; }
          table { width: 100%; border-collapse: collapse; }
          td { padding: 3px 0; vertical-align: top; }
          .total { font-size: 13px; font-weight: 800; }
          .due { font-size: 15px; font-weight: 800; }
        </style>
      </head>
      <body>
        <div class="center">
          <div style="font-size:17px; font-weight:800; letter-spacing:0.5px;">BADMINTONHUB</div>
          <div style="font-size:11px; color:#555;">HÓA ĐƠN TỔNG HỢP (SÂN + DỊCH VỤ)</div>
          <div style="font-size:11px; margin-top:4px;">Mã vé: <strong>${code}</strong></div>
          <div style="font-size:11px; color:#555;">Ngày in: ${new Date().toLocaleString("vi-VN")}</div>
        </div>
        <div class="line"></div>
        <table>
          <tr><td>Khách hàng:</td><td style="text-align:right"><strong>${booking.user?.name || "Khách lẻ"}</strong></td></tr>
          <tr><td>Sân:</td><td style="text-align:right"><strong>${booking.court?.name || "Sân cầu lông"}</strong></td></tr>
          <tr><td>Lịch chơi:</td><td style="text-align:right">${booking.date} (${booking.startTime}–${booking.endTime})</td></tr>
        </table>
        <div class="line"></div>
        <table>
          ${courtRows}
          ${serviceSections}
          ${
            depositFee > 0
              ? `<tr>
                  <td style="padding-top:6px;"><strong>Tổng cọc thiết bị đã thu</strong></td>
                  <td style="padding-top:6px; text-align:right"><strong>${depositFee.toLocaleString("vi-VN")}đ</strong></td>
                </tr>`
              : ""
          }
        </table>
        <div class="line"></div>
        <table>
          <tr class="total">
            <td>TỔNG GIÁ TRỊ (GỒM CỌC)</td>
            <td style="text-align:right">${grandTotal.toLocaleString("vi-VN")}đ</td>
          </tr>
          <tr>
            <td>Đã thanh toán</td>
            <td style="text-align:right">-${totalPaid.toLocaleString("vi-VN")}đ</td>
          </tr>
          ${
            totalDamageFee > 0
              ? `<tr>
                  <td>Phí hư hỏng / mất (trừ cọc)</td>
                  <td style="text-align:right">${totalDamageFee.toLocaleString("vi-VN")}đ</td>
                </tr>`
              : ""
          }
          ${
            totalRefundedDeposit > 0
              ? `<tr>
                  <td>Đã hoàn cọc cho khách</td>
                  <td style="text-align:right">-${totalRefundedDeposit.toLocaleString("vi-VN")}đ</td>
                </tr>
                <tr class="total">
                  <td>THỰC CHI SAU HOÀN CỌC</td>
                  <td style="text-align:right">${netCustomerSpent.toLocaleString("vi-VN")}đ</td>
                </tr>`
              : ""
          }
          <tr class="due">
            <td>CÒN PHẢI THU</td>
            <td style="text-align:right">${remainingDue.toLocaleString("vi-VN")}đ</td>
          </tr>
        </table>
        <div class="line"></div>
        <div class="center" style="font-size:11px; color:#555; margin-top:6px;">
          Cảm ơn quý khách đã sử dụng dịch vụ!<br/>Hẹn gặp lại tại BadmintonHub
        </div>
        <script>
          window.onload = function() { window.focus(); window.print(); };
        </script>
      </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl w-full max-w-md p-5 shadow-2xl max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="font-extrabold text-base text-slate-800">
            Xem trước Hóa đơn gộp ({code})
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Khách hàng</span>
            <span className="font-bold text-slate-800">
              {booking.user?.name || "Khách lẻ"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Sân &amp; giờ</span>
            <span className="font-bold text-slate-800">
              {booking.court?.name} · {booking.date} ({booking.startTime}–
              {booking.endTime})
            </span>
          </div>

          {/* Phần 1: Tiền sân */}
          <div className="border-t border-dashed border-slate-200 pt-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-slate-500">
                1. Tiền thuê sân
              </span>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isCourtPaid
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700"
                }`}
              >
                {isCourtPaid ? "Đã thanh toán" : "Chưa thanh toán"}
              </span>
            </div>

            {discountAmount > 0 ? (
              <>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Tiền thuê sân (giá gốc)</span>
                  <span>{originalCourtFee.toLocaleString("vi-VN")}đ</span>
                </div>
                <div className="flex justify-between text-xs text-amber-700 font-semibold">
                  <span>
                    Ưu đãi hạng {booking.loyaltyTierApplied || "thành viên"} (-
                    {booking.discountPercent || 0}%)
                  </span>
                  <span>-{discountAmount.toLocaleString("vi-VN")}đ</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Tiền sân sau giảm</span>
                  <span className="font-bold">
                    {courtFee.toLocaleString("vi-VN")}đ
                  </span>
                </div>
              </>
            ) : (
              <div className="flex justify-between">
                <span className="text-slate-600">Tiền thuê sân</span>
                <span className="font-bold">
                  {courtFee.toLocaleString("vi-VN")}đ
                </span>
              </div>
            )}
          </div>

          {/* Phần 2: Dịch vụ đi kèm */}
          <div className="border-t border-dashed border-slate-200 pt-2.5 space-y-2">
            <div className="text-xs font-bold uppercase text-slate-500">
              2. Dịch vụ &amp; thuê thiết bị đi kèm
            </div>

            {loading ? (
              <div className="text-xs text-slate-400">
                Đang tải dịch vụ đi kèm...
              </div>
            ) : normalizedOrders.length === 0 ? (
              <div className="text-xs text-slate-400">
                Không có dịch vụ đi kèm
              </div>
            ) : (
              normalizedOrders.map((o) => (
                <div
                  key={o._id}
                  className="bg-slate-50 rounded-xl p-2.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-200/70">
                    <span className="font-mono text-xs font-bold text-slate-700">
                      {o.orderNumber}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        o.isPaid
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-amber-100 text-amber-700"
                      }`}
                    >
                      {o.isPaid
                        ? `Đã TT tại quầy${
                            o.paymentMethod
                              ? ` · ${PAYMENT_METHOD_LABELS[o.paymentMethod] || o.paymentMethod}`
                              : ""
                          }`
                        : "Chưa TT — thu tại quầy"}
                    </span>
                  </div>

                  {o.items.map((it, idx) => (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600">
                          {it.name} x{it.qty}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {it.lineSubtotal.toLocaleString("vi-VN")}đ
                        </span>
                      </div>
                      {it.rentalStatus && (
                        <div
                          className={`text-[11px] font-medium ${
                            it.rentalStatus === "returned_damaged" ||
                            it.rentalStatus === "lost"
                              ? "text-red-600"
                              : it.rentalStatus === "returned_good"
                                ? "text-emerald-700"
                                : "text-amber-700"
                          }`}
                        >
                          • {RENTAL_STATUS_LABELS[it.rentalStatus] || it.rentalStatus}
                          {it.rentalNote ? ` (${it.rentalNote})` : ""}
                          {it.rentalStatus === "returned_damaged" &&
                          it.rentalDamageFee > 0
                            ? ` · Phí: ${it.rentalDamageFee.toLocaleString("vi-VN")}đ`
                            : ""}
                        </div>
                      )}
                    </div>
                  ))}

                  {o.deposit > 0 && (
                    <div className="flex justify-between text-xs text-amber-700 font-semibold pt-0.5">
                      <span>Tiền cọc thiết bị</span>
                      <span>{o.deposit.toLocaleString("vi-VN")}đ</span>
                    </div>
                  )}

                  {o.damageFeeTotal > 0 && (
                    <div className="flex justify-between text-xs text-red-600 font-semibold">
                      <span>Phí hư hỏng / mất (trừ cọc)</span>
                      <span>{o.damageFeeTotal.toLocaleString("vi-VN")}đ</span>
                    </div>
                  )}

                  {o.refundAmount > 0 && (
                    <div className="flex justify-between text-xs text-emerald-700 font-semibold">
                      <span>Đã hoàn cọc cho khách</span>
                      <span>-{o.refundAmount.toLocaleString("vi-VN")}đ</span>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Tổng hợp & Còn phải thu */}
          <div className="border-t border-slate-200 pt-3 space-y-1.5">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Tổng giá trị (gồm cọc)</span>
              <span className="font-bold text-slate-800">
                {grandTotal.toLocaleString("vi-VN")}đ
              </span>
            </div>
            <div className="flex justify-between text-sm text-emerald-700">
              <span>Đã thanh toán</span>
              <span className="font-bold">
                {totalPaid.toLocaleString("vi-VN")}đ
              </span>
            </div>
            {totalDamageFee > 0 && (
              <div className="flex justify-between text-sm text-red-600">
                <span>Phí hư hỏng / mất (đã trừ cọc)</span>
                <span className="font-bold">
                  {totalDamageFee.toLocaleString("vi-VN")}đ
                </span>
              </div>
            )}
            {totalRefundedDeposit > 0 && (
              <>
                <div className="flex justify-between text-sm text-emerald-700">
                  <span>Đã hoàn cọc thiết bị</span>
                  <span className="font-bold">
                    -{totalRefundedDeposit.toLocaleString("vi-VN")}đ
                  </span>
                </div>
                <div className="flex justify-between text-sm text-slate-800 font-bold pt-1 border-t border-dashed border-slate-200">
                  <span>Thực chi của khách (sau hoàn cọc)</span>
                  <span>{netCustomerSpent.toLocaleString("vi-VN")}đ</span>
                </div>
              </>
            )}
            <div className="flex justify-between items-baseline pt-1 border-t border-slate-100">
              <span className="font-extrabold text-slate-800">
                Còn phải thu tại quầy
              </span>
              <span
                className={`text-xl font-black ${
                  remainingDue > 0 ? "text-amber-600" : "text-emerald-700"
                }`}
              >
                {remainingDue.toLocaleString("vi-VN")}đ
              </span>
            </div>
          </div>
        </div>

        <div className="flex gap-2 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-slate-200 font-bold text-xs text-slate-600 cursor-pointer"
          >
            Đóng
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer size={15} /> In hóa đơn
          </button>
        </div>
      </div>
    </div>
  );
}