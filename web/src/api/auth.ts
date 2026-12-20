const STORAGE_KEY = "openmotion:api-key";

// Remove both historical persistent keys without copying them to a new session.
function clearLegacyKeys(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("openmotion_api_key");
  } catch {
    // Browsers can block local storage independently of session storage.
  }
}

export function getApiKey(): string | null {
  clearLegacyKeys();
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setApiKey(key: string): void {
  clearLegacyKeys();
  try {
    if (key) sessionStorage.setItem(STORAGE_KEY, key);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function authHeaders(): Record<string, string> {
  const key = getApiKey();
  return key ? { "X-API-Key": key } : {};
}
