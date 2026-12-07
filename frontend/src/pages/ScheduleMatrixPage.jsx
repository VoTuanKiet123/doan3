import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Wrench,
  Clock,
  ArrowRight,
  X,
  Grid,
} from "lucide-react";

// 33 mốc giờ -> 32 ô nửa tiếng (06:00 -> 22:00)
const SLOT_POINTS = [
  "06:00", "06:30", "07:00", "07:30", "08:00", "08:30",
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "12:00", "12:30", "13:00", "13:30", "14:00", "14:30",
  "15:00", "15:30", "16:00", "16:30", "17:00", "17:30",
  "18:00", "18:30", "19:00", "19:30", "20:00", "20:30",
  "21:00", "21:30", "22:00",
];

const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
};

const getTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const addDays = (dateStr, delta) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + delta);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export default function ScheduleMatrixPage() {
  const navigate = useNavigate();
  const today = getTodayStr();

  const [date, setDate] = useState(today);
  const [typeFilter, setTypeFilter] = useState("all");
  const [courts, setCourts] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [suspendedIds, setSuspendedIds] = useState([]);
  const [activeMaintenances, setActiveMaintenances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selection, setSelection] = useState(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [courtsRes, bookingsRes, maintRes] = await Promise.all([
        api.get("/courts"),
        api.get("/bookings"),
        api.get("/maintenance/active-courts").catch(() => ({ data: {} })),
      ]);

      const courtList =
        courtsRes.data.courts ||
        courtsRes.data.data ||
        (Array.isArray(courtsRes.data) ? courtsRes.data : []);
      const bookingList =
        bookingsRes.data.bookings || bookingsRes.data.data || [];

      setCourts(courtList);
      setBookings(bookingList);
      setSuspendedIds((maintRes.data?.suspendedCourts || []).map(String));
      setActiveMaintenances(maintRes.data?.activeMaintenances || []);
    } catch {
      toast.error("Không thể tải dữ liệu lưới lịch sân");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    setSelection(null);
  }, [date]);

  const filteredCourts = useMemo(() => {
    if (typeFilter === "all") return courts;
    return courts.filter((c) => {
      const cType =
        c.type ||
        (c.pricePerHour >= 70000 ? "A" : c.pricePerHour >= 50000 ? "B" : "C");
      return cType === typeFilter;
    });
  }, [courts, typeFilter]);

  const getCellState = (court, slotIdx) => {
    const cId = String(court._id);
    const slotStart = toMinutes(SLOT_POINTS[slotIdx]);
    const slotEnd = toMinutes(SLOT_POINTS[slotIdx + 1]);

    if (court.status === "maintenance" || suspendedIds.includes(cId)) {
      return {
        status: "maintenance",
        title: "Sân đang bảo trì / tạm ngưng",
      };
    }

    const maint = activeMaintenances.find((m) => {
      const mCourtId = String(m.court?._id || m.court);
      if (mCourtId !== cId) return false;
      if (m.startDate > date || m.endDate < date) return false;
      return slotStart < toMinutes(m.endTime) && slotEnd > toMinutes(m.startTime);
    });
    if (maint) {
      return {
        status: "maintenance",
        title: `Bảo trì (${maint.startTime}–${maint.endTime})`,
      };
    }

    const booking = bookings.find((b) => {
      const bCourtId = String(b.court?._id || b.court);
      if (bCourtId !== cId || b.date !== date || b.status === "cancelled") {
        return false;
      }
      return slotStart < toMinutes(b.endTime) && slotEnd > toMinutes(b.startTime);
    });
    if (booking) {
      return {
        status: booking.status === "pending" ? "pending" : "confirmed",
        title:
          booking.status === "pending"
            ? `Đang giữ chỗ (${booking.startTime}–${booking.endTime})`
            : `Đã đặt (${booking.startTime}–${booking.endTime})`,
      };
    }

    if (date < today) {
      return { status: "past", title: "Đã qua thời gian đặt" };
    }
    if (date === today) {
      const now = new Date();
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (slotStart <= nowMin) {
        return { status: "past", title: "Đã qua khung giờ" };
      }
    }

    return { status: "available", title: "Còn trống — Bấm để chọn" };
  };

  const handleCellClick = (court, slotIdx) => {
    const state = getCellState(court, slotIdx);
    if (state.status !== "available") return;

    if (
      !selection ||
      selection.court._id !== court._id ||
      slotIdx < selection.startIdx
    ) {
      setSelection({ court, startIdx: slotIdx, endIdx: slotIdx });
      return;
    }

    if (selection.startIdx === slotIdx && selection.endIdx === slotIdx) {
      setSelection(null);
      return;
    }

    for (let i = selection.startIdx; i <= slotIdx; i++) {
      if (getCellState(court, i).status !== "available") {
        toast.error("Khoảng giờ chọn bị vướng lịch đã đặt hoặc bảo trì!");
        setSelection({ court, startIdx: slotIdx, endIdx: slotIdx });
        return;
      }
    }
    setSelection({ court, startIdx: selection.startIdx, endIdx: slotIdx });
  };

  const handleProceedToBooking = () => {
    if (!selection) return;
    const startTime = SLOT_POINTS[selection.startIdx];
    const endTime = SLOT_POINTS[selection.endIdx + 1];
    navigate(
      `/book/${selection.court._id}?date=${date}&startTime=${startTime}&endTime=${endTime}`,
    );
  };

  const selectedDuration = selection
    ? (selection.endIdx - selection.startIdx + 1) * 0.5
    : 0;
  const estimatedPrice = selection
    ? selectedDuration * (selection.court.pricePerHour || 0)
    : 0;

  return (
    <div className="animate-fadeIn has-bottom-nav pb-24">
      {/* Banner tràn viền đồng bộ với toàn bộ website */}
      <div
        style={{
          background:
            "linear-gradient(135deg, #0D9D57 0%, #1aaf64 55%, #0a7a42 100%)",
          padding: "28px 16px 52px",
        }}
      >
        <div className="max-w-[1520px] mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Grid size={22} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-extrabold leading-tight">
                Lịch Trống Tổng Quan Theo Ngày
              </h1>
              <p className="text-xs md:text-sm text-emerald-50/90 mt-0.5">
                Bấm 1 ô để đặt 30 phút, hoặc bấm tiếp ô sau cùng hàng để chọn
                nhiều giờ liên tiếp
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDate(addDays(date, -1))}
              disabled={date <= today}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-40 cursor-pointer"
              title="Ngày trước"
            >
              <ChevronLeft size={18} />
            </button>

            <input
              type="date"
              min={today}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-white text-slate-800 rounded-xl px-3.5 py-2 font-bold text-sm shadow-sm outline-none cursor-pointer"
            />

            <button
              type="button"
              onClick={() => setDate(addDays(date, 1))}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              title="Ngày sau"
            >
              <ChevronRight size={18} />
            </button>

            <button
              type="button"
              onClick={() => setDate(today)}
              className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
            >
              Hôm nay
            </button>

            <button
              type="button"
              onClick={fetchData}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
              title="Làm mới dữ liệu"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            </button>
          </div>
        </div>
      </div>

      {/* Nội dung xếp chồng nhẹ lên banner giống Lịch Của Tôi */}
      <div className="max-w-[1520px] mx-auto px-4 -mt-7">
        {/* Bộ lọc loại sân + Chú thích màu */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "all", label: "Tất cả sân" },
              { id: "A", label: "Sân A (VIP)" },
              { id: "B", label: "Sân B (Tiêu chuẩn)" },
              { id: "C", label: "Sân C (Tiết kiệm)" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  typeFilter === tab.id
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300" />
              Trống
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-emerald-600" />
              Đang chọn
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-amber-200 border border-amber-400" />
              Chờ thanh toán
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-rose-200 border border-rose-400" />
              Đã đặt
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded bg-slate-200 border border-slate-300" />
              Bảo trì / Quá giờ
            </span>
          </div>
        </div>

        {/* Bảng lưới Matrix Sân x Khung giờ */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 text-center text-sm text-slate-400">
              Đang tải lịch sân...
            </div>
          ) : filteredCourts.length === 0 ? (
            <div className="py-20 text-center text-sm text-slate-400">
              Không có sân nào phù hợp bộ lọc.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse min-w-[1360px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="sticky left-0 z-20 bg-slate-50 text-left px-4 py-3 text-xs font-extrabold text-slate-700 border-r border-slate-200 min-w-[160px]">
                      Sân / Khung giờ
                    </th>
                    {SLOT_POINTS.slice(0, -1).map((slot, idx) => (
                      <th
                        key={slot}
                        className="px-0.5 py-2.5 text-[10px] font-bold text-slate-600 border-r border-slate-200/80 text-center min-w-[37px]"
                      >
                        <div>{slot}</div>
                        <div className="text-[9px] font-normal text-slate-400">
                          {SLOT_POINTS[idx + 1]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {filteredCourts.map((court) => (
                    <tr
                      key={court._id}
                      className="border-b border-slate-200/70 hover:bg-slate-50/40"
                    >
                      <td className="sticky left-0 z-10 bg-white px-4 py-3 border-r border-slate-200 shadow-[2px_0_6px_rgba(0,0,0,0.03)]">
                        <div className="font-extrabold text-sm text-slate-800 truncate">
                          {court.name}
                        </div>
                        <div className="text-[11px] text-emerald-700 font-bold">
                          {court.pricePerHour?.toLocaleString("vi-VN")}đ/giờ
                        </div>
                      </td>

                      {SLOT_POINTS.slice(0, -1).map((slot, idx) => {
                        const cell = getCellState(court, idx);
                        const isSelected =
                          selection &&
                          selection.court._id === court._id &&
                          idx >= selection.startIdx &&
                          idx <= selection.endIdx;

                        let cellCls =
                          "bg-white hover:bg-emerald-50 cursor-pointer";
                        if (isSelected) {
                          cellCls =
                            "bg-emerald-600 text-white cursor-pointer shadow-inner";
                        } else if (cell.status === "confirmed") {
                          cellCls =
                            "bg-rose-100 text-rose-500 cursor-not-allowed";
                        } else if (cell.status === "pending") {
                          cellCls =
                            "bg-amber-100 text-amber-600 cursor-not-allowed";
                        } else if (cell.status === "maintenance") {
                          cellCls =
                            "bg-slate-200 text-slate-500 cursor-not-allowed";
                        } else if (cell.status === "past") {
                          cellCls =
                            "bg-slate-100/90 text-slate-300 cursor-not-allowed";
                        }

                        return (
                          <td
                            key={slot}
                            onClick={() => handleCellClick(court, idx)}
                            title={`${court.name} · ${slot}–${SLOT_POINTS[idx + 1]} · ${cell.title}`}
                            className={`h-12 border-r border-slate-200/70 text-center text-[10px] font-bold transition-colors select-none ${cellCls}`}
                          >
                            {isSelected ? (
                              "✓"
                            ) : cell.status === "maintenance" ? (
                              <Wrench size={12} className="mx-auto" />
                            ) : cell.status === "confirmed" ? (
                              "Đặt"
                            ) : cell.status === "pending" ? (
                              "Giữ"
                            ) : (
                              ""
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Thanh xác nhận nổi phía dưới khi đã chọn khung giờ */}
      {selection && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl bg-slate-900 text-white rounded-2xl px-5 py-3.5 shadow-2xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border border-slate-700 animate-fadeIn">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
            <div>
              <div className="font-extrabold text-sm">
                {selection.court.name} · {date}
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                Khung giờ:{" "}
                <span className="font-bold text-emerald-400">
                  {SLOT_POINTS[selection.startIdx]} –{" "}
                  {SLOT_POINTS[selection.endIdx + 1]}
                </span>{" "}
                ({selectedDuration}h) · Tạm tính:{" "}
                <span className="font-bold text-amber-400">
                  {estimatedPrice.toLocaleString("vi-VN")}đ
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              onClick={() => setSelection(null)}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 cursor-pointer"
              title="Bỏ chọn"
            >
              <X size={16} />
            </button>
            <button
              type="button"
              onClick={handleProceedToBooking}
              className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              Đặt sân ngay <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}