export const legacyAdminPaths = {
  "/products": "/easy/admin/products", "/showrooms": "/easy/admin/showrooms",
  "/stock-adjustments": "/easy/admin/stock-adjustments", "/employees": "/easy/admin/employees",
  "/swing": "/easy/admin/swing", "/producer-cost-management": "/easy/admin/producer-cost-management",
  "/online-products": "/easy/admin/online-products", "/online-stock": "/easy/admin/online-stock", "/online-orders": "/easy/admin/online-orders",
  "/wholesale/parties": "/easy/admin/wholesale/parties", "/wholesale/sales": "/easy/admin/wholesale/sales",
  "/wholesale/easy": "/easy/admin/wholesale/easy", "/wholesale/returns": "/easy/admin/wholesale/returns",
  "/wholesale/summary": "/easy/admin/wholesale/summary", "/wholesale/reports": "/easy/admin/wholesale/reports",
};
export function portalLogin(path) {
  if (/^\/moderator(?:\/|$)/i.test(path)) return "/moderator/login";
  return /^\/easy\/admin(?:\/|$)/i.test(path) ? "/easy/admin/login" : path.startsWith("/showroom") ? "/showroom/login" : "/login";
}
