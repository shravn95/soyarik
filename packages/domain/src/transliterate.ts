const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  "अ": "a",
  "आ": "a",
  "इ": "i",
  "ई": "i",
  "उ": "u",
  "ऊ": "u",
  "ऋ": "ru",
  "ॠ": "ru",
  "ए": "e",
  "ऐ": "ai",
  "ऑ": "o",
  "ओ": "o",
  "औ": "au",
  "ॲ": "a",
  "ऍ": "a",
};

const VOWEL_SIGNS: Record<string, string> = {
  "ा": "a",
  "ि": "i",
  "ी": "i",
  "ु": "u",
  "ू": "u",
  "ृ": "ru",
  "ॄ": "ru",
  "ॅ": "a",
  "े": "e",
  "ै": "ai",
  "ॉ": "o",
  "ो": "o",
  "ौ": "au",
};

const CONSONANTS: Record<string, string> = {
  "क": "k",
  "ख": "kh",
  "ग": "g",
  "घ": "gh",
  "ङ": "ng",
  "च": "ch",
  "छ": "chh",
  "ज": "j",
  "झ": "zh",
  "ञ": "ny",
  "ट": "t",
  "ठ": "th",
  "ड": "d",
  "ढ": "dh",
  "ण": "n",
  "त": "t",
  "थ": "th",
  "द": "d",
  "ध": "dh",
  "न": "n",
  "प": "p",
  "फ": "ph",
  "ब": "b",
  "भ": "bh",
  "म": "m",
  "य": "y",
  "र": "r",
  "ऱ": "r",
  "ल": "l",
  "ळ": "l",
  "व": "v",
  "श": "sh",
  "ष": "sh",
  "स": "s",
  "ह": "h",
  "क़": "k",
  "ख़": "kh",
  "ग़": "g",
  "ज़": "z",
  "ड़": "d",
  "ढ़": "dh",
  "फ़": "f",
};

const SPECIAL_CONJUNCTS: Array<[string, string]> = [
  ["ज्ञ", "dny"],
  ["क्ष", "ksh"],
  ["श्र", "shr"],
  ["त्र", "tr"],
];

const HALANT = "्";
const NUKTA = "़";
const ANUSVARA = "ं";
const CHANDRABINDU = "ँ";
const VISARGA = "ः";

const LABIAL_CONSONANTS = new Set(["प", "फ", "ब", "भ", "म"]);

export function devanagariDigitsToAscii(input: string): string {
  return input.replace(/[०-९]/g, (ch) => DEVANAGARI_DIGITS[ch] ?? ch);
}

export function containsDevanagari(input: string): boolean {
  return /[\u0900-\u097F]/.test(input);
}

/**
 * Rule-based Marathi Devanagari -> Latin transliteration.
 * Optimized for Marathi personal names and searchability (not strict IAST).
 */
export function transliterateDevanagariToLatin(input: string): string {
  if (!input) return "";

  const normalized = devanagariDigitsToAscii(input.normalize("NFC"));
  const tokens = normalized.split(/(\s+)/);

  return tokens
    .map((token) => (/^\s+$/.test(token) ? token : transliterateWord(token)))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

const DEVANAGARI_LETTER_OR_DIGIT_RE = /[\u0900-\u0963\u0966-\u097F]/;

function isBoundary(ch: string | undefined): boolean {
  return !ch || !DEVANAGARI_LETTER_OR_DIGIT_RE.test(ch);
}

const MARATHI_COMPOUND_SUFFIXES = [
  "कर",
  "मुख",
  "राव",
  "पुर",
  "पूर",
  "गाव",
  "गांव",
  "वाड",
  "वाडी",
  "दार",
  "पंत",
  "भाऊ",
];

function isConsonantWithInherentA(word: string, idx: number): boolean {
  const ch = word[idx];
  if (!ch || !(ch in CONSONANTS)) return false;
  const next = word[idx + 1];
  // Has inherent 'a' if NOT followed by halant, vowel sign, anusvara, chandrabindu, or nukta
  return (
    next !== undefined &&
    next !== HALANT &&
    !(next in VOWEL_SIGNS) &&
    next !== ANUSVARA &&
    next !== CHANDRABINDU &&
    next !== NUKTA &&
    DEVANAGARI_LETTER_OR_DIGIT_RE.test(next)
  );
}

function transliterateWord(word: string): string {
  let out = "";
  let i = 0;

  while (i < word.length) {
    const ch = word[i]!;

    // Handle Marathi/Indic 3-codepoint conjuncts with halant (ज्ञ, क्ष, श्र, त्र)
    let matchedConjunct: { latin: string; length: number } | null = null;
    for (const [conjunct, latin] of SPECIAL_CONJUNCTS) {
      if (word.startsWith(conjunct, i)) {
        matchedConjunct = { latin, length: conjunct.length };
        break;
      }
    }

    if (matchedConjunct) {
      i += matchedConjunct.length;
      const next = word[i];
      if (next === HALANT) {
        out += matchedConjunct.latin;
        i += 1;
      } else if (next && next in VOWEL_SIGNS) {
        out += matchedConjunct.latin + VOWEL_SIGNS[next];
        i += 1;
      } else if (isBoundary(next) && out.length > 0) {
        out += matchedConjunct.latin;
      } else {
        out += matchedConjunct.latin + "a";
      }
      continue;
    }

    if (ch in CONSONANTS) {
      let base = CONSONANTS[ch]!;
      const startIdx = i;
      i += 1;

      if (word[i] === NUKTA) {
        if (ch === "फ") base = "f";
        else if (ch === "ज") base = "z";
        else if (ch === "क") base = "q";
        i += 1;
      }

      const next = word[i];
      if (next === HALANT) {
        out += base;
        i += 1;
      } else if (next && next in VOWEL_SIGNS) {
        out += base + VOWEL_SIGNS[next];
        i += 1;
      } else if (next === ANUSVARA || next === CHANDRABINDU) {
        const afterAnusvara = word[i + 1];
        const nasal = afterAnusvara && LABIAL_CONSONANTS.has(afterAnusvara) ? "m" : "n";
        out += base + "a" + nasal;
        i += 1;
      } else if (isBoundary(next) && out.length > 0) {
        // Word-final schwa deletion for natural Marathi names: पाटील -> patil, कळसकर -> kalaskar
        out += base;
      } else if (
        out.length >= 2 &&
        MARATHI_COMPOUND_SUFFIXES.includes(
          word.slice(i).replace(/[^\u0900-\u0963\u0966-\u097F]+$/, "")
        ) &&
        isConsonantWithInherentA(word, startIdx)
      ) {
        // Medial schwa deletion before common Marathi compound/surname suffixes:
        // कळसकर -> kalaskar, देशमुख -> deshmukh, निंबाळकर -> nimbalkar, सावरकर -> savarkar
        out += base;
      } else {
        out += base + "a";
      }
      continue;
    }

    if (ch in INDEPENDENT_VOWELS) {
      out += INDEPENDENT_VOWELS[ch];
      i += 1;
      continue;
    }

    if (ch in VOWEL_SIGNS) {
      out += VOWEL_SIGNS[ch];
      i += 1;
      continue;
    }

    if (ch === ANUSVARA || ch === CHANDRABINDU) {
      const next = word[i + 1];
      out += next && LABIAL_CONSONANTS.has(next) ? "m" : "n";
      i += 1;
      continue;
    }

    if (ch === VISARGA) {
      out += "h";
      i += 1;
      continue;
    }

    if (ch === HALANT || ch === NUKTA) {
      i += 1;
      continue;
    }

    // Pass through Latin letters, numbers, punctuation
    out += ch;
    i += 1;
  }

  return out;
}
