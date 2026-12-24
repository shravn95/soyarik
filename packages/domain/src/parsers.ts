import { devanagariDigitsToAscii } from "./transliterate";

export type ParsedCategory = "bride" | "groom";
export type ParsedMaritalStatus =
  | "never_married"
  | "remarriage"
  | "divorced"
  | "widowed"
  | "other";

export function cleanText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  return str.length > 0 ? str : null;
}

export function parseSrNo(value: unknown): number | null {
  const str = cleanText(value);
  if (!str) return null;
  const digits = devanagariDigitsToAscii(str).replace(/[^\d]/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseCategory(raw: unknown): ParsedCategory | null {
  const str = cleanText(raw);
  if (!str) return null;
  const lower = str.toLowerCase();

  if (
    lower.includes("युवती") ||
    lower.includes("वधू") ||
    lower.includes("bride") ||
    lower.includes("female") ||
    lower === "f" ||
    lower.includes("mulgi") ||
    lower.includes("मुलगी")
  ) {
    return "bride";
  }

  if (
    lower.includes("युवक") ||
    lower.includes("वर") ||
    lower.includes("groom") ||
    lower.includes("male") ||
    lower === "m" ||
    lower.includes("mulga") ||
    lower.includes("मुलगा")
  ) {
    return "groom";
  }

  return null;
}

/**
 * Parses Indian matrimony heights into integer inches.
 * Crucial: "5.10" means 5 ft 10 in (70 inches), NOT 5.1 feet!
 */
export function parseHeightToInches(raw: unknown): number | null {
  const str = cleanText(raw);
  if (!str) return null;

  const ascii = devanagariDigitsToAscii(str).toLowerCase().trim();

  // Case 1: centimeters (e.g., "165 cm" or "165 सेमी")
  const cmMatch = ascii.match(/(\d{3}(?:\.\d+)?)\s*(?:cm|सेमी|सेंमी)/);
  if (cmMatch?.[1]) {
    const cm = Number.parseFloat(cmMatch[1]);
    if (cm >= 100 && cm <= 230) return Math.round(cm / 2.54);
  }

  // Case 2: feet + inches (e.g., "5.10", "5'10\"", "5 ft 10 in", "5 फूट 6 इंच")
  const ftInMatch = ascii.match(
    /^([3-7])\s*(?:\.|'|ft|foot|feet|फूट|फुट|-)\s*(\d{1,2})?\s*(?:"|''|in|inch|inches|इंच)?/
  );
  if (ftInMatch?.[1]) {
    const feet = Number.parseInt(ftInMatch[1], 10);
    const inchesRaw = ftInMatch[2];
    const inches = inchesRaw !== undefined ? Number.parseInt(inchesRaw, 10) : 0;
    if (inches >= 0 && inches <= 11) {
      return feet * 12 + inches;
    }
  }

  // Case 3: bare integer feet (e.g., "5")
  const bareFeet = ascii.match(/^([3-7])$/);
  if (bareFeet?.[1]) {
    return Number.parseInt(bareFeet[1], 10) * 12;
  }

  return null;
}

export function formatInchesToHeight(inches: number | null): string | null {
  if (inches === null || inches <= 0) return null;
  const ft = Math.floor(inches / 12);
  const rem = inches % 12;
  return `${ft}'${rem}"`;
}

/**
 * Extracts normalized Indian phone numbers from free-text multi-number cells.
 */
export function parsePhoneNumbers(raw: unknown): Array<{ phone: string; phoneRaw: string }> {
  const str = cleanText(raw);
  if (!str) return [];

  const ascii = devanagariDigitsToAscii(str);
  const chunks = ascii.split(/[,;/|\n]+|(?:\s+and\s+)|(?:\s+&\s+)/i);
  const seen = new Set<string>();
  const results: Array<{ phone: string; phoneRaw: string }> = [];

  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;

    // Extract contiguous digit sequences (allowing internal spaces/hyphens)
    const candidates = trimmed.match(/\+?\d[\d\s\-]{5,15}\d/g) ?? [];
    for (const candidate of candidates) {
      let digits = candidate.replace(/\D/g, "");
      if (digits.length === 12 && digits.startsWith("91")) {
        digits = digits.slice(2);
      } else if (digits.length === 11 && digits.startsWith("0")) {
        digits = digits.slice(1);
      }

      if (digits.length < 7 || digits.length > 13) continue;
      if (seen.has(digits)) continue;
      seen.add(digits);
      results.push({ phone: digits, phoneRaw: candidate.trim() });
    }
  }

  return results;
}

export function parseDobAndYear(
  dobRaw: unknown,
  birthYearRaw: unknown
): { dob: string | null; dobRaw: string | null; birthYear: number | null } {
  let dob: string | null = null;
  let birthYear: number | null = null;

  // Handle JS Date objects emitted by ExcelJS
  if (dobRaw instanceof Date && !Number.isNaN(dobRaw.getTime())) {
    const y = dobRaw.getUTCFullYear();
    const m = String(dobRaw.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dobRaw.getUTCDate()).padStart(2, "0");
    if (y >= 1950 && y <= 2015) {
      dob = `${y}-${m}-${d}`;
      birthYear = y;
    }
  }

  const dobText = cleanText(dobRaw instanceof Date ? dob : dobRaw);

  if (!dob && dobText) {
    const ascii = devanagariDigitsToAscii(dobText);

    // YYYY-MM-DD
    const isoMatch = ascii.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
    // DD/MM/YYYY or DD-MM-YYYY
    const dmyMatch = ascii.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);

    if (isoMatch?.[1] && isoMatch[2] && isoMatch[3]) {
      const y = Number.parseInt(isoMatch[1], 10);
      const m = Number.parseInt(isoMatch[2], 10);
      const d = Number.parseInt(isoMatch[3], 10);
      if (y >= 1950 && y <= 2015 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        dob = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        birthYear = y;
      }
    } else if (dmyMatch?.[1] && dmyMatch[2] && dmyMatch[3]) {
      const d = Number.parseInt(dmyMatch[1], 10);
      const m = Number.parseInt(dmyMatch[2], 10);
      const y = Number.parseInt(dmyMatch[3], 10);
      if (y >= 1950 && y <= 2015 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        dob = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
        birthYear = y;
      }
    } else {
      const yearMatch = ascii.match(/\b(19[5-9]\d|20[0-1]\d)\b/);
      if (yearMatch?.[1]) birthYear = Number.parseInt(yearMatch[1], 10);
    }
  }

  // Fallback to explicit birth_year column
  const yearText = cleanText(birthYearRaw);
  if (yearText) {
    const asciiYear = devanagariDigitsToAscii(yearText);
    const match = asciiYear.match(/\b(19[5-9]\d|20[0-1]\d)\b/);
    if (match?.[1]) {
      const parsed = Number.parseInt(match[1], 10);
      if (!birthYear) birthYear = parsed;
    }
  }

  return {
    dob,
    dobRaw: dobText,
    birthYear,
  };
}

/**
 * Parses Marathi/English free-text income into annualized INR integer.
 * Examples:
 *  - "रू. 13 लक्ष वार्षिक" -> 1300000
 *  - "रू. 40,000/- दरमहा" -> 480000
 *  - "12 LPA" -> 1200000
 *  - "1.2 Cr" -> 12000000
 */
export function parseIncomeToAnnualInr(raw: unknown): number | null {
  const str = cleanText(raw);
  if (!str) return null;

  const ascii = devanagariDigitsToAscii(str).toLowerCase().replace(/,/g, "");
  const numMatch = ascii.match(/(\d+(?:\.\d+)?)/);
  if (!numMatch?.[1]) return null;

  const value = Number.parseFloat(numMatch[1]);
  if (!Number.isFinite(value) || value <= 0) return null;

  const isMonthly =
    /दरमहा|महिना|प्रतिमाह|मासिक|month|per\s*month|\/m\b|pm\b/.test(ascii);
  const isCrore = /करोड|कोटी|crore|\bcr\b/.test(ascii);
  const isLakh = /लक्ष|लाख|lakh|lac|\blpa\b/.test(ascii);
  const isThousand = /हजार|\bk\b/.test(ascii);

  let amount = value;
  if (isCrore) amount = value * 10_000_000;
  else if (isLakh) amount = value * 100_000;
  else if (isThousand) amount = value * 1_000;

  if (isMonthly && !/lpa/.test(ascii)) {
    amount *= 12;
  }

  // Heuristic: bare small numbers like "13" without units in matrimony biodata are usually lakhs/yr
  if (!isCrore && !isLakh && !isThousand && !isMonthly && value >= 1 && value <= 99) {
    amount = value * 100_000;
  }

  const rounded = Math.round(amount);
  if (rounded < 10_000 || rounded > 500_000_000) return null;
  return rounded;
}

export function parseMaritalStatus(remarksRaw: unknown): ParsedMaritalStatus {
  const str = cleanText(remarksRaw);
  if (!str) return "never_married";
  const lower = str.toLowerCase();

  if (
    lower.includes("पुर्नविवाह") ||
    lower.includes("पुनर्विवाह") ||
    lower.includes("पुनःर्विवाह") ||
    lower.includes("पुर्नःविवाह") ||
    lower.includes("पुनः विवाह") ||
    lower.includes("पूनः विवाह") ||
    lower.includes("पुर्नविवाहित") ||
    lower.includes("पुनर्विवाहित") ||
    lower.includes("नाममात्र विवाह") ||
    lower.includes("remarriage") ||
    lower.includes("re-marriage") ||
    lower.includes("second marriage")
  ) {
    return "remarriage";
  }

  if (lower.includes("घटस्फोट") || lower.includes("divorce")) {
    return "divorced";
  }

  if (lower.includes("विधवा") || lower.includes("विधुर") || lower.includes("widow")) {
    return "widowed";
  }

  return "never_married";
}

export function parseHasDisability(remarksRaw: unknown): boolean {
  const str = cleanText(remarksRaw);
  if (!str) return false;
  const lower = str.toLowerCase();

  return (
    lower.includes("अपंग") ||
    lower.includes("दिव्यांग") ||
    lower.includes("विकलांग") ||
    lower.includes("disab") ||
    lower.includes("handicap") ||
    lower.includes("divyang")
  );
}

/**
 * Coarse education rank (1..5) for preference filtering & scoring.
 */
export function parseEducationLevel(raw: unknown): number | null {
  const str = cleanText(raw);
  if (!str) return null;
  const lower = str.toLowerCase();

  if (
    /\b(ph\.?d|md|ms\b|mbbs|bds|bams|bhms|ca\b|cs\b|cma|doctor|डॉक्टर)\b/.test(lower)
  ) {
    return 5;
  }

  if (
    /\b(m\.?e\.?|m\.?tech|m\.?sc|m\.?com|m\.?a\.?|mba|mca|m\.?pharm|ll\.?m|pgdm|post\s*grad|पदव्युत्तर)\b/.test(
      lower
    )
  ) {
    return 4;
  }

  if (
    /\b(b\.?e\.?|b\.?tech|b\.?sc|b\.?com|b\.?a\.?|bcs|bca|bba|b\.?pharm|b\.?arch|ll\.?b|b\.?ed|graduate|पदवी)\b/.test(
      lower
    )
  ) {
    return 3;
  }

  if (/\b(diploma|polytechnic|डिप्लोमा|पॉलिटेक्निक)\b/.test(lower)) {
    return 2;
  }

  if (/\b(10th|12th|ssc|hsc|iti|१०वी|१२वी|दहावी|बारावी)\b/.test(lower)) {
    return 1;
  }

  return null;
}

const CITY_PATTERNS: Array<{ canonical: string; patterns: RegExp[] }> = [
  { canonical: "Pune", patterns: [/\bpune\b/i, /\bpimpri\b/i, /\bchinchwad\b/i, /\bhijewadi\b/i, /\bhinjewadi\b/i, /पुणे/, /पिंपरी/] },
  { canonical: "Mumbai", patterns: [/\bnavi\s*mumbai\b/i, /\bmumbai\b/i, /\bbombay\b/i, /मुंबई/, /नवी मुंबई/] },
  { canonical: "Thane", patterns: [/\bthane\b/i, /\bkalyan\b/i, /\bdombivli\b/i, /ठाणे/, /कल्याण/] },
  { canonical: "Nagpur", patterns: [/\bnagpur\b/i, /नागपूर/, /नागपुर/] },
  { canonical: "Amravati", patterns: [/\bamravati\b/i, /अमरावती/] },
  { canonical: "Nashik", patterns: [/\bnashik\b/i, /\bnasik\b/i, /नाशिक/] },
  { canonical: "Chhatrapati Sambhajinagar", patterns: [/\bsambhajinagar\b/i, /\baurangabad\b/i, /संभाजीनगर/, /औरंगाबाद/] },
  { canonical: "Akola", patterns: [/\bakola\b/i, /अकोला/] },
  { canonical: "Wardha", patterns: [/\bwardha\b/i, /वर्धा/] },
  { canonical: "Yavatmal", patterns: [/\byavatmal\b/i, /यवतमाळ/, /यवतमाल/] },
  { canonical: "Buldhana", patterns: [/\bbuldhana\b/i, /बुलढाणा/, /बुलडाणा/] },
  { canonical: "Washim", patterns: [/\bwashim\b/i, /वाशिम/, /वाशीम/] },
  { canonical: "Chandrapur", patterns: [/\bchandrapur\b/i, /चंद्रपूर/] },
  { canonical: "Jalgaon", patterns: [/\bjalgaon\b/i, /जळगाव/, /जळगांव/] },
  { canonical: "Dhule", patterns: [/\bdhule\b/i, /धुळे/] },
  { canonical: "Kolhapur", patterns: [/\bkolhapur\b/i, /कोल्हापूर/] },
  { canonical: "Solapur", patterns: [/\bsolapur\b/i, /सोलापूर/] },
  { canonical: "Satara", patterns: [/\bsatara\b/i, /सातारा/] },
  { canonical: "Sangli", patterns: [/\bsangli\b/i, /सांगली/] },
  { canonical: "Ahilyanagar", patterns: [/\bahmednagar\b/i, /\bahilyanagar\b/i, /अहमदनगर/, /अहिल्यानगर/] },
  { canonical: "Latur", patterns: [/\blatur\b/i, /लातूर/] },
  { canonical: "Nanded", patterns: [/\bnanded\b/i, /नांदेड/] },
  { canonical: "Jalna", patterns: [/\bjalna\b/i, /जालना/] },
  { canonical: "Beed", patterns: [/\bbeed\b/i, /बीड/] },
  { canonical: "Bengaluru", patterns: [/\bbengaluru\b/i, /\bbangalore\b/i, /बंगळूर/, /बेंगलोर/] },
  { canonical: "Hyderabad", patterns: [/\bhyderabad\b/i, /हैदराबाद/] },
  { canonical: "Delhi NCR", patterns: [/\bdelhi\b/i, /\bnoida\b/i, /\bgurgaon\b/i, /\bgurugram\b/i, /दिल्ली/] },
  { canonical: "Indore", patterns: [/\bindore\b/i, /इंदूर/, /इंदोर/] },
  { canonical: "Surat", patterns: [/\bsurat\b/i, /सुरत/] },
  { canonical: "Ahmedabad", patterns: [/\bahmedabad\b/i, /अहमदाबाद/] },
  { canonical: "Chennai", patterns: [/\bchennai\b/i, /चेन्नई/] },
];

export function extractWorkCity(occupationRaw: unknown, addressRaw: unknown): string | null {
  const sources = [cleanText(occupationRaw), cleanText(addressRaw)].filter(
    (s): s is string => s !== null
  );

  for (const source of sources) {
    for (const entry of CITY_PATTERNS) {
      if (entry.patterns.some((p) => p.test(source))) {
        return entry.canonical;
      }
    }
  }
  return null;
}

export function normalizeSubCaste(raw: unknown): string | null {
  const str = cleanText(raw);
  if (!str) return null;
  const compact = str.replace(/\s+/g, "").toLowerCase();

  if (compact.includes("फुलमाळी") || compact.includes("phulmali") || compact.includes("fulmali")) {
    return "फुलमाळी";
  }
  if (compact.includes("गासेमाळी") || compact.includes("gasemali")) {
    return "गासेमाळी";
  }
  if (compact.includes("सावतामाळी") || compact.includes("savtamali") || compact.includes("sawtamali")) {
    return "सावतामाळी";
  }
  if (compact.includes("कोसरे") || compact.includes("kosare")) {
    return "कोसरेमाळी";
  }
  if (compact.includes("जिरेमाळी") || compact.includes("jiremali")) {
    return "जिरेमाळी";
  }
  if (compact.includes("हळदी") || compact.includes("haldi")) {
    return "हळदीमाळी";
  }
  if (compact.includes("लोणारे") || compact.includes("lonare")) {
    return "लोणारेमाळी";
  }

  return str.replace(/\s+/g, " ").trim();
}
