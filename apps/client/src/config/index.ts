const API_BASE_URL = import.meta.env.VITE_API_URL
const TOKEN_STORAGE_KEY = 'token'
// Blank when Google sign-in is not set up, which hides the button.
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''

export const config = {
  apiBaseUrl: API_BASE_URL,
  tokenStorageKey: TOKEN_STORAGE_KEY,
  googleClientId: GOOGLE_CLIENT_ID,
  get token() {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  },
};