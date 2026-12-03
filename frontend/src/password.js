/**
 * Rough password strength score from 0 (empty) to 4 (strong), for user feedback only.
 * The server still enforces Django's password validators.
 */
export function passwordStrength(password) {
  if (!password) return { score: 0, label: "" };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  if (/^(.)\1+$/.test(password) || /^(1234|password|qwerty)/i.test(password)) score = 1;
  score = Math.max(1, Math.min(score, 4));
  return { score, label: ["", "Weak", "Fair", "Good", "Strong"][score] };
}
