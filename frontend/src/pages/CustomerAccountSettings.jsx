import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { authApi } from "../api/endpoints";
import { useAuth } from "../context/AuthContext";
import ChangePassword from "./showroom/ChangePassword";
import "./admin/commerce.css";
import "./storefront.css";

function AccountProfile({ user }) {
  const [profile, setProfile] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    authApi.me()
      .then(({ data }) => { if (active) setProfile(data); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  return <>
    <h1>Profile</h1>
    <section className="c-panel c-form" aria-label="Account details">
      {failed && <p role="alert">Unable to load your email address. Refresh the page to try again.</p>}
      <dl className="space-y-3">
        <div><dt className="font-semibold">Name</dt><dd>{user.fullName}</dd></div>
        {profile && <div><dt className="font-semibold">Email</dt><dd>{profile.email || "No email on file"}</dd></div>}
      </dl>
      {user.role === "customer" && <Link className="c-text-button" to="/account/change-password">Change password</Link>}
    </section>
  </>;
}

export default function CustomerAccountSettings({ changePassword = false }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) return <p className="c-empty" role="status">Loading your account…</p>;
  if (!user) return <Navigate to="/login" replace state={{ returnTo: pathname }} />;
  if (changePassword && user.role !== "customer") return <Navigate to="/account/profile" replace />;

  return <main className="commerce customer-commerce shop-customer-page">
    <header className="shop-customer-header">
      <Link to="/shop"><strong>MAHIR SHERWANI</strong></Link>
      {changePassword ? <Link to="/account/profile">Back to profile</Link> : <Link to="/shop">Continue shopping</Link>}
    </header>
    {changePassword ? <ChangePassword customer /> : <AccountProfile key={user.id} user={user} />}
  </main>;
}
