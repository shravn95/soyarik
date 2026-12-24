import { normalizeSubCaste } from "./parsers";

export type MatchCriterionKey =
  | "birthYear"
  | "height"
  | "workCity"
  | "subCaste"
  | "education"
  | "income"
  | "maritalStatus";

export interface ScoringCandidateInput {
  category: "bride" | "groom";
  birthYear: number | null;
  heightInches: number | null;
  subCaste: string | null;
  workCity: string | null;
  educationLevel: number | null;
  incomeAnnualInr: number | null;
  maritalStatus: "never_married" | "remarriage" | "divorced" | "widowed" | "other";
  hasDisability: boolean;
  catalogSlugs?: string[];
  srNo?: number | null;
}

export interface ScoringPreferencesInput {
  targetCategory: "bride" | "groom";
  preferredCatalogSlugs?: string[];
  minBirthYear?: number | null;
  maxBirthYear?: number | null;
  minHeightInches?: number | null;
  maxHeightInches?: number | null;
  preferredSubCastes?: string[];
  preferredCities?: string[];
  minEducationLevel?: number | null;
  minIncomeAnnualInr?: number | null;
  acceptRemarriage?: boolean;
  acceptDisability?: boolean;
}

export interface CompatibilityScoreResult {
  score: number;
  matchedCriteria: MatchCriterionKey[];
  partialCriteria: MatchCriterionKey[];
  missedCriteria: MatchCriterionKey[];
  unknownCriteria: MatchCriterionKey[];
  evaluatedCount: number;
  activeCount: number;
}

const WEIGHTS: Record<MatchCriterionKey, number> = {
  birthYear: 25,
  height: 15,
  workCity: 15,
  subCaste: 15,
  education: 12,
  income: 10,
  maritalStatus: 8,
};

function isRemarriageStatus(status: ScoringCandidateInput["maritalStatus"]): boolean {
  return status === "remarriage" || status === "divorced" || status === "widowed";
}

/**
 * Checks hard eligibility filters before scoring a candidate for the swipe deck.
 */
export function passesHardFilters(
  candidate: ScoringCandidateInput,
  prefs: ScoringPreferencesInput
): boolean {
  if (candidate.category !== prefs.targetCategory) return false;

  if (prefs.acceptRemarriage === false && isRemarriageStatus(candidate.maritalStatus)) {
    return false;
  }

  if (prefs.acceptDisability === false && candidate.hasDisability) {
    return false;
  }

  if (prefs.preferredCatalogSlugs && prefs.preferredCatalogSlugs.length > 0) {
    const candidateSlugs = candidate.catalogSlugs ?? [];
    if (!prefs.preferredCatalogSlugs.some((slug) => candidateSlugs.includes(slug))) {
      return false;
    }
  }

  return true;
}

/**
 * Pure compatibility scoring engine (0-100).
 * Neutral-on-null rule: missing candidate fields do NOT penalize a profile;
 * only criteria that are both requested by the user and present on the candidate
 * count toward the denominator.
 */
export function scoreCandidate(
  candidate: ScoringCandidateInput,
  prefs: ScoringPreferencesInput
): CompatibilityScoreResult {
  const matchedCriteria: MatchCriterionKey[] = [];
  const partialCriteria: MatchCriterionKey[] = [];
  const missedCriteria: MatchCriterionKey[] = [];
  const unknownCriteria: MatchCriterionKey[] = [];

  let earnedWeight = 0;
  let possibleWeight = 0;
  let activeCount = 0;
  let evaluatedCount = 0;

  const record = (
    key: MatchCriterionKey,
    fraction: number | null
  ) => {
    activeCount += 1;
    if (fraction === null) {
      unknownCriteria.push(key);
      return;
    }
    evaluatedCount += 1;
    possibleWeight += WEIGHTS[key];
    earnedWeight += WEIGHTS[key] * fraction;

    if (fraction >= 1) matchedCriteria.push(key);
    else if (fraction > 0) partialCriteria.push(key);
    else missedCriteria.push(key);
  };

  // 1. Birth Year Range
  if (prefs.minBirthYear != null || prefs.maxBirthYear != null) {
    if (candidate.birthYear == null) {
      record("birthYear", null);
    } else {
      const min = prefs.minBirthYear ?? -Infinity;
      const max = prefs.maxBirthYear ?? Infinity;
      if (candidate.birthYear >= min && candidate.birthYear <= max) {
        record("birthYear", 1);
      } else {
        const diff = Math.min(Math.abs(candidate.birthYear - min), Math.abs(candidate.birthYear - max));
        if (diff === 1) record("birthYear", 0.6);
        else if (diff === 2) record("birthYear", 0.25);
        else record("birthYear", 0);
      }
    }
  }

  // 2. Height Range (inches)
  if (prefs.minHeightInches != null || prefs.maxHeightInches != null) {
    if (candidate.heightInches == null) {
      record("height", null);
    } else {
      const min = prefs.minHeightInches ?? -Infinity;
      const max = prefs.maxHeightInches ?? Infinity;
      if (candidate.heightInches >= min && candidate.heightInches <= max) {
        record("height", 1);
      } else {
        const diff = Math.min(
          Math.abs(candidate.heightInches - min),
          Math.abs(candidate.heightInches - max)
        );
        if (diff === 1) record("height", 0.55);
        else record("height", 0);
      }
    }
  }

  // 3. Work City
  if (prefs.preferredCities && prefs.preferredCities.length > 0) {
    if (!candidate.workCity) {
      record("workCity", null);
    } else {
      const cityLower = candidate.workCity.trim().toLowerCase();
      const hit = prefs.preferredCities.some((c) => c.trim().toLowerCase() === cityLower);
      record("workCity", hit ? 1 : 0);
    }
  }

  // 4. Sub-caste (शाखा)
  if (prefs.preferredSubCastes && prefs.preferredSubCastes.length > 0) {
    const candidateSubCaste = normalizeSubCaste(candidate.subCaste);
    if (!candidateSubCaste) {
      record("subCaste", null);
    } else {
      const hit = prefs.preferredSubCastes.some(
        (sc) => normalizeSubCaste(sc) === candidateSubCaste
      );
      record("subCaste", hit ? 1 : 0);
    }
  }

  // 5. Education Level (1..5)
  if (prefs.minEducationLevel != null) {
    if (candidate.educationLevel == null) {
      record("education", null);
    } else if (candidate.educationLevel >= prefs.minEducationLevel) {
      record("education", 1);
    } else if (candidate.educationLevel === prefs.minEducationLevel - 1) {
      record("education", 0.5);
    } else {
      record("education", 0);
    }
  }

  // 6. Minimum Annual Income (INR)
  if (prefs.minIncomeAnnualInr != null && prefs.minIncomeAnnualInr > 0) {
    if (candidate.incomeAnnualInr == null) {
      record("income", null);
    } else if (candidate.incomeAnnualInr >= prefs.minIncomeAnnualInr) {
      record("income", 1);
    } else if (candidate.incomeAnnualInr >= prefs.minIncomeAnnualInr * 0.8) {
      record("income", 0.5);
    } else {
      record("income", 0);
    }
  }

  // 7. Marital Status alignment (scored when acceptRemarriage is true or explicitly checked)
  if (prefs.acceptRemarriage === false) {
    record("maritalStatus", isRemarriageStatus(candidate.maritalStatus) ? 0 : 1);
  }

  // If user set no active filters (or every active field was null on this candidate),
  // return a neutral baseline score rather than 0%.
  const score =
    possibleWeight === 0 ? 75 : Math.round((earnedWeight / possibleWeight) * 100);

  return {
    score: Math.max(0, Math.min(100, score)),
    matchedCriteria,
    partialCriteria,
    missedCriteria,
    unknownCriteria,
    evaluatedCount,
    activeCount,
  };
}

export interface ScoredCandidateItem<T extends ScoringCandidateInput> {
  candidate: T;
  compatibility: CompatibilityScoreResult;
}

/**
 * Filters by hard preferences, scores each candidate, and sorts best matches first.
 * Tie-break: higher score -> more evaluated fields -> lower serial number.
 */
export function rankCandidatesForDeck<T extends ScoringCandidateInput>(
  candidates: T[],
  prefs: ScoringPreferencesInput
): Array<ScoredCandidateItem<T>> {
  return candidates
    .filter((c) => passesHardFilters(c, prefs))
    .map((candidate) => ({
      candidate,
      compatibility: scoreCandidate(candidate, prefs),
    }))
    .sort((a, b) => {
      if (b.compatibility.score !== a.compatibility.score) {
        return b.compatibility.score - a.compatibility.score;
      }
      if (b.compatibility.evaluatedCount !== a.compatibility.evaluatedCount) {
        return b.compatibility.evaluatedCount - a.compatibility.evaluatedCount;
      }
      return (a.candidate.srNo ?? Number.MAX_SAFE_INTEGER) - (b.candidate.srNo ?? Number.MAX_SAFE_INTEGER);
    });
}
