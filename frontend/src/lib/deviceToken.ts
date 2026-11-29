/** Where this browser keeps the token that marks it as a remembered device. */
const DEVICE_TOKEN_KEY = 'intellidocs.device'

/** The remembered-device token, or null when this browser is not remembered (or storage is blocked). */
export function getDeviceToken(): string | null {
  try {
    return localStorage.getItem(DEVICE_TOKEN_KEY)
  } catch {
    return null
  }
}

/** Remember (or, with null, forget) this browser's device token. */
export function setDeviceToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token)
    else localStorage.removeItem(DEVICE_TOKEN_KEY)
  } catch {
    // Storage blocked: the code is simply asked again next time.
  }
}
