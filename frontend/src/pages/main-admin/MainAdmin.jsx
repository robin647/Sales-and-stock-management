import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import EmployeeManagement from "../admin/EmployeeManagement";
import ThemeSelect from "../../components/ThemeSelect";
import { createEmployeeApi } from "../../api/endpoints";
import { clearPortalSession, portalApi as api, portalPaths, portalToken, signInToPortal } from "./portal";
import { access, roles, sections } from "./sections";
import "./main-admin.css";

const payrollApi = createEmployeeApi(api, "/payroll");

const money = new Intl.NumberFormat("en-BD", { style: "currency", currency: "BDT" });
const dateTime = new Intl.DateTimeFormat("en-BD", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });
const paths = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-4 M17 3a4 4 0 0 1 0 8",
  scissors: "M9 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M9 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M8 9l13 12 M8 15L21 3",
  box: "M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5 M12 12v10",
  layers: "m12 2 10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5",
  history: "M3 12a9 9 0 1 1 3 7 M3 4v8h8 M12 7v5l3 2",
  search: "M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0 M15 15l5 5",
  logout: "M10 3H4v18h6 M9 12h12m-4-4 4 4-4 4",
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={paths[name]} /></svg>;
}

function apiError(error) {
  const data = error.response?.data;
  if (data?.errors) return Object.values(data.errors).flat().join(" ");
  return data?.detail || "Could not reach the main admin workspace. Try again.";
}

function useRecords(section, page, search, lookup, version) {
  const [state, setState] = useState({ rows: [], count: 0, loading: true, error: "" });
  useEffect(() => {
    const controller = new AbortController();
    setState({ rows: [], count: 0, error: "", loading: true });
    api.get(`/${section}/`, {
      params: { page, search, lookup }, signal: controller.signal,
    }).then(({ data }) => {
      setState({ rows: data.results, count: data.count, loading: false, error: "" });
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ rows: [], count: 0, loading: false, error: apiError(error) });
    });
    return () => controller.abort();
  }, [section, page, search, lookup, version]);
  return state;
}

function SignIn({ onSignIn, role }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const account = await signInToPortal(role, Object.fromEntries(new FormData(event.currentTarget)));
      onSignIn(account);
      navigate(portalPaths[role], { replace: true });
    } catch (error) {
      setError(apiError(error));
    } finally {
      setBusy(false);
    }
  }
  return <main className="ma-signin">
    <section className="ma-login-brand"><Brand /><div><h1>Showroom<br />operations</h1><p>Staff accounts, fabric purchasing and production tracking.</p></div></section>
    <section className="ma-login-form">
      <form onSubmit={submit} className="ma-form">
        <h2>{roles[role]} sign in</h2>
        {role === "admin" && <p>Use your existing admin username and password.</p>}
        <label>Username<input name="username" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p className="ma-error" role="alert">{error}</p>}
        <button className="ma-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </section>
  </main>;
}

function Brand() {
  return <div className="ma-brand"><span aria-hidden="true">M</span><strong>Mahir Sherwani</strong></div>;
}

function relationLabel(row) {
  if (row.bale_number) return `${row.bale_number} · ${row.fabric} · ${row.available} ${row.unit} available`;
  if (row.code) return `${row.code} · ${row.name}`;
  return row.display_name ? `${row.display_name} (@${row.username})` : row.name;
}

function Relation({ field, target, value, change, optional }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const { rows, loading, error } = useRecords(target, 1, query, field);
  useEffect(() => {
    const timeout = setTimeout(() => setQuery(search), 250);
    return () => clearTimeout(timeout);
  }, [search]);
  useEffect(() => {
    if (!value) return;
    const controller = new AbortController();
    api.get(`/${target}/${value}/`, { signal: controller.signal })
      .then(({ data }) => setSelected(data)).catch(() => {});
    return () => controller.abort();
  }, [target, value]);
  return <div className="ma-relation">
    <input aria-label="Search choices" type="search" placeholder="Search choices" value={search} onChange={(event) => setSearch(event.target.value)} />
    <select required={!optional} value={value} onChange={(event) => change(event.target.value)}>
      <option value="">{optional ? "Unassigned" : "Select an option"}</option>
      {value && !rows.some((row) => String(row.id) === String(value)) &&
        <option value={value}>{String(selected?.id) === String(value) ? relationLabel(selected) : `#${value}`}</option>}
      {rows.map((row) => <option key={row.id} value={row.id}>{relationLabel(row)}</option>)}
    </select>
    {loading && <small>Loading choices…</small>}
    {error && <small className="ma-error" role="alert">{error}</small>}
  </div>;
}

function Editor({ section, record, account, close, saved }) {
  const config = sections[section];
  const endpoint = config.endpoint || section;
  const [values, setValues] = useState(() => Object.fromEntries(config.fields.map(([key, , type, initial]) => [
    key, record?.[key] ?? (type === "checkbox" ? Boolean(initial) : initial ?? ""),
  ])));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const role = account.role === "marketing" ? "moderator" : values.role;
  function change(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }
  async function submit(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const data = { ...values };
    if (section === "accounts") {
      data.role = role;
      data.manager = account.role === "marketing" || role !== "moderator" ? null : data.manager;
      if (!data.password && record) delete data.password;
    }
    if (section === "fabric-purchases" && !data.purchase_date) delete data.purchase_date;
    if (section === "production-lots" && !data.sewing_operator) data.sewing_operator = null;
    try {
      if (record) await api.patch(`/${endpoint}/${record.id}/`, data);
      else await api.post(`/${endpoint}/`, data);
      saved();
    } catch (error) {
      setError(apiError(error));
    } finally {
      setSaving(false);
    }
  }
  return <section className="ma-panel ma-editor" aria-labelledby="ma-editor-title">
    <div className="ma-panel-heading">
      <h2 id="ma-editor-title">{record ? "Edit" : "Add"} {config.singular}</h2>
      <button className="ma-secondary" onClick={close} disabled={saving}>Cancel</button>
    </div>
    <form onSubmit={submit} className="ma-form">
      <div className="ma-fields">{config.fields.map(([key, label, type, , target]) => {
        if (key === "manager" && (role !== "moderator" || account.role === "marketing")) return null;
        const value = values[key];
        const set = (next) => change(key, next);
        if (type === "checkbox") return <label className="ma-check" key={key}><input type="checkbox" checked={value} onChange={(event) => set(event.target.checked)} />{label}</label>;
        return <label key={key}>{label}{type === "password" && record && " (optional)"}
          {type === "relation" ? <Relation field={key} target={target} value={value} change={set} optional={key === "sewing_operator"} />
            : type === "role" ? <select required disabled={Boolean(record) || account.role === "marketing"} value={role} onChange={(event) => set(event.target.value)}>
              <option value="">Select a role</option>
              {Object.entries(roles).filter(([role]) => role !== "admin").map(([role, title]) => <option key={role} value={role}>{title}</option>)}
            </select>
            : type === "textarea" ? <textarea value={value} onChange={(event) => set(event.target.value)} />
            : <input
              value={value} onChange={(event) => set(event.target.value)}
              type={["decimal", "integer"].includes(type) ? "number" : ["password", "date"].includes(type) ? type : "text"}
              step={type === "decimal" ? "0.01" : type === "integer" ? "1" : undefined}
              min={["decimal", "integer"].includes(type) ? (["quantity", "fabric_used"].includes(key) ? "0.01" : key === "cut_pieces" ? "1" : "0") : undefined}
              max={key === "gst_percent" ? "100" : undefined}
              required={type !== "optional" && type !== "date" && !(type === "password" && record)}
              autoComplete={type === "password" ? "new-password" : undefined}
            />}
        </label>;
      })}</div>
      {error && <p className="ma-error" role="alert">{error}</p>}
      <button className="ma-primary" disabled={saving}>{saving ? "Saving…" : record ? "Save changes" : `Create ${config.singular}`}</button>
    </form>
  </section>;
}

function Cell({ row, column: [key, , type] }) {
  const value = row[key];
  if (value === null || value === undefined || value === "") return "—";
  if (type === "money") return money.format(value);
  if (type === "timestamp") return dateTime.format(new Date(value));
  if (type === "quantity") return `${value} ${row.unit || row.fabric_unit}`;
  if (key === "role" || key === "actor_role") return roles[value];
  if (key === "section") return value === "payroll" ? "Employee Management" : sections[value]?.title || value;
  if (key === "is_active") return <span className={value ? "ma-active" : "ma-inactive"}>{value ? "Active" : "Inactive"}</span>;
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "code" || key === "product_code") return <code>{value}</code>;
  return value;
}

function Register({ section, account }) {
  const config = sections[section];
  const endpoint = config.endpoint || section;
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [editor, setEditor] = useState(null);
  const { rows, count, loading, error } = useRecords(endpoint, page, search, undefined, version);
  const lastPage = Math.max(1, Math.ceil(count / 20));
  return <>
    <header className="ma-page-heading"><h1>{account.role === "marketing" && section === "accounts" ? "Moderators" : config.title}</h1>
      {!config.readOnly && <button className="ma-primary" onClick={() => setEditor({ record: null })}>+ Add {account.role === "marketing" ? "moderator" : config.singular}</button>}
    </header>
    {editor && <Editor key={editor.record?.id || "new"} section={section} account={account} record={editor.record}
      close={() => setEditor(null)} saved={() => { setEditor(null); setVersion((value) => value + 1); }} />}
    <section className="ma-panel">
      <form className="ma-search" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(draft.trim()); }}>
        <Icon name="search" />
        <input type="search" aria-label={`Search ${config.title.toLowerCase()}`} placeholder={section === "production-lots" ? "Search by product code, lot code or bale" : `Search ${config.title.toLowerCase()}`} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <button className="ma-secondary">Search</button>
      </form>
      {error ? <p className="ma-empty ma-error" role="alert">{error} <button className="ma-secondary" onClick={() => setVersion((value) => value + 1)}>Retry</button></p>
        : loading ? <p className="ma-empty" role="status">Loading records…</p>
        : !rows.length ? <p className="ma-empty">{search ? "No matching records." : "No records yet."}</p>
        : <div className="ma-table-wrap"><table><thead><tr>
          {config.columns.map(([key, label]) => <th key={key} scope="col">{label}</th>)}
          {!config.readOnly && <th scope="col">Actions</th>}
        </tr></thead><tbody>
          {rows.map((row) => <tr key={row.id}>
            {config.columns.map((column) => <td key={column[0]}><Cell row={row} column={column} /></td>)}
            {!config.readOnly && <td>{row.role !== "admin" && <button className="ma-secondary" aria-label={`Edit ${row.code || row.bale_number || row.display_name || row.name}`} onClick={() => setEditor({ record: row })}>Edit</button>}</td>}
          </tr>)}
        </tbody></table></div>}
      <div className="ma-pagination">
        <span>{loading ? "Loading…" : `${count} ${count === 1 ? "record" : "records"}`}</span>
        <button className="ma-secondary" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Previous</button>
        <span>{page} / {loading ? "…" : lastPage}</span>
        <button className="ma-secondary" disabled={page >= lastPage || loading} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  </>;
}

function Overview({ account, items }) {
  const [counts, setCounts] = useState({});
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");
  const canViewProduction = items.includes("production-lots");
  useEffect(() => {
    const controller = new AbortController();
    if (canViewProduction) {
      api.get("/production-summary/", { signal: controller.signal })
        .then(({ data }) => setSummary(data))
        .catch((error) => { if (!controller.signal.aborted) setSummaryError(apiError(error)); });
    }
    items.filter((key) => key !== "audit" && !(account.role === "admin" && key === "employees")).forEach((key) => {
      const endpoint = sections[key].endpoint || key;
      api.get(`/${endpoint}/`, { params: { page_size: 1 }, signal: controller.signal })
        .then(({ data }) => setCounts((current) => ({ ...current, [key]: data.count })))
        .catch(() => {});
    });
    return () => controller.abort();
  }, [items, canViewProduction, account.role]);
  return <>
    <header className="ma-page-heading"><div><h1>Overview</h1><p>Welcome, {account.display_name}.</p></div></header>
    {summaryError && <p className="ma-empty ma-error" role="alert">{summaryError}</p>}
    {summary && <div className="ma-cards ma-metrics" aria-label="Production totals">
      {[
        ["Fabric spend", money.format(summary.fabric_spend)],
        ["Cut pieces", summary.cut_pieces],
        ["Sewn pieces", summary.sewn_pieces],
        ["Sewing cost", money.format(summary.sewing_cost)],
      ].map(([label, number]) => <div key={label} className="ma-card"><span>{label}</span><strong>{number}</strong></div>)}
    </div>}
    <div className="ma-cards">{items.map((key) => <NavLink key={key} to={key} className="ma-card">
      <span className="ma-card-icon"><Icon name={sections[key].icon} /></span>
      <strong>{account.role === "marketing" && key === "accounts" ? "Moderators" : account.role === "admin" && key === "employees" ? "Employee Management" : sections[key].title}</strong>
      {counts[key] !== undefined && <span>{counts[key]} {counts[key] === 1 ? "record" : "records"}</span>}
    </NavLink>)}</div>
    {!items.length && <p className="ma-panel ma-empty">Your {account.role_label.toLowerCase()} account is active. Workspace tools will appear here when assigned to your role.</p>}
  </>;
}

export default function MainAdmin({ role = "admin" }) {
  const [account, setAccount] = useState(null);
  const [loading, setLoading] = useState(Boolean(portalToken(role)));
  const [sessionError, setSessionError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const ended = (event) => {
      if (event.detail === role) { setAccount(null); setSessionError(""); }
    };
    window.addEventListener("main-admin-session-ended", ended);
    if (portalToken(role)) {
      api.get("/session/", { signal: controller.signal })
        .then(({ data }) => setAccount(data))
        .catch((error) => {
          if (!controller.signal.aborted && error.response?.status !== 401) setSessionError(apiError(error));
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    } else setLoading(false);
    return () => {
      controller.abort();
      window.removeEventListener("main-admin-session-ended", ended);
    };
  }, [attempt, role]);
  async function signOut() {
    try {
      await api.delete("/session/");
    } catch (error) {
      if (error.response?.status !== 401) {
        setSessionError(apiError(error));
        return;
      }
    }
    clearPortalSession(role);
    setAccount(null);
    setSessionError("");
  }

  if (loading) return <main className="ma-root ma-empty" role="status">Opening workspace…</main>;
  if (!account && sessionError) return <main className="ma-root ma-empty"><p role="alert">{sessionError}</p>
    <button className="ma-secondary" onClick={() => { setSessionError(""); setLoading(true); setAttempt(attempt + 1); }}>Retry</button>
  </main>;
  if (!account) return <div className="ma-root"><SignIn role={role} onSignIn={setAccount} /></div>;

  const items = access[account.role] || [];
  const groups = [...new Set(items.map((key) => sections[key].group))];
  return <div className="ma-root ma-shell">
    <aside className="ma-sidebar">
      <Brand />
      <nav aria-label="Main admin sections">
        <NavLink end to={portalPaths[role]}><Icon name="grid" /> Overview</NavLink>
        {groups.map((group) => <div className="ma-nav-group" key={group}>
          <p>{group}</p>
          {items.filter((key) => sections[key].group === group).map((key) => <NavLink key={key} to={`${portalPaths[role]}/${key}`}>
            <Icon name={sections[key].icon} />{account.role === "marketing" && key === "accounts" ? "Moderators" : role === "admin" && key === "employees" ? "Employee Management" : sections[key].title}
          </NavLink>)}
        </div>)}
        {role === "admin" && <div className="ma-nav-group">
          <p>Staff portals</p>
          <Link to={portalPaths.production}>Production manager</Link>
          <Link to={portalPaths.marketing}>Digital marketing manager</Link>
          <Link to="/showroom">Showroom</Link>
          <Link to="/moderator">Moderator</Link>
        </div>}
      </nav>
    </aside>
    <div className="ma-body">
      <div className="ma-topbar">
        <div><strong>{account.display_name}</strong><span>{account.role_label}</span></div>
        {role === "admin" && <ThemeSelect />}
        <button className="ma-secondary" onClick={signOut}><Icon name="logout" />Sign out</button>
      </div>
      <main className="ma-content">
        {sessionError && <p className="ma-error" role="alert">{sessionError}</p>}
        <Routes>
          <Route index element={<Overview account={account} items={items} />} />
          {items.map((key) => <Route key={key} path={key} element={
            role === "admin" && key === "employees"
              ? <div className="ma-payroll admin-shell"><div className="app-content"><EmployeeManagement employeeApi={payrollApi} showAttribution /></div></div>
              : <Register key={key} section={key} account={account} />
          } />)}
          <Route path="*" element={<Navigate replace to={portalPaths[role]} />} />
        </Routes>
      </main>
    </div>
  </div>;
}
