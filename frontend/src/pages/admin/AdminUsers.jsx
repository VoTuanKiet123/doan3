import { useEffect, useState } from "react";
import api from "../../services/api";
import toast from "react-hot-toast";
import { Users, Trash2, ShieldCheck, UserCircle, Store } from "lucide-react";

const TIER_STYLES = {
  Vàng: {
    label: "🥇 Vàng",
    bg: "#fef3c7",
    color: "#92400e",
    border: "#fcd34d",
  },
  Bạc: {
    label: "🥈 Bạc",
    bg: "#f1f5f9",
    color: "#334155",
    border: "#cbd5e1",
  },
  Đồng: {
    label: "🥉 Đồng",
    bg: "#fff7ed",
    color: "#c2410c",
    border: "#fed7aa",
  },
};

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchUsers = () => {
    api
      .get("/users")
      .then((res) => {
        setUsers(res.data.users || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Bạn có chắc muốn xóa người dùng "${name}"?`)) return;
    try {
      await api.delete(`/users/${id}`);
      toast.success("Xóa người dùng thành công");
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || "Lỗi khi xóa");
    }
  };

  const roleMap = {
    admin: {
      text: "Admin",
      cls: "badge badge-admin-role",
      icon: <ShieldCheck size={12} />,
    },
    pos_staff: {
      text: "Nhân viên POS",
      cls: "badge badge-pos-role",
      icon: <Store size={12} />,
    },
    user: {
      text: "Người dùng",
      cls: "badge badge-user-role",
      icon: <UserCircle size={12} />,
    },
  };

  return (
    <div className="admin-page-content">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Quản lý người dùng</h1>
          <p className="admin-page-subtitle">
            Danh sách tài khoản, tổng chi tiêu và hạng khách hàng thân thiết
          </p>
        </div>
        <div className="admin-page-header-stat">
          <span className="admin-stat-number">{users.length}</span>
          <span className="admin-stat-label">người dùng</span>
        </div>
      </div>

      {loading ? (
        <div className="admin-loading">
          <div className="admin-loading-spinner"></div>
          <span>Đang tải dữ liệu...</span>
        </div>
      ) : users.length === 0 ? (
        <div className="admin-empty">
          <span className="admin-empty-icon">
            <Users size={40} />
          </span>
          <p>Chưa có người dùng nào</p>
        </div>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Họ tên</th>
                <th>Email</th>
                <th>Số điện thoại</th>
                <th>Vai trò</th>
                <th>Tổng chi tiêu</th>
                <th>Hạng thành viên</th>
                <th>Ngày tạo</th>
                <th>Hành động</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const r = roleMap[u.role] || roleMap.user;
                const tier = TIER_STYLES[u.loyaltyTier] || TIER_STYLES.Đồng;
                const isCustomer = u.role === "user" || (u.bookingCount || 0) > 0;

                return (
                  <tr key={u._id}>
                    <td>
                      <div className="admin-user-cell">
                        <div className="admin-user-avatar-sm">
                          {u.name?.charAt(0)?.toUpperCase()}
                        </div>
                        <span className="admin-user-name">{u.name}</span>
                      </div>
                    </td>
                    <td className="admin-text-secondary">{u.email}</td>
                    <td className="admin-text-secondary">{u.phone || "—"}</td>
                    <td>
                      <span
                        className={r.cls}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                        }}
                      >
                        {r.icon}
                        {r.text}
                      </span>
                    </td>
                    <td>
                      {isCustomer ? (
                        <div>
                          <div style={{ fontWeight: 700, color: "#047857" }}>
                            {(u.totalSpent || 0).toLocaleString("vi-VN")}đ
                          </div>
                          <div style={{ fontSize: 11, color: "#94a3b8" }}>
                            {u.bookingCount || 0} lượt đặt
                          </div>
                        </div>
                      ) : (
                        <span className="admin-text-muted">—</span>
                      )}
                    </td>
                    <td>
                      {isCustomer ? (
                        <span
                          style={{
                            display: "inline-block",
                            padding: "4px 10px",
                            borderRadius: 999,
                            fontSize: 12,
                            fontWeight: 800,
                            backgroundColor: tier.bg,
                            color: tier.color,
                            border: `1px solid ${tier.border}`,
                          }}
                        >
                          {tier.label}
                        </span>
                      ) : (
                        <span className="admin-text-muted">—</span>
                      )}
                    </td>
                    <td className="admin-text-secondary">
                      {new Date(u.createdAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td>
                      {u.role !== "admin" ? (
                        <button
                          onClick={() => handleDelete(u._id, u.name)}
                          className="admin-action-btn admin-action-btn--danger"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                        >
                          <Trash2 size={13} /> Xóa
                        </button>
                      ) : (
                        <span className="admin-text-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}