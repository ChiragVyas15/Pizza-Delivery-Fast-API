import { getApiBaseUrl } from "./config.js";

const TOKEN_STORAGE_KEY = "forno_vivo_tokens";
const USER_STORAGE_KEY = "forno_vivo_user";

export function getStoredTokens() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredTokens(tokens) {
  if (!tokens) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    return;
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredUser(user) {
  if (!user) {
    localStorage.removeItem(USER_STORAGE_KEY);
    return;
  }
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

function extractErrorMessage(payload, fallbackStatus) {
  if (!payload) return `Request failed (${fallbackStatus})`;
  if (typeof payload.detail === "string") return payload.detail;
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((item) => item?.msg || JSON.stringify(item))
      .join(", ");
  }
  if (typeof payload.message === "string") return payload.message;
  return `Request failed (${fallbackStatus})`;
}

async function parseJsonSafe(response) {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

let refreshInFlight = null;

export async function refreshAccessToken() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const tokens = getStoredTokens();
    if (!tokens?.refresh_token) {
      throw new Error("No refresh token available");
    }

    const response = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokens.refresh_token}`,
      },
    });

    const data = await parseJsonSafe(response);
    if (!response.ok || !data?.access_token) {
      clearSession();
      throw new Error(extractErrorMessage(data, response.status));
    }

    const updated = {
      ...tokens,
      access_token: data.access_token,
    };
    setStoredTokens(updated);
    return updated.access_token;
  })();

  try {
    return await refreshInFlight;
  } finally {
    refreshInFlight = null;
  }
}

export async function apiRequest(path, options = {}) {
  const { auth = true, retryOnUnauthorized = true, headers = {}, body, ...rest } = options;
  const requestHeaders = { ...headers };

  if (body !== undefined && !requestHeaders["Content-Type"]) {
    requestHeaders["Content-Type"] = "application/json";
  }

  if (auth) {
    const tokens = getStoredTokens();
    if (tokens?.access_token) {
      requestHeaders.Authorization = `Bearer ${tokens.access_token}`;
    }
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...rest,
    headers: requestHeaders,
    body: body !== undefined && typeof body !== "string" ? JSON.stringify(body) : body,
  });

  if (response.status === 401 && auth && retryOnUnauthorized) {
    const tokens = getStoredTokens();
    if (tokens?.refresh_token) {
      try {
        const newAccessToken = await refreshAccessToken();
        requestHeaders.Authorization = `Bearer ${newAccessToken}`;
        const retryResponse = await fetch(`${getApiBaseUrl()}${path}`, {
          ...rest,
          headers: requestHeaders,
          body: body !== undefined && typeof body !== "string" ? JSON.stringify(body) : body,
        });
        const retryData = await parseJsonSafe(retryResponse);
        if (!retryResponse.ok) {
          throw new Error(extractErrorMessage(retryData, retryResponse.status));
        }
        return retryData;
      } catch (refreshError) {
        clearSession();
        window.dispatchEvent(new CustomEvent("auth:expired"));
        throw refreshError;
      }
    }
  }

  const data = await parseJsonSafe(response);
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, response.status));
  }
  return data;
}

export const api = {
  health: () => apiRequest("/", { auth: false }),
  signup: (payload) => apiRequest("/auth/signup", { method: "POST", auth: false, body: payload }),
  login: (payload) => apiRequest("/auth/login", { method: "POST", auth: false, body: payload }),
  me: () => apiRequest("/auth/me", { method: "GET" }),
  placeOrder: (payload) => apiRequest("/orders/order", { method: "POST", body: payload }),
  getUserOrders: () => apiRequest("/orders/user/orders", { method: "GET" }),
  getUserOrderById: (id) => apiRequest(`/orders/user/order/${encodeURIComponent(id)}`, { method: "GET" }),
  updateOrder: (id, payload) => apiRequest(`/orders/update/${encodeURIComponent(id)}`, { method: "PUT", body: payload }),
  deleteOrder: (id) => apiRequest(`/orders/delete/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getAllOrders: () => apiRequest("/orders/orders", { method: "GET" }),
  getOrderByIdStaff: (id) => apiRequest(`/orders/order/${encodeURIComponent(id)}`, { method: "GET" }),
  updateOrderStatus: (id, status) =>
    apiRequest(`/orders/order/update/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { status },
    }),
};
