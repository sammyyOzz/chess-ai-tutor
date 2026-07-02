const API_BASE_URL = import.meta.env.VITE_API_URL
const TOKEN_STORAGE_KEY = 'token'

export const config = {
  apiBaseUrl: API_BASE_URL,
  tokenStorageKey: TOKEN_STORAGE_KEY,
  get token() {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },
};