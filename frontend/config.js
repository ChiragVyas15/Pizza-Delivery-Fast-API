// Default backend API base URL.
// Override via window.__API_BASE_URL__ or the in-app API Settings modal for deployed backends.
const DEFAULT_API_BASE_URL = "http://127.0.0.1:8000";
const API_STORAGE_KEY = "forno_vivo_api_base_url";

export function getApiBaseUrl() {
  if (typeof window !== "undefined") {
    if (window.__API_BASE_URL__) {
      return String(window.__API_BASE_URL__).replace(/\/+$/, "");
    }
    const saved = localStorage.getItem(API_STORAGE_KEY);
    if (saved) {
      return saved.replace(/\/+$/, "");
    }
  }
  return DEFAULT_API_BASE_URL;
}

export function setApiBaseUrl(url) {
  const cleaned = String(url || DEFAULT_API_BASE_URL).trim().replace(/\/+$/, "");
  if (cleaned) {
    localStorage.setItem(API_STORAGE_KEY, cleaned);
  } else {
    localStorage.removeItem(API_STORAGE_KEY);
  }
  return getApiBaseUrl();
}
