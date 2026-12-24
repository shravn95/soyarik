import {
  containsDevanagari,
  devanagariDigitsToAscii,
  transliterateDevanagariToLatin,
} from "./transliterate";

/**
 * Generates a Marathi-aware phonetic search key so Devanagari and varied
 * Indian-English spellings converge (e.g., कळसकर / कलसकर / Kalaskar / Kalskar).
 */
export function toPhoneticKey(input: string): string {
  if (!input) return "";

  const latin = containsDevanagari(input)
    ? transliterateDevanagariToLatin(input)
    : devanagariDigitsToAscii(input);

  return latin
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .map(phoneticWord)
    .join(" ");
}

function phoneticWord(word: string): string {
  return (
    word
      // Marathi-specific clusters
      .replace(/dny|gny|gy/g, "dn")
      .replace(/ksh|x/g, "ks")
      .replace(/chh|ch/g, "c")
      .replace(/sh|sz/g, "s")
      .replace(/ph/g, "f")
      .replace(/bh/g, "b")
      .replace(/dh/g, "d")
      .replace(/th/g, "t")
      .replace(/kh/g, "k")
      .replace(/gh/g, "g")
      .replace(/zh|z/g, "j")
      .replace(/w/g, "v")
      .replace(/q/g, "k")
      // Vowel length & common English transliteration variance
      .replace(/ee|ii/g, "i")
      .replace(/oo|uu/g, "u")
      .replace(/aa/g, "a")
      .replace(/ai|ay|ey/g, "e")
      .replace(/au|ow/g, "o")
      .replace(/y/g, "i")
      // Collapse duplicate consecutive letters (e.g., pallavi -> palavi)
      .replace(/([a-z])\1+/g, "$1")
  );
}

export interface NormalizedNameFields {
  nameMr: string;
  nameEn: string;
  namePhonetic: string;
}

const HONORIFIC_PREFIX_RE =
  /^(?:(?:कु|चि|सौ|श्री|श्रीमती|डॉ|प्रा|अॅड|ॲड|इं|इंजी|adv|dr|er|mr|mrs|ms|prof)\.?\s+)+/i;

export function stripHonorifics(name: string): string {
  return name.replace(HONORIFIC_PREFIX_RE, "").trim() || name.trim();
}

export function buildNameSearchFields(rawName: string): NormalizedNameFields {
  const cleaned = rawName.replace(/\s+/g, " ").trim();
  const coreName = stripHonorifics(cleaned);
  const nameEn = containsDevanagari(coreName)
    ? transliterateDevanagariToLatin(coreName)
    : coreName;
  const namePhonetic = toPhoneticKey(coreName);

  return {
    nameMr: cleaned,
    nameEn,
    namePhonetic,
  };
}

export function normalizeSearchQuery(input: string): {
  raw: string;
  latin: string;
  phonetic: string;
  digits: string;
} {
  const raw = input.replace(/\s+/g, " ").trim();
  const ascii = devanagariDigitsToAscii(raw);
  const latin = containsDevanagari(ascii)
    ? transliterateDevanagariToLatin(ascii)
    : ascii;

  return {
    raw,
    latin: latin.toLowerCase(),
    phonetic: toPhoneticKey(ascii),
    digits: ascii.replace(/\D/g, ""),
  };
}
