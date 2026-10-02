const API_BASE_URL = import.meta.env.VITE_API_URL

/* A key of its own. The admin and the client are usually served from different
   origins, but on a shared one — say, a single host with two paths — a common
   key would have the two apps overwriting each other's session. */
const TOKEN_STORAGE_KEY = 'admin_token'

export const config = {
  apiBaseUrl: API_BASE_URL,
  tokenStorageKey: TOKEN_STORAGE_KEY,
  get token() {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  },
}
