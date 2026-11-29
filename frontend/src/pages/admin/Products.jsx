import TableActionMenu from "../../components/TableActionMenu.jsx";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { categoryApi, fetchAllPages, productApi, onlineProductApi, onlineCategoryApi, ecommerceApi } from "../../api/endpoints";
import { errorMessage } from "../../utils/apiError";
import "./commerce.css";

const BarcodeLabels = lazy(() => import("../../components/BarcodeLabels.jsx"));

const blank = { name: "", code: "", category: "", size: "", color: "", selling_price: "", discount_price: "", description: "", fabric: "", size_guide: "", image_url: "", initial_stock: "0", online_brand: "", online_vendor: "", is_active: true, is_featured: false, online_enabled: true };
const money = (value) => "৳" + Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 2 });

function CatalogPhoto({ product, src, alt, placeholder }) {
  const [privateUrl, setPrivateUrl] = useState("");
  const needsAuth = Boolean(product?.has_stored_photo && (!product.online_enabled || !product.is_active) && src === product.image);
  const id = product?.id;

  useEffect(() => {
    if (!needsAuth) return;
    let active = true;
    let url;
    setPrivateUrl("");
    onlineProductApi.photo(id).then(({ data }) => {
      if (!active) return;
      url = URL.createObjectURL(data);
      setPrivateUrl(url);
    }).catch(() => {});
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [needsAuth, id, src]);

  const imageUrl = needsAuth ? privateUrl : src;
  return imageUrl ? <img src={imageUrl} alt={alt} /> : placeholder;
}

export default function Products({ online = false, initialTab = "products", readOnly = false, canAllocate = true }) {
  const catalogApi = online ? onlineProductApi : productApi;
  const catalogCategories = online ? onlineCategoryApi : categoryApi;
  const [catalogOptions, setCatalogOptions] = useState({});
  useEffect(() => { if (online) ecommerceApi.options("products").then(res => setCatalogOptions(res.data)).catch(() => {}); }, [online]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [tab, setTab] = useState(initialTab);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [editor, setEditor] = useState(false);
  const [saving, setSaving] = useState(false);
  const [discountMode, setDiscountMode] = useState("price");
  const [percent, setPercent] = useState("");
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [removeImage, setRemoveImage] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryId, setCategoryId] = useState(null);
  const [stocks, setStocks] = useState([]);
  const [showStocks, setShowStocks] = useState(false);
  const nameInput = useRef(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [barcodeProducts, setBarcodeProducts] = useState(null);
  const [mainProducts, setMainProducts] = useState([]);
  const [sourceProduct, setSourceProduct] = useState("");
  const [sourceQuery, setSourceQuery] = useState("");
  const [sourceLot, setSourceLot] = useState("");
  const [allocationQuantity, setAllocationQuantity] = useState("");
  const [stockEditor, setStockEditor] = useState(false);
  const [linkedSource, setLinkedSource] = useState(null);
  const [returningStock, setReturningStock] = useState(false);
  const [movements, setMovements] = useState([]);
  const [movementError, setMovementError] = useState("");
  const movementRequest = useRef(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceError, setSourceError] = useState("");

  const selectingStock = online && editor && canAllocate && !readOnly && (!editing || stockEditor);
  const selectedSource = mainProducts.find(item => String(item.id) === sourceProduct);
  const selectedLot = selectedSource?.lots.find(lot => String(lot.id) === sourceLot);
  const allocationLimit = returningStock ? products.find(product => product.id === editing)?.online_quantity ?? 0 :
    selectedSource ? Math.min(selectedSource.factory_quantity, selectedLot?.available ?? Infinity) : undefined;

  useEffect(() => {
    if (!selectingStock || !editing) return;
    let active = true;
    onlineProductApi.stockMovements(editing).then(({ data }) => { if (active) setMovements(data.results || data); })
      .catch(err => { if (active) setMovementError(errorMessage(err)); });
    return () => { active = false; };
  }, [selectingStock, editing]);

  useEffect(() => {
    if (!selectingStock) return;
    let active = true;
    setSourceLoading(true);
    setSourceError("");
    const timer = setTimeout(() => {
      onlineProductApi.mainStock(linkedSource ? { product: linkedSource } : { search: sourceQuery })
        .then(({ data }) => {
          if (!active) return;
          setMainProducts(rows => [...rows.filter(row => String(row.id) === sourceProduct && !data.some(item => item.id === row.id)), ...data]);
        })
        .catch(err => { if (active) setSourceError(errorMessage(err)); })
        .finally(() => { if (active) setSourceLoading(false); });
    }, 230);
    return () => { active = false; clearTimeout(timer); };
  }, [selectingStock, sourceQuery, sourceProduct, linkedSource]);

  function selectMainProduct(id) {
    setError("");
    setSourceProduct(id);
    setSourceLot("");
    const product = mainProducts.find(item => String(item.id) === id);
    if (editing) {
      const exactLot = product?.lots.find(lot => lot.number && lot.number.toLowerCase() === sourceQuery.trim().toLowerCase());
      setSourceLot(exactLot ? String(exactLot.id) : "");
      return;
    }
    if (product?.listing) {
      const existing = products.find(row => row.id === product.listing);
      if (existing) {
        openEditor(existing, true);
        const exactLot = product.lots.find(lot => lot.number && lot.number.toLowerCase() === sourceQuery.trim().toLowerCase());
        setSourceLot(exactLot ? String(exactLot.id) : "");
        return;
      }
    }
    if (product) {
      const exactLot = product.lots.find(lot => lot.number && lot.number.toLowerCase() === sourceQuery.trim().toLowerCase());
      setSourceLot(exactLot ? String(exactLot.id) : "");
    }
    const category = categories.find(row => row.name === product?.category_name);
    setForm(product ? { ...blank, name: product.name, category: category?.id || `main:${product.category}`, size: product.size,
      color: product.color, description: product.description, fabric: product.fabric, size_guide: product.size_guide, online_enabled: false }
      : { ...blank, category: categories[0]?.id || "", online_enabled: !online });
    setImage(null); setPreview(""); setRemoveImage(false);
    setDiscountMode("price"); setPercent("");
  }

  async function allocateStock() {
    if (readOnly || !canAllocate || (!selectedSource && !returningStock)) return;
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...(!returningStock ? { source_product: selectedSource.id } : {}),
        quantity: Number(allocationQuantity), return_to_main: returningStock,
        ...(!returningStock && sourceLot ? { lot: Number(sourceLot) } : {}),
      };
      const signature = JSON.stringify([editing, payload]);
      if (movementRequest.current?.signature !== signature) movementRequest.current = { signature, key: crypto.randomUUID() };
      await onlineProductApi.allocateStock(editing, { ...payload, request_key: movementRequest.current.key });
      movementRequest.current = null;
      setEditor(false);
      setNotice(returningStock ? "Unused stock returned to Main Stock." : "Stock moved from Main Stock to the online listing.");
      await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  }

  async function load() {
    setLoading(true); setError("");
    try {
      const [rows, cats] = await Promise.all([catalogApi.listAll(), catalogCategories.listAll()]);
      setProducts(rows); setCategories(cats);
    } catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [online]);
  useEffect(() => {
    if (!image) return;
    const url = URL.createObjectURL(image); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  useEffect(() => { if (editor) nameInput.current?.focus(); }, [editor]);
  const rows = useMemo(() => products.filter((p) => (!filter || String(p.category) === filter) && (!status || (status === "active" ? p.is_active : !p.is_active)) && (p.name + " " + p.code + " " + p.size + " " + p.color).toLowerCase().includes(query.toLowerCase())), [products, filter, status, query]);
  const regular = Number(form.selling_price || 0);
  const offer = discountMode === "percent" && Number(percent) > 0 ? Math.round(regular * (1 - Number(percent) / 100) * 100) / 100 : discountMode === "price" && form.discount_price !== "" ? Number(form.discount_price) : regular;
  function openBarcodes(chosen) {
    if (!chosen.length) return;
    const duplicate = chosen.find(product => product.code && products.some(other => other.id !== product.id && other.code?.trim().toUpperCase() === product.code.trim().toUpperCase()));
    if (duplicate) { setError('Code "' + duplicate.code + '" is shared by multiple products. Edit the product and assign a unique code before printing.'); return; }
    setError(""); setBarcodeProducts(chosen);
  }
  function toggleSelection(id) { setSelectedIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]); }
  function toggleVisibleSelection(checked) { setSelectedIds(current => checked ? [...new Set([...current, ...rows.map(p => p.id)])] : current.filter(id => !rows.some(p => p.id === id))); }
  function openEditor(product = null, allocate = false) {
    setLinkedSource(product?.main_source || null);
    setSourceProduct(product?.main_source ? String(product.main_source) : "");
    setSourceLot(""); setSourceQuery(""); setAllocationQuantity("");
    setStockEditor(allocate); setReturningStock(false); setMovements([]); setMovementError("");
    setEditing(product?.id || null); setForm(product ? { ...blank, ...product, discount_price: product.discount_price ?? "" } : { ...blank, category: categories[0]?.id || "", online_enabled: !online });
    setImage(null); setPreview(product?.image || ""); setRemoveImage(false); setDiscountMode("price"); setPercent(""); setError(""); setEditor(true);
  }
  async function saveProduct(event) {
    event.preventDefault(); if (readOnly) return; setError("");
    if (sourceLoading && sourceProduct && !editing) return;
    if (offer <= 0 && (form.discount_price !== "" || Number(percent) > 0)) { setError("Offer price must be greater than zero."); return; }
    setSaving(true);
    try {
      const data = new FormData();
      if (online && !editing && sourceProduct) {
        data.append("source_product", sourceProduct);
        data.append("allocate_from_main", "true");
        if (sourceLot) data.append("source_lot", sourceLot);
      }
      Object.entries(form).forEach(([key, value]) => {
        if (![...Object.keys(blank)].includes(key) || key === "discount_price" || (editing && key === "initial_stock")) return;
        if (["online_brand", "online_vendor", "image_url", "fabric", "size_guide"].includes(key) && !online) return;
        data.append(key, key === "category" && String(value).startsWith("main:") ? value.slice(5) : value ?? "");
      });
      if (discountMode === "percent") data.append("discount_percentage", percent || "0");
      else data.append("discount_price", form.discount_price);
      if (image) data.append("image", image);
      if (removeImage) data.append("remove_image", "true");
      if (editing) await catalogApi.update(editing, data); else await catalogApi.create(data);
      setEditor(false); setNotice(editing ? "Product updated." : "Product added to your catalog."); await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  }
  async function toggle(product) {
    if (readOnly) return;
    setError("");
    try { await catalogApi.update(product.id, { is_active: !product.is_active }); await load(); }
    catch (err) { setError(errorMessage(err)); }
  }
  async function saveCategory(event) {
    event.preventDefault(); if (readOnly) return; setSaving(true); setError("");
    try {
      if (categoryId) await catalogCategories.update(categoryId, { name: categoryName.trim() }); else await catalogCategories.create({ name: categoryName.trim() });
      setCategoryName(""); setCategoryId(null); setNotice("Category saved."); await load();
    } catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  }
  async function deleteCategory(category) {
    if (readOnly) return;
    if (!window.confirm('Delete empty category "' + category.name + '"?')) return;
    setSaving(true); setError("");
    try { await catalogCategories.delete(category.id); setNotice("Category deleted."); await load(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setSaving(false); }
  }
  async function stockOverview() {
    setError("");
    try { setStocks(await fetchAllPages("/inventory/showroom-stocks/")); setShowStocks(!showStocks); }
    catch (err) { setError(errorMessage(err)); }
  }
  return <div className="commerce">
    {barcodeProducts && <Suspense fallback={<div className="c-alert" role="status">Preparing barcode studio…</div>}><BarcodeLabels products={barcodeProducts} onClose={() => setBarcodeProducts(null)} /></Suspense>}

    <div className="commerce-heading"><div><span className="commerce-kicker">{online ? "ONLINE STORE" : "MAIN INVENTORY"}</span><h1>{online ? "Online products & offers" : "Main products & categories"}</h1><p>{online ? "Find stock by lot number or product code when adding a listing. Set the website price and publish when ready." : "Review factory availability, showroom stock and online availability by product code."}</p></div><div className="commerce-actions"><button className="c-button secondary" onClick={() => setTab("categories")}>+ Category</button><Link className="c-button secondary" to="/shop">View store ↗</Link><button disabled={readOnly} className="c-button" onClick={() => openEditor()}>+ Add product</button></div></div>
    <div className="commerce-stats">{[["Total products", products.length], ["Active products", products.filter(p => p.is_active).length], ["On offer", products.filter(p => p.discount_price !== null).length], ["Categories", categories.length]].map(([title, value]) => <div className="c-stat" key={title}><span>{title}</span><strong>{value}</strong></div>)}</div>
    {error && <div className="c-alert error" role="alert">{error}</div>}{notice && <div className="c-alert" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notification">×</button></div>}
    <div className="commerce-tabs"><button className={tab === "products" ? "selected" : ""} onClick={() => setTab("products")}>All products</button><button className={tab === "categories" ? "selected" : ""} onClick={() => setTab("categories")}>Categories</button><Link to="/easy/admin/online-orders">Online orders →</Link></div>
    {tab === "products" ? <section className="c-panel"><div className="c-toolbar"><input aria-label="Search products" placeholder="Search name, code or size…" value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="Filter category" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select><select aria-label="Filter status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>{online ? <Link className="c-button secondary" to="/easy/admin/online-stock">Manage online stock</Link> : <button type="button" className="c-button secondary" onClick={stockOverview}>Showroom stock</button>}<button type="button" className="c-button" disabled={loading || !products.some(p => selectedIds.includes(p.id))} onClick={() => openBarcodes(products.filter(p => selectedIds.includes(p.id)))}>Print barcodes ({products.filter(p => selectedIds.includes(p.id)).length})</button></div>
      <div className="c-table-wrap"><table className="c-table"><thead><tr><th><input className="c-select-product" type="checkbox" aria-label="Select all visible products" checked={rows.length > 0 && rows.every(p => selectedIds.includes(p.id))} ref={node => { if (node) node.indeterminate = rows.some(p => selectedIds.includes(p.id)) && !rows.every(p => selectedIds.includes(p.id)); }} onChange={e => toggleVisibleSelection(e.target.checked)} /></th><th>Product</th><th>Category / size</th><th>Price</th><th>{online ? "Online stock" : "Factory stock"}</th><th>Visibility</th><th>Actions</th></tr></thead><tbody>{rows.map(p => <tr key={p.id}><td><input className="c-select-product" type="checkbox" aria-label={"Select " + p.name} checked={selectedIds.includes(p.id)} onChange={() => toggleSelection(p.id)} /></td><td><div className="c-product-cell">{online && <CatalogPhoto product={p} src={p.image} alt="" placeholder={<span className="c-image-placeholder">M</span>} />}<div><strong>{p.name}</strong><small>{p.code || "No product code"}{p.is_featured ? " · Featured" : ""}</small></div></div></td><td>{p.category_name}<small>{p.size || "Standard"}{p.color && ` / ${p.color}`}</small></td><td><strong>{money(p.discount_price ?? p.selling_price)}</strong>{p.discount_price !== null && <small><del>{money(p.selling_price)}</del> <span className="c-discount">−{p.discount_percent}%</span></small>}</td><td><span className={p.factory_quantity > 0 ? "c-badge" : "c-badge muted"}>{p.factory_quantity || 0} pcs</span>{!online && <small>Showrooms {p.showroom_quantity || 0} / Online {p.allocated_online_quantity || 0}</small>}</td><td><span className={p.is_active ? "c-badge" : "c-badge muted"}>{p.is_active ? "Active" : "Archived"}</span><small>{online ? (p.online_enabled ? "Published on website" : "Draft - hidden from website") : "Wholesale & showroom"}</small></td><td><TableActionMenu><div className="commerce-actions"><button className="c-text-button" onClick={() => openEditor(p)}>Edit</button><button className="c-text-button" onClick={() => openBarcodes([p])}>Barcode</button>{!online && <button className="c-text-button" onClick={async () => { try { await productApi.copyToOnline(p.id); setNotice("Online listing ready. Open Online Products to edit its details or move stock."); } catch (err) { setError(errorMessage(err)); } }}>Copy to online store</button>}<button disabled={readOnly} className="c-text-button" onClick={() => toggle(p)}>{p.is_active ? "Archive" : "Activate"}</button></div></TableActionMenu></td></tr>)}</tbody></table></div>
      {loading && <p className="c-empty">Loading your catalog…</p>}{!loading && !rows.length && <div className="c-empty"><h3>{products.length ? "No matching products" : "Your collection starts here"}</h3><p>{products.length ? "Try a different search or filter." : "Create a category, then add your first product."}</p><button disabled={readOnly} className="c-button" onClick={() => openEditor()}>+ Add product</button></div>}
      {showStocks && <div className="c-stock-overview"><h3>Existing showroom inventory</h3>{stocks.length ? stocks.map(s => <p key={s.id}>{s.product_name || products.find(p => p.id === s.product)?.name} · {s.showroom_name || s.showroom}: <strong>{s.quantity} pcs</strong></p>) : <p>No showroom stock found.</p>}<Link to="/easy/admin/stock-adjustments">Adjust inventory →</Link></div>}
    </section> : <div className="c-category-layout"><form className="c-panel c-form" onSubmit={saveCategory}><h2>{categoryId ? "Edit category" : "Create a category"}</h2><p>Organise your products so customers can find their favourites.</p><label>Category name<input maxLength={100} required placeholder="e.g. Sherwani" value={categoryName} onChange={e => setCategoryName(e.target.value)} /></label><button className="c-button" disabled={saving}>{saving ? "Saving…" : "Save category"}</button>{categoryId && <button type="button" className="c-text-button" onClick={() => { setCategoryId(null); setCategoryName(""); }}>Cancel edit</button>}</form><div className="c-category-grid">{categories.map(c => <div className="c-panel c-category" key={c.id}><span className="c-category-icon">{c.name[0]}</span><h3>{c.name}</h3><p>{products.filter(p => p.category === c.id).length} products</p><button className="c-text-button" onClick={() => { setCategoryId(c.id); setCategoryName(c.name); }}>Rename category →</button>{!products.some(p => p.category === c.id) && <button className="c-text-button" disabled={saving} onClick={() => deleteCategory(c)}>Delete empty category</button>}</div>)}</div></div>}
    {editor && <div className="c-modal-backdrop"><section className="c-modal" role="dialog" aria-modal="true" aria-labelledby="product-editor-title" onKeyDown={e => { if (e.key === "Escape" && !saving) setEditor(false); }}><div className="c-modal-heading"><div><span className="commerce-kicker">CATALOG STUDIO</span><h2 id="product-editor-title">{editing ? "Edit product" : "Add a new product"}</h2></div><button disabled={saving} aria-label="Close product editor" onClick={() => setEditor(false)}>×</button></div><form className="c-form" onSubmit={saveProduct}><fieldset disabled={readOnly || saving} style={{ display: "contents" }}>
      {selectingStock && <section className="c-panel" style={{ padding: 16 }}>
        <h3>{editing ? "Move stock to this listing" : "Add from Main Stock"}</h3>
        {editing && linkedSource && <label>Direction<select value={returningStock ? "main" : "online"} onChange={event => { setReturningStock(event.target.value === "main"); setAllocationQuantity(""); }}>
          <option value="online">Main to online</option><option value="main">Online to Main</option>
        </select></label>}
        {!linkedSource && <label>Find a product<input type="search" value={sourceQuery} onChange={event => setSourceQuery(event.target.value)} placeholder="Lot number, product code or name" /></label>}
        {!returningStock && <label>Main product<select disabled={sourceLoading || saving || Boolean(linkedSource)} value={sourceProduct} onChange={event => selectMainProduct(event.target.value)}>
          <option value="">{sourceLoading ? "Loading main products..." : editing ? "Choose a matching main product" : "Choose a main product or create a standalone listing"}</option>
          {mainProducts.filter(product => !editing || linkedSource || !product.listing).map(product => <option key={product.id} value={product.id}>{product.code} / {product.name} {product.size} {product.color} / {product.factory_quantity} pcs available{product.listing ? " / Listed" : ""}</option>)}
        </select></label>}
        {sourceError && <p role="alert" className="c-alert error">{sourceError}</p>}
        {selectedSource && !returningStock && <>
          <label>QC-completed lot<select value={sourceLot} onChange={event => setSourceLot(event.target.value)}>
            <option value="">Use available factory stock by product code</option>
            {selectedSource.lots.map(lot => <option key={lot.id} value={lot.id} disabled={!lot.available}>{lot.number || `Lot #${lot.id}`} / {lot.available} pcs eligible / {lot.allocated} moved online</option>)}
          </select></label>
          <p className="c-help">{allocationLimit} pcs available to move. Available Main Stock decreases by the transferred quantity.</p>
        </>}
        {editing && <><label>{returningStock ? "Unreserved quantity to return" : "Quantity to move online"}<input type="number" min="1" max={allocationLimit} step="1" value={allocationQuantity} onChange={event => setAllocationQuantity(event.target.value)} /></label>
          <button type="button" className="c-button" disabled={saving || (!selectedSource && !returningStock) || !Number.isInteger(Number(allocationQuantity)) || Number(allocationQuantity) < 1 || Number(allocationQuantity) > allocationLimit} onClick={allocateStock}>{returningStock ? "Return to Main Stock" : "Move to online stock"}</button>
          {movementError && <p role="alert">{movementError}</p>}
          {movements.length > 0 && <details><summary>Recent stock movements</summary><ul>{movements.map(movement => <li key={movement.id}>{movement.quantity} pcs {movement.returned_to_main ? "returned to Main" : "moved online"}{movement.lot && ` / Lot ${movement.lot}`} / {new Date(movement.created_at).toLocaleDateString("en-BD")}</li>)}</ul></details>}
        </>}
      </section>}
      {error && <div className="c-alert error" role="alert">{error}</div>}<div className="c-editor-grid"><div><h3>Product details</h3><label>Product name<input ref={nameInput} required maxLength={150} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} /></label><div className="c-form-grid"><label>Product code<input maxLength={64} readOnly={!editing} placeholder={editing ? "Leave blank to generate a code" : "Auto generated on save"} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} /></label><label>Size<input maxLength={30} placeholder="M, L, XL…" readOnly={Boolean(sourceProduct && (!editing || linkedSource))} value={form.size} onChange={e => setForm({ ...form, size: e.target.value })} /></label><label>Color<input maxLength={60} readOnly={Boolean(sourceProduct && (!editing || linkedSource))} value={form.color} onChange={event => setForm({ ...form, color: event.target.value })} /></label></div><label>Category<select required value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Select category</option>{String(form.category).startsWith("main:") && <option value={form.category}>{selectedSource?.category_name}</option>}{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>{!categories.length && !selectedSource && <p>Create a category in the Categories tab first.</p>}<label>Description<textarea rows={4} maxLength={10000} placeholder="Fabric, fit, details and care instructions…" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>{online && <><label>Fabric<input maxLength={180} value={form.fabric} onChange={event => setForm({ ...form, fabric: event.target.value })} /></label><label>Size guide<textarea rows={3} maxLength={5000} value={form.size_guide} placeholder="Measurements and fit notes" onChange={event => setForm({ ...form, size_guide: event.target.value })} /></label></>}{online && <div className="c-form-grid">{[["online_brand", "Brand"], ["online_vendor", "Vendor"]].map(([key, label]) => <label key={key}>{label}<select value={form[key] || ""} onChange={event => setForm({ ...form, [key]: event.target.value })}><option value="">Store collection</option>{(catalogOptions[key] || []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>)}</div>}<h3>Pricing</h3><div className="c-form-grid"><label>Regular sale price (৳)<input required type="number" min="0" step="0.01" value={form.selling_price} onChange={e => setForm({ ...form, selling_price: e.target.value })} /></label><label>Discount type<select value={discountMode} onChange={e => setDiscountMode(e.target.value)}><option value="price">Set offer price</option><option value="percent">Percentage off</option></select></label></div>{discountMode === "price" ? <label>Discount price (৳) · optional<input type="number" min="0.01" step="0.01" value={form.discount_price} onChange={e => setForm({ ...form, discount_price: e.target.value })} placeholder="Leave empty for regular price" /></label> : <label>Discount (%)<input type="number" min="0" max="99.99" step="0.01" value={percent} onChange={e => setPercent(e.target.value)} /></label>}<div className="c-price-preview"><span>Customer pays</span><strong>{money(offer)}</strong><small>Saving {money(Math.max(0, regular - offer))}</small></div></div><div>{online && <><h3>Product image</h3><div className="c-image-preview"><CatalogPhoto key={editing || "new"} product={products.find(product => product.id === editing)} src={preview} alt="Product preview" placeholder={<span>Your product photo</span>} /></div><label>Upload photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { setImage(e.target.files?.[0] || null); setRemoveImage(false); }} /></label><p className="c-help">JPG, PNG or WebP, up to 3 MB. Optimised images are saved with your catalog.</p><label>Or use an image URL<input type="url" placeholder="https://…" value={form.image_url} onChange={e => { setRemoveImage(false); setForm({ ...form, image_url: e.target.value }); if (!image) setPreview(e.target.value); }} /></label>{preview && <button type="button" className="c-text-button" onClick={() => { setPreview(""); setImage(null); setRemoveImage(true); setForm({ ...form, image_url: "" }); }}>Remove current image</button>}</>}<h3>Stock & visibility</h3>{!editing ? <label>{online ? sourceProduct ? "Quantity to move online" : "Initial online stock" : "Initial factory stock"}<input type="number" min={sourceLot ? 1 : 0} max={allocationLimit} step="1" required value={form.initial_stock} onChange={e => setForm({ ...form, initial_stock: e.target.value })} /></label> : <p className="c-help"><Link to={online ? "/easy/admin/ecommerce/inventory" : "/easy/admin/stock-adjustments"}>Manage stock with adjustment history</Link>{online && canAllocate && !readOnly && !stockEditor && <button type="button" className="c-text-button" onClick={() => setStockEditor(true)}>Move stock from Main</button>}</p>}{(online ? [["is_active", "Active product"], ["online_enabled", "Publish to website"], ["is_featured", "Feature this product"]] : [["is_active", "Active product"]]).map(([key, label]) => <label className="c-checkbox" key={key}><input type="checkbox" checked={form[key]} onChange={e => setForm({ ...form, [key]: e.target.checked })} />{label}</label>)}</div></div><div className="c-modal-footer"><button type="button" className="c-button secondary" disabled={saving} onClick={() => setEditor(false)}>Cancel</button><button className="c-button" disabled={saving}>{saving ? "Saving product…" : editing ? "Save changes" : "Create product"}</button></div></fieldset></form></section></div>}
  </div>;
}
