import { useState } from "react";
import { ecommerceApi } from "../api/endpoints";
import { errorMessage } from "../utils/apiError";

export default function StoreNewsletter() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState(null);

  async function subscribe(event) {
    event.preventDefault();
    setNotice(null);
    setPending(true);
    try {
      await ecommerceApi.subscribeToNewsletter(email.trim());
      setEmail("");
      setNotice({ text: "You're subscribed." });
    } catch (error) {
      setNotice({ failed: true, text: error.response?.status === 429
        ? "Please wait before trying again."
        : errorMessage(error) });
    } finally {
      setPending(false);
    }
  }

  return <section className="store-newsletter" aria-labelledby="newsletter-title">
    <div>
      <h2 id="newsletter-title">The Mahir newsletter</h2>
      <p>Get new collection announcements and offers by email.</p>
    </div>
    <form onSubmit={subscribe}>
      <label className="sr-only" htmlFor="newsletter-email">Email address</label>
      <div className="newsletter-fields">
        <input id="newsletter-email" type="email" autoComplete="email" placeholder="Email address" required
          maxLength={254} value={email} onChange={event => setEmail(event.target.value)} />
        <button type="submit" disabled={pending}>{pending ? "Subscribing…" : "Subscribe"}</button>
      </div>
      {notice && <p className="newsletter-notice" role={notice.failed ? "alert" : "status"}>{notice.text}</p>}
    </form>
  </section>;
}
