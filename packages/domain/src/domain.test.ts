import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildNameSearchFields,
  extractWorkCity,
  formatInchesToHeight,
  normalizeSearchQuery,
  parseCategory,
  parseDobAndYear,
  parseEducationLevel,
  parseHasDisability,
  parseHeightToInches,
  parseIncomeToAnnualInr,
  parseMaritalStatus,
  parsePhoneNumbers,
  toPhoneticKey,
  transliterateDevanagariToLatin,
} from "./index";

describe("transliteration & phonetic matching", () => {
  it("transliterates common Marathi names with schwa deletion", () => {
    assert.equal(transliterateDevanagariToLatin("पल्लवी कळसकर"), "pallavi kalaskar");
    assert.equal(transliterateDevanagariToLatin("अमोल पाटील"), "amol patil");
    assert.equal(transliterateDevanagariToLatin("ज्ञानेश्वर देशमुख"), "dnyaneshvar deshmukh");
    assert.equal(transliterateDevanagariToLatin("सावरकर"), "savarkar");
    assert.equal(transliterateDevanagariToLatin("निंबाळकर"), "nimbalkar");
  });

  it("converges Devanagari and English spellings to the same phonetic key", () => {
    assert.equal(toPhoneticKey("पल्लवी कळसकर"), toPhoneticKey("Pallavi Kalaskar"));
    assert.equal(toPhoneticKey("अमोल पाटील"), toPhoneticKey("Amol Pateel"));
    assert.equal(toPhoneticKey("कलसकर"), toPhoneticKey("कळसकर"));
  });

  it("builds complete name search fields and strips honorifics", () => {
    const fields = buildNameSearchFields("कु. पल्लवी कळसकर");
    assert.equal(fields.nameMr, "कु. पल्लवी कळसकर");
    assert.equal(fields.nameEn, "pallavi kalaskar");
    assert.ok(fields.namePhonetic.length > 0);
  });

  it("normalizes mixed search queries including Devanagari digits", () => {
    const q = normalizeSearchQuery("१०१");
    assert.equal(q.digits, "101");
  });

  it("converges spoken-style Marathi and Indian-English variants", () => {
    const spoken = normalizeSearchQuery("पल्लवी कळसकर.");
    assert.equal(spoken.phonetic, toPhoneticKey("Pallavi Kalaskar"));
    assert.equal(toPhoneticKey("वैष्णवी"), toPhoneticKey("Vaishnawi"));
    assert.equal(toPhoneticKey("देशमुख।"), toPhoneticKey("Deshmukh"));
    assert.equal(normalizeSearchQuery("१०१।").digits, "101");
  });
});

describe("domain parsers", () => {
  it("parses Indian matrimony height accurately (5.10 -> 70 inches)", () => {
    assert.equal(parseHeightToInches("5.10"), 70);
    assert.equal(parseHeightToInches("5.3"), 63);
    assert.equal(parseHeightToInches("5'11\""), 71);
    assert.equal(parseHeightToInches("5 फूट 6 इंच"), 66);
    assert.equal(parseHeightToInches("165 cm"), 65);
    assert.equal(formatInchesToHeight(70), "5'10\"");
  });

  it("parses and deduplicates multi-number phone cells", () => {
    const phones = parsePhoneNumbers("+91 98220 12345 / ०९८२२०१२३४५, 9876543210");
    assert.deepEqual(
      phones.map((p) => p.phone),
      ["9822012345", "9876543210"]
    );
  });

  it("parses dates and birth years", () => {
    assert.deepEqual(parseDobAndYear("15/08/1996", null), {
      dob: "1996-08-15",
      dobRaw: "15/08/1996",
      birthYear: 1996,
    });
    assert.deepEqual(parseDobAndYear(null, "१९९४"), {
      dob: null,
      dobRaw: null,
      birthYear: 1994,
    });
  });

  it("parses Marathi and English income text into annual INR", () => {
    assert.equal(parseIncomeToAnnualInr("रू. 13 लक्ष वार्षिक"), 1_300_000);
    assert.equal(parseIncomeToAnnualInr("रू. 40,000/- दरमहा"), 480_000);
    assert.equal(parseIncomeToAnnualInr("12 LPA"), 1_200_000);
    assert.equal(parseIncomeToAnnualInr("1.5 Cr"), 15_000_000);
  });

  it("parses category, marital status, disability, education, and city", () => {
    assert.equal(parseCategory("युवती"), "bride");
    assert.equal(parseCategory("युवक"), "groom");
    assert.equal(parseMaritalStatus("पुर्नविवाह"), "remarriage");
    assert.equal(parseHasDisability("अपंगत्व"), true);
    assert.equal(parseEducationLevel("B.E. Computer"), 3);
    assert.equal(parseEducationLevel("MBA Finance"), 4);
    assert.equal(parseEducationLevel("MBBS MD"), 5);
    assert.equal(extractWorkCity("TCS Pune", "Amravati"), "Pune");
    assert.equal(extractWorkCity("शेती", "नागपूर"), "Nagpur");
  });
});
