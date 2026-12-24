import {
  and,
  asc,
  eq,
  gte,
  inArray,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type {
  CandidateDetail,
  CandidateMeta,
  CandidateSearchQuery,
  CandidateSearchResponse,
  CandidateSummary,
  CatalogMention,
  DeckRequest,
  DeckResponse,
  FamilyMatch,
  FamilyMatchField,
} from "@soyarik/contracts";
import {
  candidatePhones,
  candidatePhotos,
  candidateProfiles,
  catalogEntries,
  catalogs,
  matches,
  type DbClient,
} from "@soyarik/db";
import { normalizeSearchQuery, rankCandidatesForDeck } from "@soyarik/domain";

const NAME_SIMILARITY_THRESHOLD = 0.55;
const FAMILY_SIMILARITY_THRESHOLD = 0.55;

export interface ViewerContext {
  userId: string;
  isAdmin: boolean;
}

function canShowContacts(
  row: { hideContactUntilMatch: boolean; ownerUserId: string | null },
  viewer?: ViewerContext | null,
  matchedUserIds?: Set<string>
): boolean {
  // Community Directory Mode by default (all book records have hideContactUntilMatch = false).
  if (!row.hideContactUntilMatch) return true;
  if (!viewer) return false;
  if (viewer.isAdmin) return true;
  if (row.ownerUserId && row.ownerUserId === viewer.userId) return true;
  if (row.ownerUserId && matchedUserIds?.has(row.ownerUserId)) return true;
  return false;
}

async function loadMatchedUserIds(
  db: DbClient,
  viewer?: ViewerContext | null
): Promise<Set<string>> {
  const result = new Set<string>();
  if (!viewer) return result;
  const rows = await db
    .select({ userAId: matches.userAId, userBId: matches.userBId })
    .from(matches)
    .where(
      and(
        eq(matches.status, "active"),
        or(eq(matches.userAId, viewer.userId), eq(matches.userBId, viewer.userId))
      )
    );
  for (const r of rows) {
    result.add(r.userAId === viewer.userId ? r.userBId : r.userAId);
  }
  return result;
}

function isPureSerialQuery(raw: string, digits: string): boolean {
  if (!digits) return false;
  // Treat as serial number when user enters digits only (optionally prefixed with "#" or "sr")
  return /^[#\s]*(?:sr\.?\s*)?[0-9०-९]+$/i.test(raw);
}

function buildFilterConditions(
  query: CandidateSearchQuery,
  resolvedCatalogId: string | null
): SQL[] {
  const conditions: SQL[] = [
    eq(candidateProfiles.approvalStatus, "approved"),
    eq(candidateProfiles.isActive, true),
  ];

  if (query.category) {
    conditions.push(eq(candidateProfiles.category, query.category));
  }
  if (query.subCaste) {
    conditions.push(
      sql`(lower(${candidateProfiles.subCasteNormalized}) = lower(${query.subCaste}) OR lower(${candidateProfiles.subCaste}) = lower(${query.subCaste}))`
    );
  }
  if (query.workCity) {
    conditions.push(sql`lower(${candidateProfiles.workCity}) = lower(${query.workCity})`);
  }
  if (query.birthYearMin !== undefined) {
    conditions.push(gte(candidateProfiles.birthYear, query.birthYearMin));
  }
  if (query.birthYearMax !== undefined) {
    conditions.push(lte(candidateProfiles.birthYear, query.birthYearMax));
  }
  if (query.heightMinInches !== undefined) {
    conditions.push(gte(candidateProfiles.heightInches, query.heightMinInches));
  }
  if (query.heightMaxInches !== undefined) {
    conditions.push(lte(candidateProfiles.heightInches, query.heightMaxInches));
  }
  if (query.educationLevelMin !== undefined) {
    conditions.push(gte(candidateProfiles.educationLevel, query.educationLevelMin));
  }
  if (query.incomeMinAnnualInr !== undefined) {
    conditions.push(gte(candidateProfiles.incomeAnnualInr, query.incomeMinAnnualInr));
  }
  if (query.maritalStatus) {
    conditions.push(eq(candidateProfiles.maritalStatus, query.maritalStatus));
  }
  if (query.hasDisability !== undefined) {
    conditions.push(eq(candidateProfiles.hasDisability, query.hasDisability));
  }
  if (resolvedCatalogId) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM catalog_entries ce_f
        WHERE ce_f.candidate_id = ${candidateProfiles.id}
          AND ce_f.catalog_id = ${resolvedCatalogId}
      )`
    );
  }

  return conditions;
}

async function resolveCatalogId(
  db: DbClient,
  catalogId?: string,
  catalogSlug?: string
): Promise<{ id: string | null; notFound: boolean }> {
  if (catalogId) return { id: catalogId, notFound: false };
  if (!catalogSlug) return { id: null, notFound: false };

  const [row] = await db
    .select({ id: catalogs.id })
    .from(catalogs)
    .where(eq(catalogs.slug, catalogSlug))
    .limit(1);

  if (!row) return { id: null, notFound: true };
  return { id: row.id, notFound: false };
}

async function loadCatalogMentions(
  db: DbClient,
  candidateIds: string[]
): Promise<Map<string, CatalogMention[]>> {
  const map = new Map<string, CatalogMention[]>();
  if (candidateIds.length === 0) return map;

  const rows = await db
    .select({
      candidateId: catalogEntries.candidateId,
      catalogId: catalogs.id,
      slug: catalogs.slug,
      name: catalogs.name,
      nameMr: catalogs.nameMr,
      year: catalogs.year,
      category: catalogEntries.category,
      srNo: catalogEntries.srNo,
      pageNo: catalogEntries.pageNo,
    })
    .from(catalogEntries)
    .innerJoin(catalogs, eq(catalogs.id, catalogEntries.catalogId))
    .where(inArray(catalogEntries.candidateId, candidateIds))
    .orderBy(asc(catalogs.year), asc(catalogs.name), asc(catalogEntries.srNo));

  for (const row of rows) {
    const list = map.get(row.candidateId) ?? [];
    list.push({
      catalogId: row.catalogId,
      slug: row.slug,
      name: row.name,
      nameMr: row.nameMr,
      year: row.year,
      category: row.category,
      srNo: row.srNo,
      pageNo: row.pageNo,
    });
    map.set(row.candidateId, list);
  }

  return map;
}

async function loadPrimaryPhonesAndPhotos(
  db: DbClient,
  candidateIds: string[]
): Promise<{
  primaryPhones: Map<string, string>;
  primaryPhotos: Map<string, string>;
}> {
  const primaryPhones = new Map<string, string>();
  const primaryPhotos = new Map<string, string>();
  if (candidateIds.length === 0) return { primaryPhones, primaryPhotos };

  const [phoneRows, photoRows] = await Promise.all([
    db
      .select({
        candidateId: candidatePhones.candidateId,
        phone: candidatePhones.phone,
        isPrimary: candidatePhones.isPrimary,
      })
      .from(candidatePhones)
      .where(inArray(candidatePhones.candidateId, candidateIds))
      .orderBy(sql`${candidatePhones.isPrimary} DESC`),
    db
      .select({
        candidateId: candidatePhotos.candidateId,
        url: candidatePhotos.url,
        isPrimary: candidatePhotos.isPrimary,
      })
      .from(candidatePhotos)
      .where(inArray(candidatePhotos.candidateId, candidateIds))
      .orderBy(sql`${candidatePhotos.isPrimary} DESC`, asc(candidatePhotos.sortOrder)),
  ]);

  for (const p of phoneRows) {
    if (!primaryPhones.has(p.candidateId)) {
      primaryPhones.set(p.candidateId, p.phone);
    }
  }
  for (const ph of photoRows) {
    if (!primaryPhotos.has(ph.candidateId)) {
      primaryPhotos.set(ph.candidateId, ph.url);
    }
  }

  return { primaryPhones, primaryPhotos };
}

function toOrderBySql(
  sort: CandidateSearchQuery["sort"],
  hasQuery: boolean,
  resolvedCatalogId: string | null,
  scoreExpr?: SQL
): SQL {
  const defaultSrOrder = sql`
    ${candidateProfiles.category} ASC,
    (
      SELECT MIN(ce_o.sr_no)
      FROM catalog_entries ce_o
      WHERE ce_o.candidate_id = ${candidateProfiles.id}
        ${resolvedCatalogId ? sql`AND ce_o.catalog_id = ${resolvedCatalogId}` : sql``}
    ) ASC NULLS LAST,
    ${candidateProfiles.nameMr} ASC
  `;

  if (sort === "relevance" || (!sort && hasQuery && scoreExpr)) {
    return scoreExpr ? sql`${scoreExpr} DESC, ${defaultSrOrder}` : defaultSrOrder;
  }
  if (sort === "birth_year_desc") {
    return sql`${candidateProfiles.birthYear} DESC NULLS LAST, ${defaultSrOrder}`;
  }
  if (sort === "birth_year_asc") {
    return sql`${candidateProfiles.birthYear} ASC NULLS LAST, ${defaultSrOrder}`;
  }
  if (sort === "height_desc") {
    return sql`${candidateProfiles.heightInches} DESC NULLS LAST, ${defaultSrOrder}`;
  }
  if (sort === "income_desc") {
    return sql`${candidateProfiles.incomeAnnualInr} DESC NULLS LAST, ${defaultSrOrder}`;
  }
  return defaultSrOrder;
}

const candidateSelectColumns = {
  id: candidateProfiles.id,
  source: candidateProfiles.source,
  ownerUserId: candidateProfiles.ownerUserId,
  hideContactUntilMatch: candidateProfiles.hideContactUntilMatch,
  category: candidateProfiles.category,
  nameMr: candidateProfiles.nameMr,
  nameEn: candidateProfiles.nameEn,
  dobRaw: candidateProfiles.dobRaw,
  birthYear: candidateProfiles.birthYear,
  heightRaw: candidateProfiles.heightRaw,
  heightInches: candidateProfiles.heightInches,
  maritalStatus: candidateProfiles.maritalStatus,
  hasDisability: candidateProfiles.hasDisability,
  subCaste: candidateProfiles.subCaste,
  educationRaw: candidateProfiles.educationRaw,
  educationLevel: candidateProfiles.educationLevel,
  occupationRaw: candidateProfiles.occupationRaw,
  workCity: candidateProfiles.workCity,
  incomeRaw: candidateProfiles.incomeRaw,
  incomeAnnualInr: candidateProfiles.incomeAnnualInr,
};

function mapSummary(
  row: {
    id: string;
    source: "book" | "self";
    ownerUserId: string | null;
    hideContactUntilMatch: boolean;
    category: "bride" | "groom";
    nameMr: string;
    nameEn: string;
    dobRaw: string | null;
    birthYear: number | null;
    heightRaw: string | null;
    heightInches: number | null;
    maritalStatus: "never_married" | "remarriage" | "divorced" | "widowed" | "other";
    hasDisability: boolean;
    subCaste: string | null;
    educationRaw: string | null;
    educationLevel: number | null;
    occupationRaw: string | null;
    workCity: string | null;
    incomeRaw: string | null;
    incomeAnnualInr: number | null;
  },
  catalogMentions: Map<string, CatalogMention[]>,
  primaryPhones: Map<string, string>,
  primaryPhotos: Map<string, string>,
  matchScore: number | null,
  viewer?: ViewerContext | null,
  matchedUserIds?: Set<string>
): CandidateSummary {
  const showContacts = canShowContacts(row, viewer, matchedUserIds);
  return {
    id: row.id,
    source: row.source,
    isClaimed: row.ownerUserId !== null,
    category: row.category,
    nameMr: row.nameMr,
    nameEn: row.nameEn,
    dobRaw: row.dobRaw,
    birthYear: row.birthYear,
    heightRaw: row.heightRaw,
    heightInches: row.heightInches,
    maritalStatus: row.maritalStatus,
    hasDisability: row.hasDisability,
    subCaste: row.subCaste,
    educationRaw: row.educationRaw,
    educationLevel: row.educationLevel,
    occupationRaw: row.occupationRaw,
    workCity: row.workCity,
    incomeRaw: row.incomeRaw,
    incomeAnnualInr: row.incomeAnnualInr,
    primaryPhone: showContacts ? (primaryPhones.get(row.id) ?? null) : null,
    contactHidden: !showContacts,
    primaryPhotoUrl: primaryPhotos.get(row.id) ?? null,
    catalogs: catalogMentions.get(row.id) ?? [],
    matchScore,
  };
}

export async function searchCandidates(
  db: DbClient,
  query: CandidateSearchQuery,
  viewer?: ViewerContext | null
): Promise<CandidateSearchResponse> {
  const startedAt = performance.now();
  const rawQuery = query.q?.trim() ?? "";
  const matchedUserIds = await loadMatchedUserIds(db, viewer);

  const catalogLookup = await resolveCatalogId(db, query.catalogId, query.catalogSlug);
  if (catalogLookup.notFound) {
    return {
      query: rawQuery || null,
      matchType: "browse",
      total: 0,
      limit: query.limit,
      offset: query.offset,
      candidates: [],
      familyTotal: 0,
      familyMatches: [],
      tookMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  }

  const baseFilters = buildFilterConditions(query, catalogLookup.id);

  // 1. BROWSE MODE (empty q)
  if (!rawQuery) {
    const whereClause = and(...baseFilters);
    const orderBy = toOrderBySql(query.sort, false, catalogLookup.id);

    const [rows, countRows] = await Promise.all([
      db
        .select(candidateSelectColumns)
        .from(candidateProfiles)
        .where(whereClause)
        .orderBy(orderBy)
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(candidateProfiles)
        .where(whereClause),
    ]);

    const ids = rows.map((r) => r.id);
    const [catalogMentions, { primaryPhones, primaryPhotos }] = await Promise.all([
      loadCatalogMentions(db, ids),
      loadPrimaryPhonesAndPhotos(db, ids),
    ]);

    return {
      query: null,
      matchType: "browse",
      total: countRows[0]?.total ?? 0,
      limit: query.limit,
      offset: query.offset,
      candidates: rows.map((r) =>
        mapSummary(r, catalogMentions, primaryPhones, primaryPhotos, null, viewer, matchedUserIds)
      ),
      familyTotal: 0,
      familyMatches: [],
      tookMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  }

  const normalized = normalizeSearchQuery(rawQuery);

  // 2. SERIAL NUMBER MODE (numeric q across catalogs)
  if (isPureSerialQuery(rawQuery, normalized.digits)) {
    const srNo = Number.parseInt(normalized.digits, 10);
    const srCondition = sql`EXISTS (
      SELECT 1 FROM catalog_entries ce_s
      WHERE ce_s.candidate_id = ${candidateProfiles.id}
        AND ce_s.sr_no = ${srNo}
        ${catalogLookup.id ? sql`AND ce_s.catalog_id = ${catalogLookup.id}` : sql``}
    )`;

    const whereClause = and(...baseFilters, srCondition);
    const orderBy = toOrderBySql(query.sort, true, catalogLookup.id);

    const [rows, countRows] = await Promise.all([
      db
        .select(candidateSelectColumns)
        .from(candidateProfiles)
        .where(whereClause)
        .orderBy(orderBy)
        .limit(query.limit)
        .offset(query.offset),
      db
        .select({ total: sql<number>`count(*)::int` })
        .from(candidateProfiles)
        .where(whereClause),
    ]);

    const ids = rows.map((r) => r.id);
    const [catalogMentions, { primaryPhones, primaryPhotos }] = await Promise.all([
      loadCatalogMentions(db, ids),
      loadPrimaryPhonesAndPhotos(db, ids),
    ]);

    return {
      query: rawQuery,
      matchType: "sr_no",
      total: countRows[0]?.total ?? 0,
      limit: query.limit,
      offset: query.offset,
      candidates: rows.map((r) =>
        mapSummary(r, catalogMentions, primaryPhones, primaryPhotos, 1, viewer, matchedUserIds)
      ),
      familyTotal: 0,
      familyMatches: [],
      tookMs: Math.round((performance.now() - startedAt) * 100) / 100,
    };
  }

  // 3. TEXT NAME SEARCH (Primary: candidate name only; Secondary: father / mother / maternal_family)
  const likeRaw = `%${normalized.raw}%`;
  const likeLatin = `%${normalized.latin}%`;
  const likePhonetic = `%${normalized.phonetic}%`;

  const nameScoreExpr = sql<number>`GREATEST(
    word_similarity(${normalized.raw}, ${candidateProfiles.nameMr}),
    word_similarity(${normalized.latin}, ${candidateProfiles.nameEn}),
    word_similarity(${normalized.phonetic}, ${candidateProfiles.namePhonetic}),
    CASE WHEN ${candidateProfiles.nameMr} ILIKE ${likeRaw} THEN 0.92 ELSE 0 END,
    CASE WHEN ${candidateProfiles.nameEn} ILIKE ${likeLatin} THEN 0.90 ELSE 0 END,
    CASE WHEN ${candidateProfiles.namePhonetic} ILIKE ${likePhonetic} THEN 0.85 ELSE 0 END
  )`;

  const nameMatchCondition = sql`(
    ${candidateProfiles.nameMr} ILIKE ${likeRaw}
    OR ${candidateProfiles.nameEn} ILIKE ${likeLatin}
    OR (${normalized.phonetic.length > 0} AND ${candidateProfiles.namePhonetic} ILIKE ${likePhonetic})
    OR word_similarity(${normalized.raw}, ${candidateProfiles.nameMr}) >= ${NAME_SIMILARITY_THRESHOLD}
    OR word_similarity(${normalized.latin}, ${candidateProfiles.nameEn}) >= ${NAME_SIMILARITY_THRESHOLD}
    OR (${normalized.phonetic.length > 0} AND word_similarity(${normalized.phonetic}, ${candidateProfiles.namePhonetic}) >= ${NAME_SIMILARITY_THRESHOLD})
  )`;

  const primaryWhere = and(...baseFilters, nameMatchCondition);
  const primaryOrderBy = toOrderBySql(query.sort, true, catalogLookup.id, nameScoreExpr);

  const [primaryRows, primaryCountRows] = await Promise.all([
    db
      .select({
        ...candidateSelectColumns,
        matchScore: nameScoreExpr.as("match_score"),
      })
      .from(candidateProfiles)
      .where(primaryWhere)
      .orderBy(primaryOrderBy)
      .limit(query.limit)
      .offset(query.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(candidateProfiles)
      .where(primaryWhere),
  ]);

  // Secondary sub-section: father / mother / maternal_family (excluding primary name matches)
  const fatherScoreExpr = sql<number>`GREATEST(
    COALESCE(word_similarity(${normalized.raw}, ${candidateProfiles.fatherName}), 0),
    COALESCE(word_similarity(${normalized.latin}, ${candidateProfiles.fatherNameEn}), 0),
    COALESCE(word_similarity(${normalized.phonetic}, ${candidateProfiles.fatherNamePhonetic}), 0),
    CASE WHEN ${candidateProfiles.fatherName} ILIKE ${likeRaw} THEN 0.90 ELSE 0 END,
    CASE WHEN ${candidateProfiles.fatherNameEn} ILIKE ${likeLatin} THEN 0.88 ELSE 0 END,
    CASE WHEN ${normalized.phonetic.length > 0} AND ${candidateProfiles.fatherNamePhonetic} ILIKE ${likePhonetic} THEN 0.82 ELSE 0 END
  )`;

  const motherScoreExpr = sql<number>`GREATEST(
    COALESCE(word_similarity(${normalized.raw}, ${candidateProfiles.motherName}), 0),
    COALESCE(word_similarity(${normalized.latin}, ${candidateProfiles.motherNameEn}), 0),
    COALESCE(word_similarity(${normalized.phonetic}, ${candidateProfiles.motherNamePhonetic}), 0),
    CASE WHEN ${candidateProfiles.motherName} ILIKE ${likeRaw} THEN 0.90 ELSE 0 END,
    CASE WHEN ${candidateProfiles.motherNameEn} ILIKE ${likeLatin} THEN 0.88 ELSE 0 END,
    CASE WHEN ${normalized.phonetic.length > 0} AND ${candidateProfiles.motherNamePhonetic} ILIKE ${likePhonetic} THEN 0.82 ELSE 0 END
  )`;

  const maternalScoreExpr = sql<number>`GREATEST(
    COALESCE(word_similarity(${normalized.raw}, ${candidateProfiles.maternalFamily}), 0),
    COALESCE(word_similarity(${normalized.latin}, ${candidateProfiles.maternalFamilyEn}), 0),
    COALESCE(word_similarity(${normalized.phonetic}, ${candidateProfiles.maternalFamilyPhonetic}), 0),
    CASE WHEN ${candidateProfiles.maternalFamily} ILIKE ${likeRaw} THEN 0.90 ELSE 0 END,
    CASE WHEN ${candidateProfiles.maternalFamilyEn} ILIKE ${likeLatin} THEN 0.88 ELSE 0 END,
    CASE WHEN ${normalized.phonetic.length > 0} AND ${candidateProfiles.maternalFamilyPhonetic} ILIKE ${likePhonetic} THEN 0.82 ELSE 0 END
  )`;

  const familyBestScoreExpr = sql<number>`GREATEST(${fatherScoreExpr}, ${motherScoreExpr}, ${maternalScoreExpr})`;
  const familyMatchCondition = sql`(
    NOT (${nameMatchCondition})
    AND GREATEST(${fatherScoreExpr}, ${motherScoreExpr}, ${maternalScoreExpr}) >= ${FAMILY_SIMILARITY_THRESHOLD}
  )`;

  const familyWhere = and(...baseFilters, familyMatchCondition);

  const [familyRows, familyCountRows] =
    query.familyLimit > 0
      ? await Promise.all([
          db
            .select({
              ...candidateSelectColumns,
              fatherName: candidateProfiles.fatherName,
              motherName: candidateProfiles.motherName,
              maternalFamily: candidateProfiles.maternalFamily,
              fatherScore: fatherScoreExpr.as("father_score"),
              motherScore: motherScoreExpr.as("mother_score"),
              maternalScore: maternalScoreExpr.as("maternal_score"),
              matchScore: familyBestScoreExpr.as("family_match_score"),
            })
            .from(candidateProfiles)
            .where(familyWhere)
            .orderBy(sql`${familyBestScoreExpr} DESC, ${candidateProfiles.nameMr} ASC`)
            .limit(query.familyLimit),
          db
            .select({ total: sql<number>`count(*)::int` })
            .from(candidateProfiles)
            .where(familyWhere),
        ])
      : [[], [{ total: 0 }]];

  const allIds = [...primaryRows.map((r) => r.id), ...familyRows.map((r) => r.id)];
  const [catalogMentions, { primaryPhones, primaryPhotos }] = await Promise.all([
    loadCatalogMentions(db, allIds),
    loadPrimaryPhonesAndPhotos(db, allIds),
  ]);

  const candidates = primaryRows.map((row) =>
    mapSummary(
      row,
      catalogMentions,
      primaryPhones,
      primaryPhotos,
      Math.round(Number(row.matchScore) * 100) / 100,
      viewer,
      matchedUserIds
    )
  );

  const familyMatches: FamilyMatch[] = familyRows.map((row) => {
    const fScore = Number(row.fatherScore);
    const moScore = Number(row.motherScore);
    const maScore = Number(row.maternalScore);

    let matchedField: FamilyMatchField = "father";
    let matchedValue: string | null = row.fatherName;
    if (moScore > fScore && moScore >= maScore) {
      matchedField = "mother";
      matchedValue = row.motherName;
    } else if (maScore > fScore && maScore > moScore) {
      matchedField = "maternal_family";
      matchedValue = row.maternalFamily;
    }

    return {
      ...mapSummary(
        row,
        catalogMentions,
        primaryPhones,
        primaryPhotos,
        Math.round(Number(row.matchScore) * 100) / 100,
        viewer,
        matchedUserIds
      ),
      matchedField,
      matchedValue,
      fatherName: row.fatherName,
      motherName: row.motherName,
      maternalFamily: row.maternalFamily,
    };
  });

  return {
    query: rawQuery,
    matchType: "name",
    total: primaryCountRows[0]?.total ?? 0,
    limit: query.limit,
    offset: query.offset,
    candidates,
    familyTotal: familyCountRows[0]?.total ?? 0,
    familyMatches,
    tookMs: Math.round((performance.now() - startedAt) * 100) / 100,
  };
}

export async function getCandidateById(
  db: DbClient,
  id: string,
  viewer?: ViewerContext | null
): Promise<CandidateDetail | null> {
  const [row] = await db
    .select()
    .from(candidateProfiles)
    .where(
      and(
        eq(candidateProfiles.id, id),
        eq(candidateProfiles.approvalStatus, "approved"),
        eq(candidateProfiles.isActive, true)
      )
    )
    .limit(1);

  if (!row) return null;

  const matchedUserIds = row.hideContactUntilMatch
    ? await loadMatchedUserIds(db, viewer)
    : undefined;
  const showContacts = canShowContacts(row, viewer, matchedUserIds);

  const [catalogMentions, phoneRows, photoRows] = await Promise.all([
    loadCatalogMentions(db, [row.id]),
    showContacts
      ? db
          .select({
            id: candidatePhones.id,
            phone: candidatePhones.phone,
            phoneRaw: candidatePhones.phoneRaw,
            label: candidatePhones.label,
            isPrimary: candidatePhones.isPrimary,
          })
          .from(candidatePhones)
          .where(eq(candidatePhones.candidateId, row.id))
          .orderBy(sql`${candidatePhones.isPrimary} DESC`)
      : Promise.resolve([]),
    db
      .select({
        id: candidatePhotos.id,
        url: candidatePhotos.url,
        isPrimary: candidatePhotos.isPrimary,
        sortOrder: candidatePhotos.sortOrder,
      })
      .from(candidatePhotos)
      .where(eq(candidatePhotos.candidateId, row.id))
      .orderBy(sql`${candidatePhotos.isPrimary} DESC`, asc(candidatePhotos.sortOrder)),
  ]);

  return {
    id: row.id,
    source: row.source,
    isClaimed: row.ownerUserId !== null,
    category: row.category,
    nameMr: row.nameMr,
    nameEn: row.nameEn,
    dob: row.dob,
    dobRaw: row.dobRaw,
    birthYear: row.birthYear,
    heightRaw: row.heightRaw,
    heightInches: row.heightInches,
    maritalStatus: row.maritalStatus,
    hasDisability: row.hasDisability,
    subCaste: row.subCaste,
    brothersRaw: row.brothersRaw,
    sistersRaw: row.sistersRaw,
    educationRaw: row.educationRaw,
    educationLevel: row.educationLevel,
    occupationRaw: row.occupationRaw,
    workCity: row.workCity,
    incomeRaw: row.incomeRaw,
    incomeAnnualInr: row.incomeAnnualInr,
    fatherName: row.fatherName,
    motherName: row.motherName,
    fatherOccupation: row.fatherOccupation,
    farmLand: row.farmLand,
    address: showContacts ? row.address : null,
    maternalFamily: row.maternalFamily,
    expectationsRaw: row.expectationsRaw,
    remarksRaw: row.remarksRaw,
    bio: row.bio,
    extraDetails: row.extraDetails,
    catalogs: catalogMentions.get(row.id) ?? [],
    phones: phoneRows,
    contactHidden: !showContacts,
    photos: photoRows,
  };
}

export async function getCandidateMeta(db: DbClient): Promise<CandidateMeta> {
  const [counts, catalogRows, subCasteRows, cityRows, rangeRows] = await Promise.all([
    db.execute<{ total: number; brides: number; grooms: number }>(sql`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE category = 'bride')::int AS brides,
        count(*) FILTER (WHERE category = 'groom')::int AS grooms
      FROM candidate_profiles
      WHERE approval_status = 'approved' AND is_active = true
    `),
    db.execute<{
      id: string;
      slug: string;
      name: string;
      name_mr: string | null;
      city: string | null;
      year: string;
      candidate_count: number;
    }>(sql`
      SELECT
        c.id, c.slug, c.name, c.name_mr, c.city, c.year,
        count(ce.candidate_id)::int AS candidate_count
      FROM catalogs c
      LEFT JOIN catalog_entries ce ON ce.catalog_id = c.id
      GROUP BY c.id
      ORDER BY c.year DESC, c.name ASC
    `),
    db.execute<{ value: string; count: number }>(sql`
      SELECT sub_caste_normalized AS value, count(*)::int AS count
      FROM candidate_profiles
      WHERE approval_status = 'approved' AND is_active = true AND sub_caste_normalized IS NOT NULL
      GROUP BY sub_caste_normalized
      ORDER BY count DESC, value ASC
    `),
    db.execute<{ value: string; count: number }>(sql`
      SELECT work_city AS value, count(*)::int AS count
      FROM candidate_profiles
      WHERE approval_status = 'approved' AND is_active = true AND work_city IS NOT NULL
      GROUP BY work_city
      ORDER BY count DESC, value ASC
    `),
    db.execute<{
      min_birth_year: number | null;
      max_birth_year: number | null;
      min_height: number | null;
      max_height: number | null;
    }>(sql`
      SELECT
        min(birth_year)::int AS min_birth_year,
        max(birth_year)::int AS max_birth_year,
        min(height_inches)::int AS min_height,
        max(height_inches)::int AS max_height
      FROM candidate_profiles
      WHERE approval_status = 'approved' AND is_active = true
    `),
  ]);

  const countRow = [...counts][0];
  const rangeRow = [...rangeRows][0];

  return {
    total: countRow?.total ?? 0,
    brides: countRow?.brides ?? 0,
    grooms: countRow?.grooms ?? 0,
    catalogs: [...catalogRows].map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      nameMr: c.name_mr,
      city: c.city,
      year: c.year,
      candidateCount: c.candidate_count,
    })),
    subCastes: [...subCasteRows],
    workCities: [...cityRows],
    birthYearRange: {
      min: rangeRow?.min_birth_year ?? null,
      max: rangeRow?.max_birth_year ?? null,
    },
    heightInchesRange: {
      min: rangeRow?.min_height ?? null,
      max: rangeRow?.max_height ?? null,
    },
  };
}

export async function getCandidateDeck(
  db: DbClient,
  request: DeckRequest,
  viewer?: ViewerContext | null
): Promise<DeckResponse> {
  const startedAt = performance.now();
  const { preferences, excludeIds, limit } = request;
  const matchedUserIds = await loadMatchedUserIds(db, viewer);

  const rows = await db
    .select(candidateSelectColumns)
    .from(candidateProfiles)
    .where(
      and(
        eq(candidateProfiles.approvalStatus, "approved"),
        eq(candidateProfiles.isActive, true),
        eq(candidateProfiles.category, preferences.targetCategory)
      )
    );

  const ids = rows.map((r) => r.id);
  const [catalogMentions, { primaryPhones, primaryPhotos }] = await Promise.all([
    loadCatalogMentions(db, ids),
    loadPrimaryPhonesAndPhotos(db, ids),
  ]);

  const scoringInputs = rows.map((row) => {
    const mentions = catalogMentions.get(row.id) ?? [];
    return {
      row,
      category: row.category,
      birthYear: row.birthYear,
      heightInches: row.heightInches,
      subCaste: row.subCaste,
      workCity: row.workCity,
      educationLevel: row.educationLevel,
      incomeAnnualInr: row.incomeAnnualInr,
      maritalStatus: row.maritalStatus,
      hasDisability: row.hasDisability,
      catalogSlugs: mentions.map((m) => m.slug),
      srNo: mentions[0]?.srNo ?? null,
    };
  });

  const rankedAll = rankCandidatesForDeck(scoringInputs, preferences);
  const excludedSet = new Set(excludeIds);
  const remaining = rankedAll.filter((item) => !excludedSet.has(item.candidate.row.id));
  const slice = remaining.slice(0, limit);

  return {
    items: slice.map((item) => ({
      candidate: mapSummary(
        item.candidate.row,
        catalogMentions,
        primaryPhones,
        primaryPhotos,
        item.compatibility.score / 100,
        viewer,
        matchedUserIds
      ),
      compatibility: item.compatibility,
    })),
    totalEligible: rankedAll.length,
    remainingCount: remaining.length,
    tookMs: Math.round((performance.now() - startedAt) * 100) / 100,
  };
}
