export const roles = {
  admin: "Main admin",
  production: "Production manager",
  marketing: "Digital marketing manager",
  showroom: "Showroom manager",
  moderator: "Moderator",
};

const active = ["is_active", "Active", "checkbox", true];
const name = ["name", "Name"];
const phone = ["phone", "Phone", "optional"];
const attribution = [["created_by", "Created by"], ["updated_by", "Updated by"]];

export const sections = {
  accounts: {
    group: "Administration", title: "Staff accounts", singular: "account", icon: "users",
    fields: [
      ["display_name", "Full name"], ["username", "Username"], ["role", "Role", "role"],
      ["manager", "Digital marketing manager", "relation", "", "accounts"],
      ["password", "Password", "password"], active,
    ],
    columns: [["display_name", "Name"], ["username", "Username"], ["role", "Role"], ["manager_name", "Manager"], ["is_active", "Status"], ...attribution],
  },
  employees: {
    group: "People", title: "Employees", singular: "employee", icon: "users",
    fields: [name, phone, ["job_title", "Job title", "optional"], ["is_cutting_master", "Cutting master", "checkbox"], active],
    columns: [["name", "Name"], ["job_title", "Job title"], ["phone", "Phone"], ["is_cutting_master", "Cutting master"], ["is_active", "Status"], ...attribution],
  },
  "sewing-operators": {
    group: "People", title: "Sewing operators", singular: "sewing operator", icon: "scissors",
    fields: [name, phone, ["piece_rate", "Rate per piece (BDT)", "decimal"], active],
    columns: [["name", "Name"], ["phone", "Phone"], ["piece_rate", "Rate per piece", "money"], ["is_active", "Status"], ...attribution],
  },
  products: {
    group: "Production", title: "Products", singular: "product", icon: "box",
    fields: [name, ["description", "Description", "textarea"]],
    columns: [["code", "Product code"], ["name", "Product"], ["description", "Description"], ...attribution],
  },
  "fabric-purchases": {
    group: "Production", title: "Fabric purchases", singular: "fabric purchase", icon: "layers",
    fields: [
      ["supplier", "Supplier"], ["fabric", "Fabric"], ["bale_number", "Bale number"],
      ["quantity", "Purchased quantity", "decimal"], ["unit", "Unit", "text", "yards"],
      ["rate", "Bale rate per unit (BDT)", "decimal"], ["gst_percent", "GST (%)", "decimal", "0"],
      ["purchase_date", "Purchase date", "date"],
    ],
    columns: [
      ["bale_number", "Bale"], ["fabric", "Fabric"], ["supplier", "Supplier"], ["purchase_date", "Date"],
      ["quantity", "Purchased", "quantity"], ["available", "Available", "quantity"], ["rate", "Unit rate", "money"],
      ["gst_amount", "GST", "money"], ["total_cost", "Purchase cost", "money"], ...attribution,
    ],
  },
  "production-lots": {
    group: "Production", title: "Production lots", singular: "production lot", icon: "scissors",
    fields: [
      ["product", "Product", "relation", "", "products"],
      ["fabric_purchase", "Fabric bale", "relation", "", "fabric-purchases"],
      ["fabric_used", "Fabric used (in bale unit)", "decimal"], ["cutting_master", "Cutting master", "relation", "", "employees"],
      ["cut_pieces", "Cut pieces", "integer"], ["sewing_operator", "Sewing operator", "relation", "", "sewing-operators"],
      ["sewn_pieces", "Sewn pieces", "integer", "0"],
    ],
    columns: [
      ["code", "Lot code"], ["product_code", "Product code"], ["bale_number", "Bale"],
      ["fabric_used", "Fabric used", "quantity"], ["cutting_master_name", "Cutting master"], ["cut_pieces", "Cut"],
      ["sewing_operator_name", "Operator"], ["sewn_pieces", "Sewn"], ["sewing_rate", "Piece rate", "money"],
      ["planned_sewing_cost", "Planned sewing", "money"], ["sewing_cost", "Sewing cost", "money"],
      ["fabric_cost", "Fabric cost", "money"], ["total_cost", "Lot cost", "money"], ...attribution,
    ],
  },
  audit: {
    group: "Administration", title: "Activity log", singular: "activity", icon: "history", readOnly: true,
    columns: [
      ["created_at", "Date and time", "timestamp"], ["actor_name", "Account"], ["actor_role", "Role"],
      ["action", "Action"], ["section", "Section"], ["record_label", "Record"],
    ],
  },
};

sections["cutting-staff"] = { ...sections.employees, title: "Cutting staff", endpoint: "employees" };

export const access = {
  admin: Object.keys(sections),
  production: ["employees", "sewing-operators", "products", "fabric-purchases", "production-lots", "audit"],
  marketing: ["accounts", "audit"],
  showroom: [],
  moderator: [],
};
