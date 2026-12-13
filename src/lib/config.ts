/** Public runtime config, read from NEXT_PUBLIC_* env vars (see .env.example). */
export const config = {
  /** Base URL of the backend (auth service now; gateway-api later). */
  apiBase: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000").replace(/\/$/, ""),
  /** Marketing website, for the "Back to website" link. */
  websiteUrl: (process.env.NEXT_PUBLIC_WEBSITE_URL ?? "http://localhost:3001").replace(/\/$/, ""),
};
