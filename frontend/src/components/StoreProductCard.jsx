import { useState } from "react";

export function productPrice(product) {
  const regular = Number(product.selling_price || 0);
  const offer = product.discount_price == null ? regular : Number(product.discount_price);
  return { regular, current: offer >= 0 && offer < regular ? offer : regular };
}

export function StoreProductImage({ product, decorative = false }) {
  const [failedImage, setFailedImage] = useState(null);
  return product.image && failedImage !== product.image
    ? <img src={product.image} alt={decorative ? "" : product.name} loading="lazy" onError={() => setFailedImage(product.image)} />
    : <span className="product-photo-placeholder" role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Product photo unavailable"} aria-hidden={decorative || undefined}>M</span>;
}

export default function StoreProductCard({ product, saved, review, money, onView, onSave, onAdd }) {
  const price = productPrice(product);
  const onOffer = price.regular > price.current;
  const discount = onOffer ? Math.round((1 - price.current / price.regular) * 100) : 0;
  const available = product.online_quantity > 0;
  const rating = review && (review.total / review.count).toFixed(1);

  return <article className="product-card">
    <div className="product-image-wrap">
      <button className="product-view" type="button" aria-label={`View ${product.name}`} onClick={() => onView(product)}>
        <StoreProductImage product={product} decorative />
      </button>
      {onOffer && <span className="product-tag">{discount > 0 ? discount + "% OFF" : "On offer"}</span>}
      <button type="button" className="product-favorite" aria-label={`Save ${product.name}`} aria-pressed={saved}
        onClick={() => onSave(product.id)}>{saved ? "♥" : "♡"}</button>
    </div>
    <div className="product-details">
      <div className="product-category">{[product.category_name, product.size].filter(Boolean).join(" · ")}</div>
      <h3><button type="button" className="product-name-button" onClick={() => onView(product)}>{product.name}</button></h3>
      <div className="product-rating">
        {review ? <span aria-label={`${rating} out of 5 stars from ${review.count} published reviews`}>
          <b aria-hidden="true">★</b> {rating} <span>({review.count})</span>
        </span> : <span>No reviews yet</span>}
      </div>
      <div className="product-prices">
        <strong>{money(price.current)}</strong>
        {onOffer && <del>{money(price.regular)}</del>}
      </div>
      <button type="button" className="product-add" disabled={!available} onClick={() => onAdd(product)}
        aria-label={available ? `Add ${product.name} to bag` : undefined}>
        {available ? "Add to bag" : "Out of stock"}
      </button>
    </div>
  </article>;
}
