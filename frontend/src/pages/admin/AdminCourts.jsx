import { useEffect, useState, useRef } from "react";
import api from "../../services/api";
import toast from "react-hot-toast";
import {
  Pencil,
  Trash2,
  PlusCircle,
  Volleyball,
  Image,
  X,
  Upload,
  Link,
} from "lucide-react";

const DEFAULT_SERVICES = {
  A: [
    "Thảm Taraflex cao cấp thi đấu",
    "Đèn LED 800-1000 Lux chống lóa",
    "Điều hòa / Quạt mát công suất lớn",
    "Nước uống đóng chai miễn phí",
    "Wifi tốc độ cao miễn phí",
    "Dịch vụ lau thảm & Tủ đồ khóa từ",
  ],
  B: [
    "Thảm cao su tiêu chuẩn BWF",
    "Đèn LED 600 Lux chống lóa",
    "Quạt mát công suất lớn & Ghế chờ",
    "Wifi miễn phí",
    "Nước giải khát bán kèm",
  ],
  C: [
    "Sàn acrylic / thảm cao su cơ bản",
    "Hệ thống đèn chiếu sáng tiêu chuẩn",
    "Quạt xoay & Ghế ngồi nghỉ",
    "Cây nước uống miễn phí tự phục vụ",
  ],
};

const DEFAULT_PRICES = { A: 70000, B: 50000, C: 30000 };

const emptyForm = {
  name: "",
  type: "A",
  description: "",
  pricePerHour: 70000,
  services: DEFAULT_SERVICES.A.join("\n"),
  status: "active",
  imageUrls: "",
};

export default function AdminCourts() {
  const [courts, setCourts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState(null);
  const [saving, setSaving] = useState(false);

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const fileInputRef = useRef(null);

  const clearSelectedFiles = () => {
    setSelectedFiles((prev) => {
      prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      return [];
    });
  };

  const fetchCourts = async () => {
    try {
      const res = await api.get("/courts");
      setCourts(res.data.courts || []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Không thể tải danh sách sân");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCourts();
  }, []);

  const openAdd = () => {
    setForm(emptyForm);
    setEditId(null);
    clearSelectedFiles();
    setExistingImages([]);
    setShowModal(true);
  };

  const openEdit = (court) => {
    const cType =
      court.type ||
      (court.pricePerHour >= 70000
        ? "A"
        : court.pricePerHour >= 50000
          ? "B"
          : "C");
    setForm({
      name: court.name,
      type: cType,
      description: court.description || "",
      pricePerHour: court.pricePerHour ?? DEFAULT_PRICES[cType],
      services:
        Array.isArray(court.services) && court.services.length > 0
          ? court.services.join("\n")
          : DEFAULT_SERVICES[cType].join("\n"),
      status: court.status,
      imageUrls: "",
    });
    setEditId(court._id);
    clearSelectedFiles();
    setExistingImages(Array.isArray(court.images) ? [...court.images] : []);
    setShowModal(true);
  };

  const closeModal = () => {
    clearSelectedFiles();
    setShowModal(false);
  };

  const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/gif", "image/webp"];
  const MAX_FILE_SIZE = 5 * 1024 * 1024;

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const validItems = [];
    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast.error(`"${file.name}" không đúng định dạng (chỉ hỗ trợ JPG, PNG, GIF, WebP)`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`"${file.name}" vượt quá giới hạn 5MB/ảnh`);
        continue;
      }
      validItems.push({ file, previewUrl: URL.createObjectURL(file) });
    }
    if (validItems.length > 0) {
      setSelectedFiles((prev) => [...prev, ...validItems]);
    }
  };

  const removeSelectedFile = (index) =>
    setSelectedFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, i) => i !== index);
    });

  const removeExistingImage = (index) =>
    setExistingImages((prev) => prev.filter((_, i) => i !== index));

  const addImageUrl = () => {
    const url = form.imageUrls?.trim();
    if (!url) return;
    setExistingImages((prev) => [...prev, url]);
    setForm((f) => ({ ...f, imageUrls: "" }));
  };

  const handleTypeChange = (newType) => {
    setForm((prev) => ({
      ...prev,
      type: newType,
      pricePerHour: DEFAULT_PRICES[newType] || prev.pricePerHour,
      services: DEFAULT_SERVICES[newType]
        ? DEFAULT_SERVICES[newType].join("\n")
        : prev.services,
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const parsedPrice = Number(form.pricePerHour);
    if (!form.name.trim()) {
      toast.error("Vui lòng nhập tên sân");
      return;
    }
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      toast.error("Giá/giờ không hợp lệ");
      return;
    }

    setSaving(true);
    try {
      const servicesArray = form.services
        ? form.services
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      // Gộp thêm URL nếu người dùng dán vào ô input nhưng quên bấm nút "Thêm"
      const pendingUrl = form.imageUrls?.trim();
      const keptImages = pendingUrl
        ? [...existingImages, pendingUrl]
        : [...existingImages];

      const fd = new FormData();
      fd.append("name", form.name.trim());
      fd.append("type", form.type);
      fd.append("description", form.description || "");
      fd.append("pricePerHour", String(parsedPrice));
      fd.append("services", JSON.stringify(servicesArray));
      fd.append("status", form.status);
      fd.append("keepImages", JSON.stringify(keptImages));
      selectedFiles.forEach((item) => fd.append("images", item.file));

      if (editId) {
        await api.put(`/courts/${editId}`, fd);
        toast.success("Cập nhật sân thành công");
      } else {
        await api.post("/courts", fd);
        toast.success("Thêm sân thành công");
      }
      closeModal();
      await fetchCourts();
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi lưu thông tin sân");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Bạn có chắc muốn xóa sân này?")) return;
    try {
      await api.delete(`/courts/${id}`);
      toast.success("Xóa sân thành công");
      fetchCourts();
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi xóa");
    }
  };

  const statusMap = {
    active: "Hoạt động",
    inactive: "Tạm đóng",
    maintenance: "Bảo trì",
  };
  const statusCls = {
    active: "badge badge-active",
    inactive: "badge badge-inactive",
    maintenance: "badge badge-maintenance",
  };

  const allPreviewImages = [
    ...existingImages.map((url, i) => ({
      type: "existing",
      src: url,
      key: `existing-${i}-${url}`,
      existingIndex: i,
    })),
    ...selectedFiles.map((item, i) => ({
      type: "file",
      src: item.previewUrl,
      key: `file-${i}-${item.file.name}`,
      fileIndex: i,
    })),
  ];

  return (
    <div className="admin-page-content">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Quản lý sân</h1>
          <p className="admin-page-subtitle">
            Thêm, sửa, phân loại sân & dịch vụ kèm theo
          </p>
        </div>
        <button
          onClick={openAdd}
          className="admin-header-btn"
          style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
        >
          <PlusCircle size={16} /> Thêm sân
        </button>
      </div>

      {loading ? (
        <div className="admin-loading">
          <div className="admin-loading-spinner"></div>
          <span>Đang tải dữ liệu...</span>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Tên sân</th>
                <th>Loại sân</th>
                <th>Ảnh</th>
                <th>Mô tả & Dịch vụ</th>
                <th>Giá/giờ</th>
                <th>Trạng thái</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {courts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-table-empty">
                    Chưa có sân nào
                  </td>
                </tr>
              ) : (
                courts.map((court) => {
                  const cType =
                    court.type ||
                    (court.pricePerHour >= 70000
                      ? "A"
                      : court.pricePerHour >= 50000
                        ? "B"
                        : "C");
                  return (
                    <tr key={court._id}>
                      <td
                        className="admin-user-name"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Volleyball
                          size={15}
                          style={{ color: "#0D9D57", flexShrink: 0 }}
                        />{" "}
                        {court.name}
                      </td>
                      <td>
                        <span
                          className={`badge ${cType === "A" ? "badge-hot" : cType === "B" ? "badge-active" : "badge-inactive"}`}
                        >
                          Sân {cType} (
                          {cType === "A"
                            ? "VIP"
                            : cType === "B"
                              ? "Tiêu chuẩn"
                              : "Tiết kiệm"}
                          )
                        </span>
                      </td>
                      <td>
                        {court.images?.length > 0 ? (
                          <div style={{ display: "flex", gap: 4 }}>
                            {court.images.slice(0, 3).map((img, i) => (
                              <img
                                key={i}
                                src={img}
                                alt=""
                                style={{
                                  width: 36,
                                  height: 36,
                                  borderRadius: 8,
                                  objectFit: "cover",
                                  border: "2px solid #e2e8f0",
                                }}
                              />
                            ))}
                            {court.images.length > 3 && (
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "#64748b",
                                  alignSelf: "center",
                                }}
                              >
                                +{court.images.length - 3}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="admin-text-secondary">—</span>
                        )}
                      </td>
                      <td
                        className="admin-text-secondary"
                        style={{ maxWidth: 260 }}
                      >
                        <div
                          style={{
                            fontWeight: 600,
                            color: "var(--text-primary)",
                            marginBottom: 2,
                          }}
                        >
                          {court.description || "—"}
                        </div>
                        <div
                          style={{ fontSize: 11, color: "var(--text-muted)" }}
                        >
                          {court.services && court.services.length > 0
                            ? `${court.services.length} dịch vụ đi kèm`
                            : "Dịch vụ mặc định"}
                        </div>
                      </td>
                      <td className="admin-text-price">
                        {court.pricePerHour?.toLocaleString("vi-VN")}đ
                      </td>
                      <td>
                        <span className={statusCls[court.status]}>
                          {statusMap[court.status]}
                        </span>
                      </td>
                      <td>
                        <div className="admin-action-group">
                          <button
                            onClick={() => openEdit(court)}
                            className="admin-action-btn admin-action-btn--edit"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <Pencil size={13} /> Sửa
                          </button>
                          <button
                            onClick={() => handleDelete(court._id)}
                            className="admin-action-btn admin-action-btn--danger"
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 4,
                            }}
                          >
                            <Trash2 size={13} /> Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 560 }}>
            <h2 className="admin-modal-title">
              {editId ? "Sửa sân" : "Thêm sân mới"}
            </h2>
            <form onSubmit={handleSave} className="admin-modal-form">
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Tên sân *</label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="form-input"
                    placeholder="Sân A1"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Loại sân *</label>
                  <select
                    value={form.type}
                    onChange={(e) => handleTypeChange(e.target.value)}
                    className="form-input"
                  >
                    <option value="A">Sân A (VIP - 70.000đ/h)</option>
                    <option value="B">Sân B (Tiêu chuẩn - 50.000đ/h)</option>
                    <option value="C">Sân C (Tiết kiệm - 30.000đ/h)</option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <div className="form-group">
                  <label className="form-label">Giá/giờ (đồng) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={form.pricePerHour}
                    onChange={(e) =>
                      setForm({ ...form, pricePerHour: e.target.value })
                    }
                    className="form-input"
                    placeholder="70000"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Trạng thái</label>
                  <select
                    value={form.status}
                    onChange={(e) =>
                      setForm({ ...form, status: e.target.value })
                    }
                    className="form-input"
                  >
                    <option value="active">Hoạt động</option>
                    <option value="inactive">Tạm đóng</option>
                    <option value="maintenance">Bảo trì</option>
                  </select>
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Mô tả sân</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  className="form-input"
                  placeholder="Mô tả sân..."
                  style={{ resize: "none" }}
                />
              </div>

              <div className="form-group">
                <label className="form-label">
                  Dịch vụ đi kèm (Mỗi dịch vụ 1 dòng)
                </label>
                <textarea
                  rows={5}
                  value={form.services}
                  onChange={(e) =>
                    setForm({ ...form, services: e.target.value })
                  }
                  className="form-input"
                  placeholder="Nhập mỗi dịch vụ trên 1 dòng..."
                  style={{ resize: "vertical", fontSize: 13 }}
                />
              </div>

              {/* ===== HÌNH ẢNH ===== */}
              <div className="form-group">
                <label
                  className="form-label"
                  style={{ display: "flex", alignItems: "center", gap: 6 }}
                >
                  <Image size={16} /> Hình ảnh sân
                </label>

                {allPreviewImages.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 12,
                    }}
                  >
                    {allPreviewImages.map((img) => (
                      <div
                        key={img.key}
                        style={{ position: "relative", width: 72, height: 72 }}
                      >
                        <img
                          src={img.src}
                          alt=""
                          style={{
                            width: "100%",
                            height: "100%",
                            borderRadius: 10,
                            objectFit: "cover",
                            border: "2px solid #e2e8f0",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (img.type === "existing") {
                              removeExistingImage(img.existingIndex);
                            } else {
                              removeSelectedFile(img.fileIndex);
                            }
                          }}
                          style={{
                            position: "absolute",
                            top: -6,
                            right: -6,
                            width: 22,
                            height: 22,
                            borderRadius: "50%",
                            background: "#EF4444",
                            color: "#fff",
                            border: "none",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  multiple
                  onChange={handleFileSelect}
                  style={{ display: "none" }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="admin-btn admin-btn--outline"
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    marginBottom: 8,
                  }}
                >
                  <Upload size={14} /> Chọn ảnh từ máy tính
                </button>

                <div style={{ display: "flex", gap: 8 }}>
                  <input
                    type="text"
                    value={form.imageUrls}
                    onChange={(e) =>
                      setForm({ ...form, imageUrls: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addImageUrl();
                      }
                    }}
                    className="form-input"
                    placeholder="Hoặc dán URL ảnh..."
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={addImageUrl}
                    className="admin-btn admin-btn--outline"
                  >
                    <Link size={14} /> Thêm
                  </button>
                </div>
                <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 4 }}>
                  Hỗ trợ JPG, PNG, GIF, WebP. Tối đa 5MB/ảnh.
                </p>
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  onClick={closeModal}
                  className="admin-modal-cancel"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-modal-submit"
                >
                  {saving ? "Đang lưu..." : editId ? "Cập nhật" : "Thêm sân"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
