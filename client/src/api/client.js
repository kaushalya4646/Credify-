const BASE_URL = import.meta.env.VITE_API_URL;

// Full address of a file the API serves, e.g. a profile picture's
// "/uploads/avatars/..." path. Full URLs are returned as they are.
export function apiFileUrl(path) {
  if (!path || /^https?:\/\//i.test(path)) return path;
  return `${BASE_URL}${path}`;
}

function getToken() {
  return localStorage.getItem("credify_token");
}

// Shown on the login page after a forced logout.
export const LOGIN_NOTICE_KEY = "credify_login_notice";
let forcedLogout = false;

// Whether this tab thinks it's signed in (kept up to date by AuthContext). The
// token itself lives in localStorage, which every tab shares, so another tab can
// remove it while this one still shows a signed-in page.
let sessionActive = false;
export function setSessionActive(active) {
  sessionActive = active;
}

// The account was suspended (or the platform put into maintenance) while
// signed in: clear the session and send the user to the login page with an
// explanation (or, for maintenance, to the maintenance page). Pages load
// several requests at once, so only the first acts.
function forceLogout(message, to = "/login") {
  if (forcedLogout) return;
  forcedLogout = true;
  localStorage.removeItem("credify_token");
  localStorage.removeItem("credify_user");
  if (message) {
    try {
      sessionStorage.setItem(LOGIN_NOTICE_KEY, message);
    } catch {
      // Storage can be unavailable (e.g. private mode); the redirect still happens.
    }
  }
  window.location.replace(to);
}

async function request(method, path, body) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    // some responses (like DELETE) have no body
  }

  if (!response.ok) failRequest(data, token, response.status);

  return data;
}

// Throws the API's error message; signed-in requests that hit a suspension or
// maintenance mode also sign the user out.
function failRequest(data, token, status) {
  const message = (data && data.error) || "Something went wrong.";
  // Only for signed-in requests: someone trying to log in just sees the message.
  if (token && data && data.code === "ACCOUNT_SUSPENDED") {
    forceLogout("Your account has been suspended. Contact an administrator if you think this is a mistake.");
  }
  if (token && data && data.code === "PLATFORM_DISABLED") {
    forceLogout(null, "/maintenance"); // the maintenance page explains it
  }
  if (token && data && data.code === "EMAIL_NOT_VERIFIED") {
    forceLogout("Please verify your email address. Log in to get a new verification email.");
  }
  // No usable session behind a signed-in page (it expired, or was ended in
  // another tab): sign out rather than let every action fail with this error.
  // Anonymous visitors (no token, not signed in) only get the message.
  if (data && data.code === "SESSION_INVALID" && (token || sessionActive)) {
    forceLogout(
      token
        ? "Your session has expired. Please log in again."
        : "You were signed out in another tab. Please log in again."
    );
  }
  const error = new Error(message);
  error.status = status;
  error.code = data?.code;
  error.data = data; // the whole error body, for responses that carry more (e.g. a pending token)
  throw error;
}

// Fetches a file the API sends as an attachment (e.g. a data export) and opens
// the browser's save dialog with the server's filename. Returns that filename.
async function download(path) {
  const token = getToken();
  const response = await fetch(`${BASE_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let data = null;
    try {
      data = await response.json();
    } catch {
      // no JSON error body
    }
    failRequest(data, token);
  }
  const blob = await response.blob();
  const match = /filename="?([^";]+)"?/.exec(response.headers.get("Content-Disposition") || "");
  const filename = match ? match[1] : "download";
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

// Sends a multipart form (e.g. a file upload). The browser sets the
// Content-Type, with the boundary between the parts.
async function upload(path, formData) {
  const token = getToken();
  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    // no JSON body
  }
  if (!response.ok) failRequest(data, token, response.status);
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body) => request("POST", path, body),
  put: (path, body) => request("PUT", path, body),
  delete: (path, body) => request("DELETE", path, body),
  upload,
  download,
};