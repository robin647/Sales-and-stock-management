import axios from "axios";
import { API_URL } from "../../api/axios";

export const portalPaths = {
  admin: "/admin",
  production: "/production-manager",
  marketing: "/digital-marketing-manager",
  showroom: "/showroom/staff",
  moderator: "/moderator/staff",
};

function currentRole() {
  const path = window.location.pathname.toLowerCase();
  return Object.keys(portalPaths).find((role) => path === portalPaths[role] || path.startsWith(portalPaths[role] + "/"));
}

function sessionKey(role) {
  return `mahir_main_admin_session_${role}`;
}

export function portalToken(role = currentRole()) {
  return sessionStorage.getItem(sessionKey(role));
}

export function clearPortalSession(role = currentRole()) {
  sessionStorage.removeItem(sessionKey(role));
}

export const portalApi = axios.create({ baseURL: `${API_URL}/main-admin` });

portalApi.interceptors.request.use((config) => {
  const token = portalToken();
  if (token && config.url !== "/login/") {
    config.portalRole = currentRole();
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

portalApi.interceptors.response.use(undefined, (error) => {
  const role = error.config?.portalRole;
  const token = role && portalToken(role);
  if (error.response?.status === 401 && token && error.config.headers.Authorization === `Bearer ${token}`) {
    clearPortalSession(role);
    window.dispatchEvent(new CustomEvent("main-admin-session-ended", { detail: role }));
  }
  return Promise.reject(error);
});

export async function signInToPortal(role, credentials) {
  const { data } = await portalApi.post("/login/", { ...credentials, role });
  sessionStorage.setItem(sessionKey(role), data.token);
  return data.account;
}
