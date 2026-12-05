const BASE_URL = import.meta.env.VITE_API_URL || "/api";
const TOKEN_KEY = "estatehub.tokens";

export class ApiError extends Error {
  constructor(status, data) {
    super(firstMessage(data) || `Request failed (${status})`);
    this.status = status;
    this.data = data;
  }
}

/** Pull a readable message out of a DRF error payload. */
export function firstMessage(data) {
  if (!data) return "";
  if (typeof data === "string") return data;
  if (data.detail) return data.detail;
  const [field, value] = Object.entries(data)[0] || [];
  if (!field) return "";
  const text = Array.isArray(value) ? value[0] : value;
  return field === "non_field_errors" ? text : `${field}: ${text}`;
}

export const tokens = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(TOKEN_KEY)) || null;
    } catch {
      return null;
    }
  },
  set(value) {
    localStorage.setItem(TOKEN_KEY, JSON.stringify(value));
    window.dispatchEvent(new Event("estatehub:auth")); // lets the live connection re-authenticate
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event("estatehub:auth"));
  },
};

async function refreshAccessToken() {
  const current = tokens.get();
  if (!current?.refresh) return false;
  const res = await fetch(`${BASE_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: current.refresh }),
  });
  if (!res.ok) {
    tokens.clear();
    return false;
  }
  // With rotation on, the API also returns a fresh refresh token.
  const fresh = await res.json();
  tokens.set({ ...current, ...fresh });
  return true;
}

async function request(path, { method = "GET", body, retry = true } = {}) {
  const isForm = body instanceof FormData;
  // For FormData the browser sets the multipart boundary itself.
  const headers = isForm ? {} : { "Content-Type": "application/json" };
  const access = tokens.get()?.access;
  if (access) headers.Authorization = `Bearer ${access}`;

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });

  if (res.status === 401 && retry && access && (await refreshAccessToken())) {
    return request(path, { method, body, retry: false });
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

function query(params) {
  const clean = Object.entries(params).filter(([, v]) => v !== "" && v != null);
  return clean.length ? `?${new URLSearchParams(clean)}` : "";
}

export const api = {
  listings: (params = {}) => request(`/listings/${query(params)}`),
  listing: (id) => request(`/listings/${id}/`),
  facets: (params = {}) => request(`/listings/facets/${query(params)}`),
  amenities: () => request("/amenities/"),
  similar: (id) => request(`/listings/${id}/similar/`),
  saveListing: (id) => request(`/listings/${id}/save/`, { method: "POST" }),
  unsaveListing: (id) => request(`/listings/${id}/save/`, { method: "DELETE" }),
  savedListings: (params = {}) => request(`/listings/saved/${query(params)}`),
  reportListing: (id, data) => request(`/listings/${id}/report/`, { method: "POST", body: data }),
  realtors: (params = {}) => request(`/realtors/${query(params)}`),
  realtor: (id) => request(`/realtors/${id}/`),
  agentReviews: (id) => request(`/realtors/${id}/reviews/`),
  submitReview: (id, data) => request(`/realtors/${id}/reviews/`, { method: "POST", body: data }),
  replyToReview: (realtorId, reviewId, reply) =>
    request(`/realtors/${realtorId}/reviews/${reviewId}/reply/`, { method: "POST", body: { reply } }),
  requestPasswordReset: (email) => request("/auth/password-reset/", { method: "POST", body: { email } }),
  confirmPasswordReset: (data) => request("/auth/password-reset/confirm/", { method: "POST", body: data }),
  register: (data) => request("/auth/register/", { method: "POST", body: data }),
  async login(username, password) {
    const data = await request("/auth/token/", {
      method: "POST",
      body: { username, password },
    });
    tokens.set(data);
    return data;
  },
  async logout() {
    const refresh = tokens.get()?.refresh;
    tokens.clear();
    if (refresh) {
      await request("/auth/logout/", { method: "POST", body: { refresh }, retry: false }).catch(
        () => null,
      );
    }
  },
  me: () => request("/auth/me/"),
  updateMe: (data) => request("/auth/me/", { method: "PATCH", body: data }),
  agentApplication: () => request("/auth/agent-application/"),
  applyAsAgent: (data) => request("/auth/agent-application/", { method: "POST", body: data }),
  agentProfile: () => request("/auth/agent-profile/"),
  updateAgentProfile: (data) => request("/auth/agent-profile/", { method: "PATCH", body: data }),
  inquiries: (params = {}) => request(`/inquiries/${query(params)}`),
  inquiry: (id) => request(`/inquiries/${id}/`),
  messages: (id) => request(`/inquiries/${id}/messages/`),
  sendMessage: (id, body) => request(`/inquiries/${id}/messages/`, { method: "POST", body: { body } }),
  markRead: (id) => request(`/inquiries/${id}/read/`, { method: "POST" }),
  sendInquiry: (data) => request("/inquiries/", { method: "POST", body: data }),
  updateInquiry: (id, status) =>
    request(`/inquiries/${id}/`, { method: "PATCH", body: { status } }),

  // Agent listing management. `data` may be a plain object or FormData (for photos).
  myListings: (params = {}) => request(`/listings/mine/${query(params)}`),
  createListing: (data) => request("/listings/", { method: "POST", body: data }),
  updateListing: (id, data) => request(`/listings/${id}/`, { method: "PATCH", body: data }),
  deleteListing: (id) => request(`/listings/${id}/`, { method: "DELETE" }),
  uploadPhoto(listingId, file) {
    const form = new FormData();
    form.append("image", file);
    return request(`/listings/${listingId}/photos/`, { method: "POST", body: form });
  },
  deletePhoto: (listingId, photoId) =>
    request(`/listings/${listingId}/photos/${photoId}/`, { method: "DELETE" }),

  // Admin console (staff only).
  admin: {
    stats: () => request("/admin/stats/"),
    applications: (params = {}) => request(`/admin/agent-applications/${query(params)}`),
    approve: (id) => request(`/admin/agent-applications/${id}/approve/`, { method: "POST" }),
    reject: (id, note) =>
      request(`/admin/agent-applications/${id}/reject/`, { method: "POST", body: { note } }),
    users: (params = {}) => request(`/admin/users/${query(params)}`),
    setUserActive: (id, isActive) =>
      request(`/admin/users/${id}/`, { method: "PATCH", body: { is_active: isActive } }),
    reports: (params = {}) => request(`/admin/reports/${query(params)}`),
    agents: () => request("/admin/agents/"),
    insights: () => request("/admin/insights/"),
    reviews: (params = {}) => request(`/admin/reviews/${query(params)}`),
    setReviewHidden: (id, hidden) =>
      request(`/admin/reviews/${id}/${hidden ? "hide" : "unhide"}/`, { method: "POST" }),
    auditLog: (params = {}) => request(`/admin/audit-log/${query(params)}`),
    resolveReport: (id, unpublish = false) =>
      request(`/admin/reports/${id}/resolve/`, { method: "POST", body: { unpublish } }),
  },
};
