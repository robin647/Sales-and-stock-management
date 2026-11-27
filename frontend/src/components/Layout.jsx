import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../context/ThemeContext.jsx";
import { SiteFooter } from "./SiteFooter.jsx";

const linkClass = ({ isActive }) =>
  `block px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
    isActive ? "bg-brand-500 text-white shadow-md shadow-brand-500/20" : "text-gray-600 hover:bg-brand-50 hover:text-brand-700 dark:text-slate-200 dark:hover:bg-slate-800"
  }`;

export default function Layout({ children }) {
  const { user, logout, isAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const managementPath = "/admin/moderator-management";
  const inManagement = pathname === managementPath || pathname.startsWith(managementPath + "/");
  const [managementOpen, setManagementOpen] = useState(null);
  const showManagement = managementOpen ?? inManagement;

  function handleLogout() {
    logout();
    navigate(["admin", "ecommerce_staff"].includes(user?.role) ? "/admin/login" : "/showroom/login");
  }

  return (
    <div className={`app-shell flex overflow-hidden${isAdmin ? " admin-shell" : ""}`}>
      {menuOpen && <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-30 bg-slate-950/45 md:hidden" />}
      <aside className={`app-sidebar fixed inset-y-0 left-0 z-40 w-[272px] border-r flex flex-col transition-transform duration-200 md:static md:translate-x-0 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="app-sidebar-brand px-5 py-5 border-b">
          <NavLink to={isAdmin ? "/admin/dashboard" : "/showroom/dashboard"} aria-label="Mahir Sherwani dashboard" className="sidebar-logo" onClick={() => setMenuOpen(false)}>
            <span aria-hidden="true" className="sidebar-logo-mark">M</span>
            <span className="sidebar-logo-wordmark">
              <span className="sidebar-logo-name">MAHIR</span>
              <span className="sidebar-logo-subtitle">SHERWANI</span>
            </span>
          </NavLink>
          <div className="text-xs text-gray-500 mt-3 pl-1">
            {isAdmin ? "Admin Panel" : user?.showroomName}
          </div>
        </div>
        <nav aria-label="Workspace navigation" className="app-navigation flex-1 overflow-y-auto p-3 space-y-1">
          {isAdmin ? (
            <>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/dashboard" end className={linkClass}>Dashboard</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/showrooms" className={linkClass}>Showrooms</NavLink>
              <div className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-widest text-gray-400">Online store</div>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/ecommerce/dashboard" className={linkClass}>Ecommerce administration</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/online-products" className={linkClass}>Online Products & Offers</NavLink>
              <button type="button" aria-expanded={showManagement} aria-controls="moderator-management-links"
                className={`${linkClass({ isActive: inManagement })} flex w-full items-center justify-between gap-2 text-left`}
                onClick={() => setManagementOpen(!showManagement)}>
                Moderator Management
                <span aria-hidden="true" className={`h-2 w-2 shrink-0 border-b border-r transition-transform ${showManagement ? "rotate-[225deg]" : "rotate-45"}`} />
              </button>
              <div id="moderator-management-links" hidden={!showManagement} className="ml-4 space-y-1 border-l border-gray-200 pl-2 dark:border-slate-700">
                {[["Accounts", ""], ["Products", "/products"], ["Categories", "/categories"],
                  ["Asset downloads", "/downloads"], ["Facebook Orders", "/facebook-orders"]].map(([label, path]) => (
                  <NavLink key={label} end={!path} onClick={() => setMenuOpen(false)} to={managementPath + path} className={linkClass}>{label}</NavLink>
                ))}
              </div>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/customers" className={linkClass}>Customers</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/online-stock" className={linkClass}>Online Stock</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/online-orders" className={linkClass}>Orders, Coupons & Delivery</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/shop" className={linkClass}>View Online Store ↗</NavLink>
              <div className="px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-widest text-gray-400">Stock & business</div>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/products" className={linkClass}>Main Products & Categories</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/stock-adjustments" className={linkClass}>Product Stock Adjustment</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/parties" className={linkClass}>Wholesale Party Management</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/sales" className={linkClass}>Wholesale Sales / New Invoice</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/easy" className={linkClass}>Easy Wholesale Sales Management</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/returns" className={linkClass}>Wholesale Returns</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/summary" className={linkClass}>All Parties Summary</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/wholesale/reports" className={linkClass}>Wholesale Reports</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to={isAdmin ? "/admin/reports" : "/showroom/reports"} className={linkClass}>Showrooms Reports</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/employees" className={linkClass}>Employee Management</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/swing" className={linkClass}>Swing Management</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/admin/producer-cost-management" className={linkClass}>Producer &amp; Cost Management</NavLink>
            </>
          ) : (
            <>
              <NavLink onClick={() => setMenuOpen(false)} to="/showroom/dashboard" end className={linkClass}>Dashboard</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/showroom/stock" className={linkClass}>Stock Entry</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/showroom/balance" className={linkClass}>Balance Entry</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to="/showroom/change-password" className={linkClass}>Change Password</NavLink>
              <NavLink onClick={() => setMenuOpen(false)} to={isAdmin ? "/admin/reports" : "/showroom/reports"} className={linkClass}>Reports</NavLink>
            </>
          )}
        </nav>
        <div className="app-sidebar-footer p-3 border-t">
          <div className="mb-3 flex items-center gap-3 rounded-xl bg-gray-50 p-3 dark:bg-slate-800">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700">{user?.fullName?.charAt(0)?.toUpperCase() || "U"}</div>
            <div className="min-w-0"><div className="truncate text-sm font-semibold text-gray-800 dark:text-slate-100">{user?.fullName}</div><div className="text-xs text-gray-500">{isAdmin ? "Administrator" : "Showroom user"}</div></div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
          >
            Log out
          </button>
        </div>
      </aside>
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="app-topbar sticky top-0 z-20 flex items-center justify-between border-b px-4 py-3 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button onClick={() => setMenuOpen(true)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 md:hidden dark:text-slate-100">Menu</button>
            <div className="min-w-0 truncate text-sm font-semibold text-gray-800 dark:text-slate-100">
              {isAdmin ? "Administration" : user?.showroomName || "Showroom"}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-gray-500 sm:block">{user?.fullName}</span>
            <button
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-gray-700 transition-colors hover:bg-gray-50 dark:border-slate-700 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {theme === "dark" ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-5 w-5">
                  <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" />
                </svg>
              )}
            </button>
          </div>
        </header>
        <div className="app-content mx-auto w-full max-w-[1600px] min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-auto">{children}</div>
        <SiteFooter />
      </main>
    </div>
  );
}
