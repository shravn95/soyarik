import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  passesHardFilters,
  rankCandidatesForDeck,
  scoreCandidate,
  type ScoringCandidateInput,
} from "./scoring";

const baseCandidate: ScoringCandidateInput = {
  category: "bride",
  birthYear: 1999,
  heightInches: 64,
  subCaste: "फुलमाळी",
  workCity: "Pune",
  educationLevel: 3,
  incomeAnnualInr: 900_000,
  maritalStatus: "never_married",
  hasDisability: false,
  catalogSlugs: ["amravati-26-27"],
  srNo: 29,
};

describe("compatibility scoring engine", () => {
  it("gives 100 when all active criteria match", () => {
    const res = scoreCandidate(baseCandidate, {
      targetCategory: "bride",
      minBirthYear: 1997,
      maxBirthYear: 2001,
      minHeightInches: 62,
      maxHeightInches: 66,
      preferredCities: ["Pune", "Mumbai"],
      preferredSubCastes: ["फुलमाळी"],
      minEducationLevel: 3,
      minIncomeAnnualInr: 800_000,
      acceptRemarriage: false,
    });
    assert.equal(res.score, 100);
    assert.equal(res.missedCriteria.length, 0);
    assert.equal(res.unknownCriteria.length, 0);
  });

  it("keeps null candidate fields neutral instead of penalizing them", () => {
    const sparseCandidate: ScoringCandidateInput = {
      ...baseCandidate,
      incomeAnnualInr: null,
      subCaste: null,
    };

    const res = scoreCandidate(sparseCandidate, {
      targetCategory: "bride",
      minBirthYear: 1997,
      maxBirthYear: 2001,
      preferredCities: ["Pune"],
      preferredSubCastes: ["फुलमाळी"],
      minIncomeAnnualInr: 1_000_000,
    });

    // Only birthYear and workCity are evaluated — both match -> 100!
    assert.equal(res.score, 100);
    assert.deepEqual(res.unknownCriteria.sort(), ["income", "subCaste"]);
    assert.equal(res.evaluatedCount, 2);
    assert.equal(res.activeCount, 4);
  });

  it("awards partial credit for near-miss birth year, height, education, and income", () => {
    const nearMiss: ScoringCandidateInput = {
      ...baseCandidate,
      birthYear: 1996, // 1 yr below min 1997 -> 0.6
      heightInches: 61, // 1 inch below min 62 -> 0.55
      educationLevel: 2, // 1 below min 3 -> 0.5
      incomeAnnualInr: 850_000, // 85% of 10L -> 0.5
    };
    const res = scoreCandidate(nearMiss, {
      targetCategory: "bride",
      minBirthYear: 1997,
      maxBirthYear: 2001,
      minHeightInches: 62,
      maxHeightInches: 66,
      minEducationLevel: 3,
      minIncomeAnnualInr: 1_000_000,
    });
    assert.ok(res.score > 45 && res.score < 65, `Expected partial score, got ${res.score}`);
    assert.equal(res.partialCriteria.length, 4);
  });

  it("enforces hard filters for category, remarriage, disability, and catalog", () => {
    assert.equal(
      passesHardFilters(baseCandidate, { targetCategory: "groom" }),
      false
    );
    assert.equal(
      passesHardFilters(
        { ...baseCandidate, maritalStatus: "remarriage" },
        { targetCategory: "bride", acceptRemarriage: false }
      ),
      false
    );
    assert.equal(
      passesHardFilters(
        { ...baseCandidate, hasDisability: true },
        { targetCategory: "bride", acceptDisability: false }
      ),
      false
    );
    assert.equal(
      passesHardFilters(baseCandidate, {
        targetCategory: "bride",
        preferredCatalogSlugs: ["shegaon-26-27"],
      }),
      false
    );
  });

  it("ranks candidates best-first and breaks ties using evaluated count", () => {
    const perfectRich = { ...baseCandidate, srNo: 5 };
    const perfectSparse = { ...baseCandidate, srNo: 1, incomeAnnualInr: null };
    const mismatch = { ...baseCandidate, srNo: 2, workCity: "Nagpur", birthYear: 1990 };

    const ranked = rankCandidatesForDeck([mismatch, perfectSparse, perfectRich], {
      targetCategory: "bride",
      minBirthYear: 1998,
      maxBirthYear: 2002,
      preferredCities: ["Pune"],
      minIncomeAnnualInr: 700_000,
    });

    assert.deepEqual(
      ranked.map((r) => r.candidate.srNo),
      [5, 1, 2]
    );
    assert.equal(ranked[0]?.compatibility.score, 100);
    assert.equal(ranked[1]?.compatibility.score, 100);
    assert.ok((ranked[2]?.compatibility.score ?? 100) < 50);
  });
});
