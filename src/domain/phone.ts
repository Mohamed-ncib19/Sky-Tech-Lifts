// Phone numbers as WhatsApp expects them: the country code and the number,
// digits only ("21698123456"). Numbers are typed by people in many ways:
// "98 123 456", "+216 98-123-456", "00216 98123456". An eight-digit number is
// taken as Tunisian. Anything that cannot be a phone number gives null.

export function toWhatsappNumber(raw: string | null | undefined, countryCode = "216"): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[\s.\-()/]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 8) return `${countryCode}${digits}`;
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}
