const SITE_VERIFY_URL = "https://www.google.com/recaptcha/api/siteverify";
const TIMEOUT_MS = 5000;

export function isRecaptchaEnabled() {
  return Boolean(process.env.RECAPTCHA_SECRET_KEY?.trim());
}

export async function verifyRecaptcha(
  token,
  secret = process.env.RECAPTCHA_SECRET_KEY?.trim(),
) {
  if (!secret) return true;
  if (typeof token !== "string" || !token.trim()) return false;

  try {
    const response = await fetch(SITE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token.trim() }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) return false;

    const result = await response.json();
    return result?.success === true;
  } catch {
    return false;
  }
}
