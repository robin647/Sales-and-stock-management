import { createContext, useContext, useEffect, useState } from "react";
import { authApi } from "../api/endpoints";

const AuthContext = createContext(null);

function decodeToken(token) {
  try {
    const payload = token.split(".")[1];
    return JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
  } catch {
    return null;
  }
}

function userFromToken(token) {
  const decoded = decodeToken(token);
  if (!decoded) return null;
  return {
    id: decoded.user_id,
    role: decoded.role,
    showroomId: decoded.showroom_id,
    showroomName: decoded.showroom_name,
    fullName: decoded.full_name,
  };
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("access_token");
    if (!token) {
      setLoading(false);
      return;
    }
    let active = true;
    authApi.me().then(({ data }) => {
      if (active) setUser({
        id: data.id,
        role: data.role,
        showroomId: data.showroom,
        showroomName: data.showroom_name,
        fullName: [data.first_name, data.last_name].filter(Boolean).join(" ") || data.username,
      });
    }).catch(() => {
      if (active) setUser(null);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function login(username, password) {
    const { data } = await authApi.login(username, password);
    return saveSession(data);
  }

  async function loginCustomer(email, password) {
    const { data } = await authApi.customerLogin(email, password);
    return saveSession(data);
  }

  async function loginCustomerWithOtp(email, otp) {
    const { data } = await authApi.loginWithEmailOtp(email, otp);
    return saveSession(data);
  }

  async function loginShowroom(username, password) {
    const { data } = await authApi.showroomLogin(username, password);
    return saveSession(data);
  }

  async function loginModerator(username, password) {
    const { data } = await authApi.moderatorLogin(username, password);
    return saveSession(data);
  }

  function saveSession(data) {
    localStorage.setItem("access_token", data.access);
    localStorage.setItem("refresh_token", data.refresh);
    const nextUser = userFromToken(data.access);
    setUser(nextUser);
    return nextUser;
  }

  function logout() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    setUser(null);
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, loginShowroom, loginModerator, loginCustomer, loginCustomerWithOtp, logout, isAdmin: user?.role === "admin" }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
