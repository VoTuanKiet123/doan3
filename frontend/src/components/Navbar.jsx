import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  Menu,
  X,
  Home,
  Volleyball,
  Grid,
  CalendarDays,
  Settings,
  LogOut,
  Activity,
  Star,
  Wrench,
  Trophy,
  User,
  Wallet,
  ChevronDown,
} from "lucide-react";
import { useState, useEffect, useRef } from "react";

export default function Navbar() {
  const { user, logout, isAdmin, isPosStaff } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  const handleLogout = () => {
    setDropdownOpen(false);
    setMenuOpen(false);
    logout();
  };

  const closeAll = () => {
    setMenuOpen(false);
    setDropdownOpen(false);
  };

  // Tự đóng dropdown khi bấm ra ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Tự đóng menu/dropdown khi đổi trang
  useEffect(() => {
    setDropdownOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  const isActive = (path) =>
    path === "/"
      ? location.pathname === "/"
      : location.pathname === path || location.pathname.startsWith(`${path}/`);

  const isWalletTab =
    location.pathname === "/profile" && location.search.includes("tab=wallet");
  const isProfileInfoTab = location.pathname === "/profile" && !isWalletTab;

  const isAccountSectionActive =
    isActive("/profile") ||
    isActive("/my-bookings") ||
    isActive("/my-registrations") ||
    isActive("/reviews");

  // Lấy chữ cái đầu của tên gọi (VD: "Nguyễn Huỳnh Văn Thuận" -> "T")
  const userInitial =
    user?.name?.trim()?.split(/\s+/).pop()?.charAt(0)?.toUpperCase() || "U";

  // Menu chính trên thanh Navbar (gọn, không bị chật)
  const navLinks = [
    { path: "/", label: "Trang chủ", icon: <Home size={16} /> },
    { path: "/courts", label: "Sân cầu lông", icon: <Volleyball size={16} /> },
    { path: "/schedule", label: "Lịch trống", icon: <Grid size={16} /> },
    { path: "/events", label: "Giải đấu", icon: <Trophy size={16} /> },
    ...(!isAdmin && !isPosStaff
      ? [{ path: "/racket-service", label: "Sửa vợt", icon: <Wrench size={16} /> }]
      : []),
    ...(isAdmin
      ? [{ path: "/admin", label: "Quản trị", icon: <Settings size={16} /> }]
      : []),
    ...(isPosStaff
      ? [{ path: "/pos", label: "POS Bán hàng", icon: <Activity size={16} /> }]
      : []),
  ];

  // Các mục cá nhân gom vào Dropdown tài khoản
  const userLinks = [
    {
      path: "/profile",
      label: "Hồ sơ cá nhân",
      icon: <User size={16} />,
      active: isProfileInfoTab,
    },
    {
      path: "/profile?tab=wallet",
      label: "Ví BadmintonHub",
      icon: <Wallet size={16} />,
      active: isWalletTab,
    },
    {
      path: "/my-bookings",
      label: "Lịch của tôi",
      icon: <CalendarDays size={16} />,
      active: isActive("/my-bookings"),
    },
    {
      path: "/my-registrations",
      label: "Giải của tôi",
      icon: <Trophy size={16} />,
      active: isActive("/my-registrations"),
    },
    {
      path: "/reviews",
      label: "Đánh giá",
      icon: <Star size={16} />,
      active: isActive("/reviews"),
    },
  ];

  return (
    <nav className={`alob-header ${user ? "alob-header--auth" : ""}`}>
      <div
        className="alob-header-top"
        style={{
          maxWidth: "1400px",
          width: "100%",
          gap: "16px",
          overflow: "visible",
        }}
      >
        {/* Logo */}
        <Link
          to="/"
          className="alob-header-logo"
          onClick={closeAll}
          style={{ flexShrink: 0 }}
        >
          <div className="alob-header-logo-icon">
            <Activity size={20} />
          </div>
          <div className="alob-header-logo-text">
            <span className="alob-header-logo-title">BadmintonHub</span>
            <span className="alob-header-logo-sub">Đặt sân online</span>
          </div>
        </Link>

        {/* Links (desktop) */}
        <div
          className="alob-nav-links"
          style={{
            flex: 1,
            minWidth: 0,
            justifyContent: "center",
            gap: "6px",
            overflow: "visible",
          }}
        >
          {navLinks.map(({ path, label, icon }) => (
            <Link
              key={path}
              to={path}
              className={`alob-nav-link ${isActive(path) ? "alob-nav-link--active" : ""}`}
              aria-current={isActive(path) ? "page" : undefined}
              style={{ whiteSpace: "nowrap", flexShrink: 0 }}
            >
              {icon}
              {label}
            </Link>
          ))}
        </div>

        {/* Auth / Account Dropdown */}
        <div className="alob-header-actions" style={{ flexShrink: 0 }}>
          {user ? (
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
                aria-label={user.name || "Tài khoản"}
                title={user.name || "Tài khoản"}
                className={`relative inline-flex items-center justify-center rounded-full p-0.5 transition cursor-pointer focus:outline-none ${
                  dropdownOpen || isAccountSectionActive
                    ? "ring-2 ring-emerald-400 ring-offset-1"
                    : "hover:ring-2 hover:ring-emerald-200 hover:ring-offset-1"
                }`}
              >
                {/* Avatar tròn: có ảnh thì hiện ảnh, không có thì hiện chữ cái đầu của tên gọi */}
                <div
                  className="alob-header-avatar"
                  aria-hidden="true"
                  style={{
                    width: "40px",
                    height: "40px",
                    flexShrink: 0,
                    overflow: "hidden",
                    padding: 0,
                  }}
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name || "Avatar"}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  ) : (
                    userInitial
                  )}
                </div>

                {/* Badge mũi tên dropdown góc dưới bên phải */}
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-white flex items-center justify-center shadow-sm transition-colors ${
                    dropdownOpen
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  <ChevronDown
                    size={11}
                    strokeWidth={3}
                    className={`transition-transform duration-200 ${
                      dropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              {dropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50"
                >
                  {/* Thông tin tóm tắt tài khoản */}
                  <div className="px-4 py-2.5 border-b border-slate-100">
                    <div className="text-sm font-extrabold text-slate-800 truncate">
                      {user.name || "Thành viên"}
                    </div>
                    {user.email && (
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {user.email}
                      </div>
                    )}
                  </div>

                  {/* Danh sách mục cá nhân */}
                  <div className="py-1">
                    {userLinks.map(({ path, label, icon, active }) => (
                      <Link
                        key={path}
                        to={path}
                        role="menuitem"
                        onClick={() => setDropdownOpen(false)}
                        className={`flex items-center gap-2.5 px-4 py-2.5 text-sm font-semibold transition ${
                          active
                            ? "bg-emerald-50 text-emerald-700"
                            : "text-slate-700 hover:bg-slate-50 hover:text-emerald-700"
                        }`}
                      >
                        <span className="shrink-0">{icon}</span>
                        <span>{label}</span>
                      </Link>
                    ))}
                  </div>

                  {/* Đăng xuất */}
                  <div className="border-t border-slate-100 pt-1 mt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 transition cursor-pointer text-left"
                    >
                      <LogOut size={16} className="shrink-0" />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="alob-header-guest">
              <Link
                to="/login"
                className="alob-header-btn alob-header-btn-login"
                onClick={closeAll}
              >
                Đăng nhập
              </Link>
              <Link
                to="/register"
                className="alob-header-btn alob-header-btn-register"
                onClick={closeAll}
              >
                Đăng ký
              </Link>
            </div>
          )}

          {/* Mobile hamburger */}
          <button
            className="alob-menu-toggle"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="alob-mobile-menu">
          {navLinks.map(({ path, label, icon }) => (
            <Link
              key={path}
              to={path}
              className={`alob-mobile-link ${isActive(path) ? "alob-mobile-link--active" : ""}`}
              onClick={closeAll}
            >
              {icon}
              {label}
            </Link>
          ))}

          {user && (
            <>
              <div className="my-1.5 border-t border-slate-200" />
              {userLinks.map(({ path, label, icon, active }) => (
                <Link
                  key={path}
                  to={path}
                  className={`alob-mobile-link ${active ? "alob-mobile-link--active" : ""}`}
                  onClick={closeAll}
                >
                  {icon}
                  {label}
                </Link>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="alob-mobile-link text-red-600 font-bold w-full text-left cursor-pointer"
              >
                <LogOut size={16} />
                Đăng xuất
              </button>
            </>
          )}

          {!user && (
            <div className="alob-mobile-auth">
              <Link to="/login" onClick={closeAll} className="btn btn-outline">
                Đăng nhập
              </Link>
              <Link
                to="/register"
                onClick={closeAll}
                className="btn btn-primary"
              >
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}