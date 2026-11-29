import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onlineProductApi, shopApi } from "../api/endpoints";
import { useAuth } from "../context/AuthContext.jsx";
import ThemeSelect from "../components/ThemeSelect.jsx";
import HeaderDropdown from "../components/HeaderDropdown.jsx";
import "./storefront.css";
import { useStoreLocale } from "../context/StoreLocaleContext";
import { StorePolicyLinks, StorePreferencesBar, StorePublishedContent, StoreSeo } from "../components/StoreExperience";
import "./admin/commerce.css";
import { compareFeaturedProducts } from "../utils/storefrontSort";
import StoreProductCard, { productPrice, StoreProductImage } from "../components/StoreProductCard";
import StoreNewsletter from "../components/StoreNewsletter";

const HERO_IMAGE = "https://images.pexels.com/photos/19168798/pexels-photo-19168798/free-photo-of-groom-in-traditional-clothes.jpeg?auto=compress&w=1400";
const PRODUCT_IMAGES = [
  "https://images.pexels.com/photos/39210712/pexels-photo-39210712/free-photo-of-elegant-traditional-indian-sherwani-on-display.jpeg?auto=compress&w=800",
  "https://images.pexels.com/photos/21926986/pexels-photo-21926986/free-photo-of-close-up-of-an-embroidered-sherwani-hanging-on-a-branch.jpeg?auto=compress&w=800",
  "https://images.pexels.com/photos/18016521/pexels-photo-18016521/free-photo-of-traditional-clothing-on-hanger.jpeg?auto=compress&w=800",
];


const selections = [
  ["featured", "Featured"],
  ["trending", "Trending"],
  ["best", "Best sellers"],
  ["offers", "Special offers"],
];
const productsPerPage = 24;

const hasOffer = (product) => {
  const { regular, current } = productPrice(product);
  return current < regular;
};

function readSavedCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("mahir-online-shopping-bag-v2") || "{}");
    return Object.fromEntries(Object.entries(saved || {}).filter(([id, quantity]) => /^\d+$/.test(id) && Number.isInteger(quantity) && quantity > 0));
  } catch {
    return {};
  }
}

export default function Storefront() {
  const { formatMoney: money, labels, config } = useStoreLocale();
  const headerRef = useRef(null);
  const searchInputRef = useRef(null);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [brand, setBrand] = useState("");
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All styles");
  const [cart, setCart] = useState(readSavedCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderRequiresCustomer, setOrderRequiresCustomer] = useState(false);
  const [sort, setSort] = useState("featured");
  const [selection, setSelection] = useState("featured");
  const [offersOnly, setOffersOnly] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [catalogPage, setCatalogPage] = useState(1);
  const [detail, setDetail] = useState(null);
  const [shopSettings, setShopSettings] = useState(null);
  const [favorites, setFavorites] = useState(() => { try { const saved = JSON.parse(localStorage.getItem("mahir-online-favorites-v2") || "[]"); return Array.isArray(saved) ? saved : []; } catch { return []; } });
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const updateOffset = () => header.closest(".storefront")?.style.setProperty("--store-header-offset", `${Math.ceil(header.getBoundingClientRect().height) + 32}px`);
    updateOffset();
    const observer = new ResizeObserver(updateOffset);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { shopApi.settings().then(res => setShopSettings(res.data)).catch(() => {}); }, []);
  useEffect(() => { localStorage.setItem("mahir-online-favorites-v2", JSON.stringify(favorites)); }, [favorites]);
  useEffect(() => {
    const close = event => { if (event.key === "Escape") { setDetail(null); setCartOpen(false); } };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);
  function toggleFavorite(id) { setFavorites(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]); }

  useEffect(() => {
    localStorage.setItem("mahir-online-shopping-bag-v2", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (sessionStorage.getItem("mahir-resume-order") === "1") {
      sessionStorage.removeItem("mahir-resume-order");
      setCartOpen(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    onlineProductApi.listAll({ is_active: true, storefront: true })
      .then((rows) => { if (active) setProducts(rows); })
      .catch((error) => {
        if (!active) return;
        setLoadError(error.response?.status >= 500
          ? "The product service is temporarily unavailable. Please try again shortly."
          : "We could not load the collection. Check your connection and try again.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [catalogAttempt]);

  const categories = useMemo(() => {
    const groups = new Map();
    for (const product of products) {
      if (!product.category_name) continue;
      const group = groups.get(product.category_name) || { name: product.category_name, count: 0, image: "" };
      group.count++;
      group.image ||= product.image || "";
      groups.set(group.name, group);
    }
    return [...groups.values()];
  }, [products]);
  const ratings = useMemo(() => {
    const summaries = new Map();
    for (const review of config.reviews) {
      const rating = Number(review.rating);
      if (!review.product || !Number.isFinite(rating) || rating < 1 || rating > 5) continue;
      const key = String(review.product);
      const previous = summaries.get(key) || { count: 0, total: 0 };
      summaries.set(key, { count: previous.count + 1, total: previous.total + rating });
    }
    return summaries;
  }, [config.reviews]);
  const selectedProducts = useMemo(() => {
    const available = products.filter(item => item.online_quantity > 0);
    if (selection === "offers") return available.filter(hasOffer).slice(0, 4);
    if (selection === "best") return available.filter(item => item.popularity_orders > 0).sort(compareFeaturedProducts).slice(0, 4);
    if (selection === "trending") return available.filter(item => item.recent_orders > 0)
      .sort((a, b) => b.recent_orders - a.recent_orders || compareFeaturedProducts(a, b)).slice(0, 4);
    const featured = available.filter(item => item.is_featured);
    return (featured.length ? featured : available).sort(compareFeaturedProducts).slice(0, 4);
  }, [products, selection]);
  const filtered = useMemo(() => products.filter((item) => {
    const matchesCategory = category === "All styles" || item.category_name === category;
    const matchesSearch = [item.name, item.code, item.category_name, item.size, item.color].join(" ").toLowerCase().includes(query.trim().toLowerCase());
    return matchesCategory && matchesSearch && (!brand || String(item.online_brand) === brand)
      && (!favoritesOnly || favorites.includes(item.id)) && (!offersOnly || hasOffer(item));
  }).sort((a, b) => sort === "price-low" ? productPrice(a).current - productPrice(b).current : sort === "price-high" ? productPrice(b).current - productPrice(a).current : sort === "newest" ? new Date(b.created_at) - new Date(a.created_at) : compareFeaturedProducts(a, b)), [category, products, query, sort, favoritesOnly, favorites, brand, offersOnly]);
  const cartItems = products.filter((product) => cart[product.id]);
  const cartCount = Object.values(cart).reduce((sum, quantity) => sum + quantity, 0);
  const cartTotal = cartItems.reduce((sum, product) => sum + productPrice(product).current * cart[product.id], 0);
  const cartSavings = cartItems.reduce((sum, product) => sum + (productPrice(product).regular - productPrice(product).current) * cart[product.id], 0);
  const pageCount = Math.max(1, Math.ceil(filtered.length / productsPerPage));
  const page = Math.min(catalogPage, pageCount);
  const visibleProducts = filtered.slice((page - 1) * productsPerPage, page * productsPerPage);

  useEffect(() => {
    setCatalogPage(1);
  }, [category, query, sort, brand, favoritesOnly, offersOnly]);

  function moveCatalogPage(number) {
    setCatalogPage(number);
    document.getElementById("collection")?.scrollIntoView({ block: "start" });
  }

  function addToCart(product) {
    if (product.online_quantity <= 0) return;
    setCart((current) => ({ ...current, [product.id]: Math.min((current[product.id] || 0) + 1, product.online_quantity ?? 1000) }));
  }

  function changeQuantity(productId, delta) {
    setCart((current) => {
      const product = products.find(item => item.id === productId);
      const nextQuantity = Math.min((current[productId] || 0) + delta, product?.online_quantity ?? 1000);
      const next = { ...current };
      if (nextQuantity <= 0) delete next[productId];
      else next[productId] = nextQuantity;
      return next;
    });
  }

  function orderOnWhatsApp() {
    if (user?.role !== "customer") {
      setOrderRequiresCustomer(true);
      return;
    }
    const lines = cartItems.map((product) => `${product.name}${product.size ? ` (${product.size})` : ""} x${cart[product.id]} - ${money(productPrice(product).current * cart[product.id])}`);
    const message = `Assalamu alaikum, I would like to order:\n${lines.join("\n")}\nTotal: ${money(cartTotal)}`;
    window.open(`https://wa.me/${shopSettings?.whatsapp_number || "8801781879276"}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  function continueToCustomerAuth(path) {
    sessionStorage.setItem("mahir-resume-order", "1");
    navigate(path, { state: { returnToOrder: true } });
  }

  function browse({ category: nextCategory = "All styles", query: nextQuery = "", offers = false } = {}) {
    setCategory(nextCategory);
    setQuery(nextQuery);
    setBrand("");
    setFavoritesOnly(false);
    setOffersOnly(offers);
  }

  function renderProduct(product) {
    return <StoreProductCard key={product.id} product={product} saved={favorites.includes(product.id)}
      review={ratings.get(String(product.id))} money={money} onView={setDetail} onSave={toggleFavorite}
      onAdd={item => { addToCart(item); setCartOpen(true); }} />;
  }

  const editorialCategories = [
    { name: "Wedding sherwanis", image: PRODUCT_IMAGES[0], query: "sherwani" },
    { name: "Panjabi", image: PRODUCT_IMAGES[2], query: "panjabi" },
    { name: "Occasion wear", image: PRODUCT_IMAGES[1], query: "" },
  ];
  const categoryCards = categories.length ? categories.slice(0, showAllCategories ? undefined : 8) : editorialCategories;

  return (
    <div className="storefront premium-store">
      <StoreSeo />
      <StorePreferencesBar />
      <header ref={headerRef} className="premium-header">
        <div className="premium-header-inner">
          <Link className="store-brand" to="/" aria-label="Mahir Sherwani home">
            <span className="brand-mark" aria-hidden="true">M</span><span>MAHIR <i>SHERWANI</i></span>
          </Link>
          <div className="premium-header-browse">
            <nav className="premium-nav" aria-label="Main navigation">
              <a href="#edits">Categories</a>
              <a href="#collection" onClick={() => browse()}>Collection</a>
              <a href="#offers">Offers</a>
              <a href="#story">Our story</a>
            </nav>
            <form className="premium-search" role="search" onSubmit={event => {
              event.preventDefault();
              searchInputRef.current?.blur();
              document.getElementById("collection")?.scrollIntoView({ block: "start" });
            }}>
              <label className="sr-only" htmlFor="store-product-search">Search products</label>
              <input id="store-product-search" ref={searchInputRef} type="search" placeholder="Search styles"
                value={query} onChange={event => { setQuery(event.target.value); setCategory("All styles"); setOffersOnly(false); }} />
              <button type="submit" aria-label="Search"><span className="store-search-icon" aria-hidden="true" /></button>
            </form>
          </div>
          <div className="premium-header-actions">
            <Link className="premium-account" to="/my-orders">My orders</Link>
            <button className="premium-bag" type="button" aria-label={"Open bag, " + cartCount + " items"} onClick={() => setCartOpen(true)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 8h14l1 13H4L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
              <span>{cartCount}</span>
            </button>
            <ThemeSelect />
            <HeaderDropdown label="Account" icon={
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="8" r="3.5" />
                <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
              </svg>
            }>
              {close => user ? <>
                <Link to="/account/profile" onClick={close}>Profile</Link>
                {user.role === "customer" && <Link to="/account/change-password" onClick={close}>Change password</Link>}
                {user.role === "showroom_user" && <Link to="/showroom/change-password" onClick={close}>Change password</Link>}
                {user.role === "admin" && <Link to="/easy/admin/dashboard" onClick={close}>Admin</Link>}
                <button type="button" onClick={() => { close(); logout(); }}>Sign out</button>
              </> : <>
                <Link to="/login" onClick={close}>Sign in</Link>
                <Link to="/signup" onClick={close}>Create account</Link>
              </>}
            </HeaderDropdown>
          </div>
        </div>
      </header>

      <main>
        <section className="premium-hero" aria-labelledby="hero-title">
          <div className="premium-hero-copy">
            <p className="premium-kicker">Mahir Sherwani</p>
            <h1 id="hero-title">Traditional menswear for <em>special occasions.</em></h1>
            <p>Discover sherwanis and occasion wear for weddings, festivals and celebrations.</p>
            <div className="premium-hero-actions">
              <a className="premium-button" href="#collection" onClick={() => browse()}>{labels.collection}</a>
              <a className="premium-outline" href="#edits">Shop by category</a>
            </div>
          </div>
          <div className="premium-hero-photo">
            <img src={HERO_IMAGE} alt="Groom wearing a traditional sherwani" fetchPriority="high" />
          </div>
        </section>

        <div className="premium-benefits" aria-label="Shopping information">
          <span>Delivery across Bangladesh</span>
          <span>Cash on delivery for products</span>
          <Link to="/support">{labels.support}</Link>
        </div>

        <section id="edits" className="premium-section" aria-labelledby="category-title">
          <div className="premium-section-heading">
            <h2 id="category-title">Shop by category</h2>
            <a className="premium-text-link" href="#collection" onClick={() => browse()}>View all styles</a>
          </div>
          <div className="premium-category-grid" id="store-category-grid">
            {categoryCards.map(item => <a key={item.name} href="#collection" className="premium-category"
              onClick={() => browse(item.query == null ? { category: item.name } : { query: item.query })}>
              <div className="premium-category-image">
                <StoreProductImage product={{ image: item.image }} decorative />
              </div>
              <div><h3>{item.name}</h3>{item.count != null && <span>{item.count} styles</span>}</div>
            </a>)}
          </div>
          {categories.length > 8 && <button className="premium-filter category-more" type="button" aria-controls="store-category-grid" aria-expanded={showAllCategories}
            onClick={() => setShowAllCategories(value => !value)}>{showAllCategories ? "Show fewer categories" : "Show all categories"}</button>}
        </section>

        <section id="featured" className="premium-section premium-merchandising" aria-labelledby="featured-title">
          <div className="premium-section-heading">
            <h2 id="featured-title">Discover the collection</h2>
          </div>
          <div className="premium-selection" role="group" aria-label="Product selections">
            {selections.map(([key, title]) => <button key={key} type="button" aria-pressed={selection === key}
              onClick={() => setSelection(key)}>{title}</button>)}
          </div>
          {selectedProducts.length > 0 ? <div className="product-grid">{selectedProducts.map(renderProduct)}</div>
            : <p className="catalog-message" role="status">{loading ? "Loading products…" : loadError ? "The collection is temporarily unavailable." : "There are no products in this selection yet."}</p>}
        </section>

        <section id="offers" className="premium-promo" aria-labelledby="offers-title">
          <div>
            <h2 id="offers-title">Special offers</h2>
            <p>Explore current savings on selected styles.</p>
            <a className="premium-button" href="#collection" onClick={() => browse({ offers: true })}>Shop current offers</a>
          </div>
          <img src={PRODUCT_IMAGES[1]} alt="" loading="lazy" />
        </section>

        <section id="collection" className="premium-section premium-catalog" aria-labelledby="catalog-title">
          <div className="premium-section-heading">
            <h2 id="catalog-title">{favoritesOnly ? "Saved styles" : offersOnly ? "Special offers" : category !== "All styles" ? category : "Shop the collection"}</h2>
            <span className="product-count" role="status">{loading ? "Loading collection…" : loadError ? "Collection unavailable" : filtered.length + " styles"}</span>
          </div>
          <div className="premium-catalog-tools">
            <label>Category
              <select value={category} onChange={event => setCategory(event.target.value)}>
                <option>All styles</option>
                {categories.map(item => <option key={item.name}>{item.name}</option>)}
              </select>
            </label>
            {config.brands?.length > 0 && <label>Brand
              <select value={brand} onChange={event => setBrand(event.target.value)}>
                <option value="">All brands</option>
                {config.brands.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>}
            <label>Sort by
              <select value={sort} onChange={event => setSort(event.target.value)}>
                <option value="featured">Recommended</option><option value="newest">Newest arrivals</option>
                <option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option>
              </select>
            </label>
            <button type="button" className="premium-filter" onClick={() => setFavoritesOnly(value => !value)}
              aria-pressed={favoritesOnly}>♡ Saved ({favorites.length})</button>
            {(query || category !== "All styles" || brand || favoritesOnly || offersOnly) &&
              <button type="button" className="premium-filter" onClick={() => browse()}>Clear filters</button>}
          </div>
          {query && <p className="premium-query">Results for “{query.trim()}”</p>}
          {loading ? <div className="catalog-message" role="status">Loading the collection…</div>
            : loadError ? <div className="catalog-message"><p role="alert">{loadError}</p><button className="premium-filter" type="button" onClick={() => setCatalogAttempt(attempt => attempt + 1)}>Try again</button></div>
            : filtered.length ? <div className="product-grid catalog-grid">{visibleProducts.map(renderProduct)}</div>
            : <p className="catalog-message">{products.length ? "No styles match these filters." : "The collection is being updated. Check back soon."}</p>}
          {!loading && !loadError && pageCount > 1 && <nav className="catalog-pagination" aria-label="Catalog pages">
            <button type="button" className="premium-filter" disabled={page === 1} onClick={() => moveCatalogPage(page - 1)}>Previous</button>
            <span>Page {page} of {pageCount}</span>
            <button type="button" className="premium-filter" disabled={page === pageCount} onClick={() => moveCatalogPage(page + 1)}>Next</button>
          </nav>}
        </section>

        <StorePublishedContent />
        <section id="story" className="premium-story" aria-labelledby="story-title">
          <h2 id="story-title">About Mahir Sherwani</h2>
          <p>Traditional menswear for weddings, festivals and family celebrations. Get in touch for help choosing a style, checking sizing or placing an order.</p>
          <a className="premium-text-link" href={"https://wa.me/" + (shopSettings?.whatsapp_number || "8801781879276")} target="_blank" rel="noopener noreferrer">Talk to us on WhatsApp</a>
        </section>
        <StoreNewsletter />
      </main>

      <footer className="premium-footer">
        <div>
          <Link className="store-brand" to="/shop"><span className="brand-mark" aria-hidden="true">M</span><span>MAHIR <i>SHERWANI</i></span></Link>
          <p>Traditional menswear for special occasions.</p>
        </div>
        <nav aria-label="Shop links">
          <h2>Shop</h2><a href="#collection" onClick={() => browse()}>Collection</a><a href="#edits">Categories</a><a href="#offers">Special offers</a>
        </nav>
        <nav aria-label="Customer links">
          <h2>Customer account</h2><Link to="/my-orders">Track my orders</Link>
          {!user && <Link to="/signup">Create an account</Link>}
        </nav>
        <StorePolicyLinks />
        <nav aria-label="Staff links">
          <h2>Staff portals</h2><Link to="/easy/admin/login">Admin sign in</Link><Link to="/showroom/login">Showroom sign in</Link>
        </nav>
        <p className="premium-copyright">© {new Date().getFullYear()} Mahir Sherwani</p>
      </footer>

      {detail && <div className="c-modal-backdrop commerce" onClick={e => { if (e.target === e.currentTarget) setDetail(null); }}><section className="c-modal" role="dialog" aria-modal="true" aria-labelledby="product-detail-title"><div className="c-modal-heading"><h2 id="product-detail-title">{detail.name}</h2><button autoFocus aria-label="Close product details" onClick={() => setDetail(null)}>×</button></div><div className="c-form c-editor-grid"><div className="product-detail-photo"><StoreProductImage product={detail} /></div><div><span className="c-badge">{detail.category_name}</span><h2>{detail.name}</h2><p>{detail.size ? `Size: ${detail.size}` : "Standard size"}{detail.code ? ` · ${detail.code}` : ""}</p><h2>{money(productPrice(detail).current)}</h2>{detail.discount_price && <p><del>{money(detail.selling_price)}</del> · Save {money(Number(detail.selling_price) - Number(detail.discount_price))}</p>}{detail.color && <p>Color {detail.color}</p>}{detail.fabric && <p>Fabric {detail.fabric}</p>}<p className="product-description">{detail.description || "Contact us for fabric, fit and sizing details."}</p>{detail.size_guide && <details><summary>Size guide</summary><p style={{ whiteSpace: "pre-wrap" }}>{detail.size_guide}</p></details>}<p>{detail.online_quantity > 0 ? `${detail.online_quantity} available` : "Currently out of stock"}</p><div className="commerce-actions"><button disabled={detail.online_quantity <= 0} className="c-button" onClick={() => { addToCart(detail); setDetail(null); setCartOpen(true); }}>Add to bag</button><button className="c-button secondary" onClick={() => toggleFavorite(detail.id)}>{favorites.includes(detail.id) ? "♥ Saved" : "♡ Save"}</button></div><p className="c-help">Cash on Delivery for products. Delivery charge is paid in advance.</p></div></div></section></div>}
      {cartOpen && <div className="cart-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) setCartOpen(false); }}><aside className="cart-panel" aria-label="Shopping bag"><div className="cart-heading"><div><span className="eyebrow">YOUR SELECTION</span><h2>Shopping bag <small>({cartCount})</small></h2></div><button type="button" className="cart-close" aria-label="Close bag" onClick={() => setCartOpen(false)}>×</button></div>{cartItems.length ? <><div className="cart-lines">{cartItems.map((product) => <div className="cart-line" key={product.id}><StoreProductImage product={product} decorative /><div className="cart-line-info"><strong>{product.name}</strong><small>{product.size || product.category_name}</small><div className="quantity-control"><button type="button" aria-label="Decrease quantity" onClick={() => changeQuantity(product.id, -1)}>−</button><span>{cart[product.id]}</span><button type="button" aria-label="Increase quantity" onClick={() => changeQuantity(product.id, 1)}>+</button></div></div><b>{money(productPrice(product).current * cart[product.id])}</b></div>)}</div><div className="cart-summary">{cartSavings > 0 && <p><span>You save</span><strong>{money(cartSavings)}</strong></p>}<p className="cart-total"><span>Estimated total</span><strong>{money(cartTotal)}</strong></p>{orderRequiresCustomer ? <div className="order-auth-prompt"><strong>Sign in to place your order</strong><p>Your bag is saved. Sign in to your customer account or create one to continue.</p><button className="checkout-button" type="button" onClick={() => continueToCustomerAuth("/login")}>Customer login <span aria-hidden="true">→</span></button><button className="signup-order-button" type="button" onClick={() => continueToCustomerAuth("/signup")}>Create customer account</button></div> : <><Link className="checkout-button" to="/checkout">Checkout · Cash on Delivery <span aria-hidden="true">→</span></Link><button className="whatsapp-order-button" type="button" onClick={orderOnWhatsApp}>Ask on WhatsApp <span aria-hidden="true">↗</span></button><small>Pay delivery charge first. Pay product price on delivery.</small></>}</div></> : <div className="empty-cart"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l1 13H4L5 8Z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg><p>Your bag is waiting for something special.</p><button type="button" onClick={() => { setCartOpen(false); document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" }); }}>Explore the collection</button></div>}</aside></div>}
    </div>
  );
}
