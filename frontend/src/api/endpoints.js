import api from "./axios";

export const authApi = {
  login: (username, password) => api.post("/auth/login/", { username, password }),
  showroomLogin: (username, password) => api.post("/auth/login/showroom/", { username, password }),
  moderatorLogin: (username, password) => api.post("/moderator/login/", { username, password }),
  signup: (data) => api.post("/accounts/signup/", data),
  customerLogin: (email, password) => api.post("/auth/customer/login/", { email, password }),
  requestEmailOtp: (email, purpose) => api.post("/accounts/email-otp/request/", { email, purpose }, { timeout: 45000 }),
  loginWithEmailOtp: (email, otp) => api.post("/accounts/email-otp/login/", { email, otp }),
  verifyEmail: (email, otp) => api.post("/accounts/email-otp/verify/", { email, otp }),
  me: () => api.get("/accounts/me/"),
  changePassword: (data) => api.post("/accounts/password/change/", data),
};

export const customerApi = {
  createTestAccount: (data) => api.post("/accounts/customers/create-test-account/", data),
  list: (params) => api.get("/accounts/customers/", { params }),
  summary: () => api.get("/accounts/customers/summary/"),
  get: (id) => api.get(`/accounts/customers/${id}/`),
  orders: (id, params) => api.get(`/accounts/customers/${id}/orders/`, { params }),
  delete: (id) => api.delete(`/accounts/customers/${id}/`),
};

export const showroomApi = {
  list: () => api.get("/showrooms/"),
  listAll: () => fetchAllPages("/showrooms/"),
  create: (data) => api.post("/showrooms/", data),
  update: (id, data) => api.patch(`/showrooms/${id}/`, data),
  delete: (id) => api.delete(`/showrooms/${id}/`),
};

export function createEmployeeApi(client, base) {
  return {
    list: (search = "") => client.get(base + "/", { params: search ? { search } : {} }),
    create: (data) => client.post(base + "/", data),
    update: (id, data) => client.patch(`${base}/${id}/`, data),
    delete: (id) => client.delete(`${base}/${id}/`),
    salaryEntries: (month) => client.get(base + "/salary-entries/", { params: { month } }),
    updateSalaryEntry: (id, data) => client.patch(`${base}/salary-entries/${id}/`, data),
    deleteSalaryEntry: (id) => client.delete(`${base}/salary-entries/${id}/`),
    salarySheets: () => client.get(base + "/salary-sheets/"),
    openSalarySheet: (month) => client.get(base + "/salary-sheets/open/", { params: { month } }),
    createSalarySheet: (month) => client.post(base + "/salary-sheets/create/", { month }),
    exportSalarySheet: (month) => downloadFile(base + "/salary-sheets/export/", { month }, `salary-sheet-${month}.xlsx`, client),
  };
}

export const employeeApi = createEmployeeApi(api, "/employees");

export const swingApi = {
  summary: () => api.get("/swing/summary/"),
  exportOperators: () => downloadFile("/swing/operators/export/", {}, "swing-all-operators.xlsx"),
  operators: {
    list: (params = {}) => api.get("/swing/operators/", { params }),
    create: (data) => api.post("/swing/operators/", data),
    update: (id, data) => api.patch(`/swing/operators/${id}/`, data),
    delete: (id) => api.delete(`/swing/operators/${id}/`),
    statement: (id) => api.get(`/swing/operators/${id}/statement/`),
    exportStatement: (id) => downloadFile(`/swing/operators/${id}/statement/export/`, {}, `swing-operator-${id}-statement.xlsx`),
  },
  lots: {
    list: (params = {}) => api.get("/swing/lots/", { params }),
    create: (data) => api.post("/swing/lots/", data),
    update: (id, data) => api.patch(`/swing/lots/${id}/`, data),
    delete: (id) => api.delete(`/swing/lots/${id}/`),
  },
  payments: {
    list: (params = {}) => api.get("/swing/payments/", { params }),
    create: (data) => api.post("/swing/payments/", data),
    update: (id, data) => api.patch(`/swing/payments/${id}/`, data),
    delete: (id) => api.delete(`/swing/payments/${id}/`),
  },
  rejects: {
    list: (params = {}) => api.get("/swing/rejects/", { params }),
    create: (data) => api.post("/swing/rejects/", data),
    update: (id, data) => api.patch(`/swing/rejects/${id}/`, data),
    delete: (id) => api.delete(`/swing/rejects/${id}/`),
  },
};

export const producerApi = {
  dashboardSummary: () => api.get("/producers/dashboard-summary/"),
  list: (params = {}) => api.get("/producers/", { params }),
  get: (id) => api.get(`/producers/${id}/`),
  create: (data) => api.post("/producers/", data),
  update: (id, data) => api.patch(`/producers/${id}/`, data),
  delete: (id) => api.delete(`/producers/${id}/`),
  ledger: (id, params = {}) => api.get(`/producers/${id}/ledger/`, { params }),
  export: () => downloadFile("/producers/export/", {}, "producer-financial-summary.xlsx"),
  costs: {
    list: (params = {}) => api.get("/producer-costs/", { params }),
    create: (data) => api.post("/producer-costs/", data),
    update: (id, data) => api.patch(`/producer-costs/${id}/`, data),
    delete: (id) => api.delete(`/producer-costs/${id}/`),
  },
  payments: {
    list: (params = {}) => api.get("/producer-payments/", { params }),
    create: (data) => api.post("/producer-payments/", data),
    update: (id, data) => api.patch(`/producer-payments/${id}/`, data),
    delete: (id) => api.delete(`/producer-payments/${id}/`),
  },
  otherCosts: {
    list: (params = {}) => api.get("/other-costs/", { params }),
    create: (data) => api.post("/other-costs/", data),
    update: (id, data) => api.patch(`/other-costs/${id}/`, data),
    delete: (id) => api.delete(`/other-costs/${id}/`),
  },
  costSpecifications: {
    list: (params = {}) => api.get("/cost-specifications/", { params }),
    create: (data) => api.post("/cost-specifications/", data),
    update: (id, data) => api.patch(`/cost-specifications/${id}/`, data),
    delete: (id) => api.delete(`/cost-specifications/${id}/`),
  },
};

export const showroomUserApi = {
  list: () => api.get("/accounts/showroom-users/"),
  create: (data) => api.post("/accounts/showroom-users/", data),

update: (id, data) => api.patch(`/accounts/showroom-users/${id}/`, data),
};

export const categoryApi = {
  list: () => api.get("/products/categories/", { params: { page_size: 100 } }),
  listAll: () => fetchAllPages("/products/categories/"),
  create: (data) => api.post("/products/categories/", data),
  update: (id, data) => api.patch(`/products/categories/${id}/`, data),
  delete: (id) => api.delete(`/products/categories/${id}/`),
};

export async function fetchAllPages(path, params = {}) {
  const rows = [];
  let response = await api.get(path, { params: { ...params, page_size: 100 } });
  while (response) {
    rows.push(...(response.data.results || response.data));
    response = response.data.next ? await api.get(response.data.next) : null;
  }
  return rows;
}

export const shopApi = {
  settings: () => api.get("/shop/settings/"),
  updateSettings: (data) => api.patch("/shop/settings/", data),
  orders: (params) => api.get("/shop/orders/", { params }),
  quote: (data) => api.post("/shop/orders/quote/", data),
  placeOrder: (data) => api.post("/shop/orders/", data, { timeout: 75000 }),
  updateOrder: (id, data) => api.patch(`/shop/orders/${id}/`, data),
  cancelOrder: (id) => api.post(`/shop/orders/${id}/cancel/`),
  summary: () => api.get("/shop/orders/summary/"),
  coupons: () => fetchAllPages("/shop/coupons/"),
  createCoupon: (data) => api.post("/shop/coupons/", data),
  updateCoupon: (id, data) => api.patch(`/shop/coupons/${id}/`, data),
};

export const productApi = {
  copyToOnline: (id) => api.post(`/products/${id}/copy-to-online/`),
  list: (params) => api.get("/products/", { params }),
  listAll: async (params = {}) => {
    const rows = [];
    let response = await api.get("/products/", { params: { ...params, page_size: 100, page: 1 } });
    while (response) {
      const data = response.data;
      rows.push(...(data.results || data));
      response = data.next ? await api.get(data.next) : null;
    }
    return rows;
  },
  create: (data) => api.post("/products/", data),
  update: (id, data) => api.patch(`/products/${id}/`, data),
};

export const onlineProductApi = {
  photo: (id) => api.get(`/products/online/${id}/photo/`, { responseType: "blob" }),
  mainStock: (params) => api.get("/products/online/main-stock/", { params }),
  allocateStock: (id, data) => api.post(`/products/online/${id}/allocate-stock/`, data),
  stockMovements: (id) => api.get(`/products/online/${id}/stock-movements/`),
  list: (params) => api.get("/products/online/", { params }),
  listAll: (params = {}) => fetchAllPages("/products/online/", params),
  create: (data) => api.post("/products/online/", data),
  update: (id, data) => api.patch(`/products/online/${id}/`, data),
};

export const onlineStockAdjustmentApi = {
  list: (params) => api.get("/wholesale/online-stock-adjustments/", { params }),
  create: (data) => api.post("/wholesale/online-stock-adjustments/", data),
  update: (id, data) => api.patch(`/wholesale/online-stock-adjustments/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/online-stock-adjustments/${id}/`),
};

export const stockApi = {
  list: (params) => api.get("/inventory/stocks/", { params }),
  create: (data) => api.post("/inventory/stocks/", data),
  update: (id, data) => api.patch(`/inventory/stocks/${id}/`, data),
};

export const factoryStockApi = {
  list: (params) => api.get("/inventory/factory-stocks/", { params }),
};

export const stockAdjustmentApi = {
  list: (params) => api.get("/wholesale/stock-adjustments/", { params }),
  create: (data) => api.post("/wholesale/stock-adjustments/", data),
  update: (id, data) => api.patch(`/wholesale/stock-adjustments/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/stock-adjustments/${id}/`),
};

export const wholesalePartyApi = {
  list: (params) => api.get("/wholesale/parties/", { params }),
  get: (id) => api.get(`/wholesale/parties/${id}/`),
  create: (data) => api.post("/wholesale/parties/", data),
  update: (id, data) => api.patch(`/wholesale/parties/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/parties/${id}/`),
  history: (id, params) => api.get(`/wholesale/parties/${id}/history/`, { params }),
  exportStatement: (id, params) => downloadFile(`/wholesale/parties/${id}/statement/export/`, params, `party-${id}-account-statement.xlsx`),
};

export const wholesaleInvoiceApi = {
  list: (params) => api.get("/wholesale/invoices/", { params }),
  get: (id) => api.get(`/wholesale/invoices/${id}/`),
  create: (data) => api.post("/wholesale/invoices/", data),
  update: (id, data) => api.patch(`/wholesale/invoices/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/invoices/${id}/`),
};

export const easyWholesaleApi = {
  sales: {
    list: (params) => api.get("/wholesale/easy/sales/", { params }),
    get: (id) => api.get(`/wholesale/easy/sales/${id}/`),
    create: (data, idempotencyKey) => api.post("/wholesale/easy/sales/", data, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} }),
    update: (id, data) => api.patch(`/wholesale/easy/sales/${id}/`, data),
    delete: (id) => api.delete(`/wholesale/easy/sales/${id}/`),
  },
  payments: {
    list: (params) => api.get("/wholesale/easy/payments/", { params }),
    get: (id) => api.get(`/wholesale/easy/payments/${id}/`),
    create: (data, idempotencyKey) => api.post("/wholesale/easy/payments/", data, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} }),
    update: (id, data) => api.patch(`/wholesale/easy/payments/${id}/`, data),
    delete: (id) => api.delete(`/wholesale/easy/payments/${id}/`),
  },
  returns: {
    list: (params) => api.get("/wholesale/easy/returns/", { params }),
    get: (id) => api.get(`/wholesale/easy/returns/${id}/`),
    create: (data, idempotencyKey) => api.post("/wholesale/easy/returns/", data, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} }),
    update: (id, data) => api.patch(`/wholesale/easy/returns/${id}/`, data),
    delete: (id) => api.delete(`/wholesale/easy/returns/${id}/`),
  },
};

export const wholesalePaymentApi = {
  list: (params) => api.get("/wholesale/payments/", { params }),
  get: (id) => api.get(`/wholesale/payments/${id}/`),
  create: (data, idempotencyKey) => api.post("/wholesale/payments/", data, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} }),
  update: (id, data) => api.patch(`/wholesale/payments/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/payments/${id}/`),
};

export const wholesaleReturnApi = {
  list: (params) => api.get("/wholesale/returns/", { params }),
  get: (id) => api.get(`/wholesale/returns/${id}/`),
  create: (data, idempotencyKey) => api.post("/wholesale/returns/", data, { headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {} }),
  update: (id, data) => api.patch(`/wholesale/returns/${id}/`, data),
  delete: (id) => api.delete(`/wholesale/returns/${id}/`),
};

export const wholesaleReportApi = {
  summary: (params) => api.get("/wholesale/summary/", { params }),
  exportSummary: (params) => downloadFile("/wholesale/summary/export/", params, "wholesale-all-parties-summary.xlsx"),
  reports: (params) => api.get("/wholesale/reports/", { params }),
  export: (params) => downloadFile("/wholesale/reports/export/", params, "wholesale-report.xlsx"),
};

export const showroomStockApi = {
  list: (params) => api.get("/inventory/showroom-stocks/", { params }),
  listAll: (params) => fetchAllPages("/inventory/showroom-stocks/", params),
};

export const stockTransferApi = {
  list: (params) => api.get("/inventory/transfers/", { params }),
  listAll: (params) => fetchAllPages("/inventory/transfers/", params),
  create: (data) => api.post("/inventory/transfers/", data),
  update: (id, data) => api.patch(`/inventory/transfers/${id}/`, data),
  delete: (id) => api.delete(`/inventory/transfers/${id}/`),
  summary: (params) => api.get("/inventory/transfers/summary/", { params }),

  receive: (data) => api.post("/inventory/transfers/", { ...data, transfer_type: "receive" }),
  sell: (data) => api.post("/inventory/transfers/", { ...data, transfer_type: "sale" }),
  return: (data) => api.post("/inventory/transfers/", { ...data, transfer_type: "return" }),
};

export const balanceApi = {
  list: (params) => api.get("/inventory/balances/", { params }),
  create: (data) => api.post("/inventory/balances/", data),
  update: (id, data) => api.patch(`/inventory/balances/${id}/`, data),
  delete: (id) => api.delete(`/inventory/balances/${id}/`),
};

export const reportApi = {
  dashboard: (params) => api.get("/reports/dashboard/", { params }),
  daily: (params) => api.get("/reports/daily/", { params }),
  monthly: (params) => api.get("/reports/monthly/", { params }),
  exportDaily: (params, filename) => downloadFile("/reports/export/daily/", params, filename),
  exportMonthly: (params, filename) => downloadFile("/reports/export/monthly/", params, filename),
};

export const assistantApi = {
  info: () => api.get("/assistant/chat/"),
  chat: (question, context = "") => api.post("/assistant/chat/", { question, context }, { timeout: 30000 }),
};

async function downloadFile(path, params, filename, client = api) {
  const response = await client.get(path, { params, responseType: "blob" });
  const url = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", filename || "report.xlsx");
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const onlineCategoryApi = {
  listAll: () => fetchAllPages("/products/online-categories/"),
  create: data => api.post("/products/online-categories/", data),
  update: (id, data) => api.patch(`/products/online-categories/${id}/`, data),
  delete: id => api.delete(`/products/online-categories/${id}/`),
};
export const ecommerceApi = {
  workspace: () => api.get("/ecommerce/workspace/"),
  dashboard: () => api.get("/ecommerce/dashboard/"),
  options: module => api.get("/ecommerce/options/", { params: { module } }),
  list: (module, params) => api.get(`/ecommerce/${module}/`, { params }),
  create: (module, data) => api.post(`/ecommerce/${module}/`, data),
  update: (module, id, data) => api.patch(`/ecommerce/${module}/${id}/`, data),
  remove: (module, id) => api.delete(`/ecommerce/${module}/${id}/`),
  preferences: () => api.get("/ecommerce/preferences/"),
  savePreferences: data => api.patch("/ecommerce/preferences/", data),
  public: path => api.get("/ecommerce/public/", { params: { path } }),
  subscribeToNewsletter: email => api.post("/ecommerce/newsletter/", { email }),
  help: () => api.get("/ecommerce/help/"),
  submitHelp: data => api.post("/ecommerce/help/", data),
};
