import { and, asc, desc, eq, sql } from "drizzle-orm";
import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import {
  ApprovalStatusSchema,
  CreateCandidateProfileSchema,
  ReviewProfileRequestSchema,
  UpdateCandidateProfileSchema,
  UploadProfilePhotoSchema,
  type AdminProfileSummary,
  type OwnedCandidateProfile,
} from "@soyarik/contracts";
import {
  auditLogs,
  candidatePhones,
  candidatePhotos,
  candidateProfiles,
  catalogEntries,
  catalogs,
  users,
} from "@soyarik/db";
import {
  buildNameSearchFields,
  cleanText,
  extractWorkCity,
  normalizeSubCaste,
  parseDobAndYear,
  parseEducationLevel,
  parseHasDisability,
  parseHeightToInches,
  parseIncomeToAnnualInr,
  parsePhoneNumbers,
} from "@soyarik/domain";

const IdParamsSchema = z.object({ id: z.string().uuid() });
const PhotoParamsSchema = z.object({ id: z.string().uuid(), photoId: z.string().uuid() });
const AdminProfilesQuerySchema = z.object({ status: ApprovalStatusSchema.optional() });

const MAX_PHOTOS_PER_PROFILE = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function parseDataUrlImage(dataUrl: string): { buffer: Buffer; ext: "jpg" | "png" | "webp" } | null {
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match?.[1] || !match[2]) return null;
  const rawExt = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  return { buffer, ext: rawExt as "jpg" | "png" | "webp" };
}

function buildOptionalSearch(raw: string | null) {
  if (!raw) return { en: null, phonetic: null };
  const f = buildNameSearchFields(raw);
  return { en: f.nameEn, phonetic: f.namePhonetic };
}

async function loadOwnedProfile(
  db: Parameters<FastifyPluginAsync>[0]["db"],
  ownerUserId: string
): Promise<OwnedCandidateProfile | null> {
  const [row] = await db
    .select()
    .from(candidateProfiles)
    .where(eq(candidateProfiles.ownerUserId, ownerUserId))
    .limit(1);

  if (!row) return null;

  const [catalogRows, phoneRows, photoRows] = await Promise.all([
    db
      .select({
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
      .where(eq(catalogEntries.candidateId, row.id)),
    db
      .select({
        id: candidatePhones.id,
        phone: candidatePhones.phone,
        phoneRaw: candidatePhones.phoneRaw,
        label: candidatePhones.label,
        isPrimary: candidatePhones.isPrimary,
      })
      .from(candidatePhones)
      .where(eq(candidatePhones.candidateId, row.id))
      .orderBy(sql`${candidatePhones.isPrimary} DESC`),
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
    isClaimed: true,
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
    address: row.address,
    maternalFamily: row.maternalFamily,
    expectationsRaw: row.expectationsRaw,
    remarksRaw: row.remarksRaw,
    bio: row.bio,
    extraDetails: row.extraDetails,
    approvalStatus: row.approvalStatus,
    rejectionReason: row.rejectionReason,
    hideContactUntilMatch: row.hideContactUntilMatch,
    catalogs: catalogRows,
    phones: phoneRows,
    photos: photoRows,
  };
}

export const profileRoutes: FastifyPluginAsync = async (fastify) => {
  // Get signed-in user's owned / submitted candidate profile (if any)
  fastify.get(
    "/api/profiles/mine",
    { preHandler: [fastify.requireAuth] },
    async (request) => {
      const profile = await loadOwnedProfile(fastify.db, request.currentUser!.id);
      return { profile };
    }
  );

  // Submit a brand-new candidate profile (starts as pending for manual admin approval)
  fastify.post(
    "/api/profiles",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const parsed = CreateCandidateProfileSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid profile payload",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const user = request.currentUser!;
      if (user.ownedCandidateId) {
        return reply
          .code(409)
          .send({ error: "Your account is already linked to a candidate profile" });
      }

      const d = parsed.data;
      const nameFields = buildNameSearchFields(d.nameMr);
      const { dob, dobRaw, birthYear } = parseDobAndYear(d.dobRaw ?? null, d.birthYear ?? null);
      const heightRaw = cleanText(d.heightRaw ?? null);
      const subCaste = cleanText(d.subCaste ?? null);
      const educationRaw = cleanText(d.educationRaw ?? null);
      const occupationRaw = cleanText(d.occupationRaw ?? null);
      const address = cleanText(d.address ?? null);
      const incomeRaw = cleanText(d.incomeRaw ?? null);
      const fatherName = cleanText(d.fatherName ?? null);
      const motherName = cleanText(d.motherName ?? null);
      const maternalFamily = cleanText(d.maternalFamily ?? null);
      const remarksRaw = cleanText(d.remarksRaw ?? null);

      const fatherSearch = buildOptionalSearch(fatherName);
      const motherSearch = buildOptionalSearch(motherName);
      const maternalSearch = buildOptionalSearch(maternalFamily);

      const createdId = await fastify.db.transaction(async (tx) => {
        const [created] = await tx
          .insert(candidateProfiles)
          .values({
            source: "self",
            ownerUserId: user.id,
            category: d.category,
            approvalStatus: "pending",
            isActive: true,
            hideContactUntilMatch: d.hideContactUntilMatch ?? false,
            nameMr: nameFields.nameMr,
            nameEn: nameFields.nameEn,
            namePhonetic: nameFields.namePhonetic,
            dob,
            dobRaw,
            birthYear,
            heightRaw,
            heightInches: parseHeightToInches(heightRaw),
            maritalStatus: d.maritalStatus,
            hasDisability: d.hasDisability || parseHasDisability(remarksRaw),
            subCaste,
            subCasteNormalized: normalizeSubCaste(subCaste),
            brothersRaw: cleanText(d.brothersRaw ?? null),
            sistersRaw: cleanText(d.sistersRaw ?? null),
            educationRaw,
            educationLevel: parseEducationLevel(educationRaw),
            occupationRaw,
            workCity: extractWorkCity(occupationRaw, address),
            incomeRaw,
            incomeAnnualInr: parseIncomeToAnnualInr(incomeRaw),
            fatherName,
            fatherNameEn: fatherSearch.en,
            fatherNamePhonetic: fatherSearch.phonetic,
            motherName,
            motherNameEn: motherSearch.en,
            motherNamePhonetic: motherSearch.phonetic,
            fatherOccupation: cleanText(d.fatherOccupation ?? null),
            farmLand: cleanText(d.farmLand ?? null),
            address,
            maternalFamily,
            maternalFamilyEn: maternalSearch.en,
            maternalFamilyPhonetic: maternalSearch.phonetic,
            expectationsRaw: cleanText(d.expectationsRaw ?? null),
            remarksRaw,
            bio: cleanText(d.bio ?? null),
          })
          .returning({ id: candidateProfiles.id });

        const phonesToInsert =
          d.phones && d.phones.length > 0
            ? d.phones
                .map((p, idx) => {
                  const norm = parsePhoneNumbers(p.phone)[0];
                  return norm
                    ? {
                        candidateId: created!.id,
                        phone: norm.phone,
                        phoneRaw: p.phone,
                        label: p.label,
                        isPrimary: p.isPrimary || idx === 0,
                      }
                    : null;
                })
                .filter((x): x is NonNullable<typeof x> => x !== null)
            : [];

        if (phonesToInsert.length > 0) {
          await tx.insert(candidatePhones).values(phonesToInsert);
        }

        return created!.id;
      });

      const profile = await loadOwnedProfile(fastify.db, user.id);
      return reply.code(201).send({ id: createdId, profile });
    }
  );

  // Edit an owned candidate profile (or admin edit)
  fastify.patch(
    "/api/profiles/:id",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      const parsed = UpdateCandidateProfileSchema.safeParse(request.body);
      if (!params.success || !parsed.success) {
        return reply.code(400).send({ error: "Invalid profile update request" });
      }

      const user = request.currentUser!;
      const [existing] = await fastify.db
        .select()
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, params.data.id))
        .limit(1);

      if (!existing) {
        return reply.code(404).send({ error: "Profile not found" });
      }
      if (existing.ownerUserId !== user.id && user.role !== "admin") {
        return reply.code(403).send({ error: "You do not have permission to edit this profile" });
      }

      const d = parsed.data;
      const updates: Partial<typeof candidateProfiles.$inferInsert> = {
        updatedAt: new Date(),
      };

      if (d.category !== undefined) updates.category = d.category;
      if (d.nameMr !== undefined) {
        const nf = buildNameSearchFields(d.nameMr);
        updates.nameMr = nf.nameMr;
        updates.nameEn = nf.nameEn;
        updates.namePhonetic = nf.namePhonetic;
      }
      if (d.dobRaw !== undefined || d.birthYear !== undefined) {
        const { dob, dobRaw, birthYear } = parseDobAndYear(
          d.dobRaw !== undefined ? d.dobRaw : existing.dobRaw,
          d.birthYear !== undefined ? d.birthYear : existing.birthYear
        );
        updates.dob = dob;
        updates.dobRaw = dobRaw;
        updates.birthYear = birthYear;
      }
      if (d.heightRaw !== undefined) {
        const hr = cleanText(d.heightRaw);
        updates.heightRaw = hr;
        updates.heightInches = parseHeightToInches(hr);
      }
      if (d.maritalStatus !== undefined) updates.maritalStatus = d.maritalStatus;
      if (d.hasDisability !== undefined) updates.hasDisability = d.hasDisability;
      if (d.subCaste !== undefined) {
        const sc = cleanText(d.subCaste);
        updates.subCaste = sc;
        updates.subCasteNormalized = normalizeSubCaste(sc);
      }
      if (d.brothersRaw !== undefined) updates.brothersRaw = cleanText(d.brothersRaw);
      if (d.sistersRaw !== undefined) updates.sistersRaw = cleanText(d.sistersRaw);
      if (d.educationRaw !== undefined) {
        const ed = cleanText(d.educationRaw);
        updates.educationRaw = ed;
        updates.educationLevel = parseEducationLevel(ed);
      }
      if (d.occupationRaw !== undefined || d.address !== undefined) {
        const occ = d.occupationRaw !== undefined ? cleanText(d.occupationRaw) : existing.occupationRaw;
        const addr = d.address !== undefined ? cleanText(d.address) : existing.address;
        updates.occupationRaw = occ;
        updates.address = addr;
        updates.workCity = extractWorkCity(occ, addr);
      }
      if (d.incomeRaw !== undefined) {
        const inc = cleanText(d.incomeRaw);
        updates.incomeRaw = inc;
        updates.incomeAnnualInr = parseIncomeToAnnualInr(inc);
      }
      if (d.fatherName !== undefined) {
        const fn = cleanText(d.fatherName);
        const fs = buildOptionalSearch(fn);
        updates.fatherName = fn;
        updates.fatherNameEn = fs.en;
        updates.fatherNamePhonetic = fs.phonetic;
      }
      if (d.motherName !== undefined) {
        const mn = cleanText(d.motherName);
        const ms = buildOptionalSearch(mn);
        updates.motherName = mn;
        updates.motherNameEn = ms.en;
        updates.motherNamePhonetic = ms.phonetic;
      }
      if (d.maternalFamily !== undefined) {
        const mf = cleanText(d.maternalFamily);
        const mfs = buildOptionalSearch(mf);
        updates.maternalFamily = mf;
        updates.maternalFamilyEn = mfs.en;
        updates.maternalFamilyPhonetic = mfs.phonetic;
      }
      if (d.fatherOccupation !== undefined) updates.fatherOccupation = cleanText(d.fatherOccupation);
      if (d.farmLand !== undefined) updates.farmLand = cleanText(d.farmLand);
      if (d.expectationsRaw !== undefined) updates.expectationsRaw = cleanText(d.expectationsRaw);
      if (d.remarksRaw !== undefined) updates.remarksRaw = cleanText(d.remarksRaw);
      if (d.bio !== undefined) updates.bio = cleanText(d.bio);
      if (d.hideContactUntilMatch !== undefined) {
        updates.hideContactUntilMatch = d.hideContactUntilMatch;
      }

      // If a rejected self-submitted profile is edited by owner, move back to pending for re-review
      if (existing.source === "self" && existing.approvalStatus === "rejected") {
        updates.approvalStatus = "pending";
        updates.rejectionReason = null;
      }

      await fastify.db.transaction(async (tx) => {
        await tx
          .update(candidateProfiles)
          .set(updates)
          .where(eq(candidateProfiles.id, existing.id));

        if (d.phones !== undefined) {
          await tx.delete(candidatePhones).where(eq(candidatePhones.candidateId, existing.id));
          const rows = d.phones
            .map((p, idx) => {
              const norm = parsePhoneNumbers(p.phone)[0];
              return norm
                ? {
                    candidateId: existing.id,
                    phone: norm.phone,
                    phoneRaw: p.phone,
                    label: p.label,
                    isPrimary: p.isPrimary || idx === 0,
                  }
                : null;
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);
          if (rows.length > 0) await tx.insert(candidatePhones).values(rows);
        }
      });

      const ownerId = existing.ownerUserId ?? user.id;
      const profile = await loadOwnedProfile(fastify.db, ownerId);
      return { profile };
    }
  );

  // Upload photo (base64 data URL -> pluggable StorageAdapter)
  fastify.post(
    "/api/profiles/:id/photos",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      const body = UploadProfilePhotoSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: "Invalid photo upload payload" });
      }

      const user = request.currentUser!;
      const [candidate] = await fastify.db
        .select({ id: candidateProfiles.id, ownerUserId: candidateProfiles.ownerUserId })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, params.data.id))
        .limit(1);

      if (!candidate) return reply.code(404).send({ error: "Profile not found" });
      if (candidate.ownerUserId !== user.id && user.role !== "admin") {
        return reply.code(403).send({ error: "Forbidden" });
      }

      const existingPhotos = await fastify.db
        .select({ id: candidatePhotos.id })
        .from(candidatePhotos)
        .where(eq(candidatePhotos.candidateId, candidate.id));

      if (existingPhotos.length >= MAX_PHOTOS_PER_PROFILE) {
        return reply
          .code(400)
          .send({ error: `Maximum ${MAX_PHOTOS_PER_PROFILE} photos allowed` });
      }

      const parsedImage = parseDataUrlImage(body.data.dataUrl);
      if (!parsedImage) {
        return reply
          .code(400)
          .send({ error: "Image must be JPG, PNG, or WebP and under 5 MB" });
      }

      const saved = await fastify.storage.saveImage(parsedImage.buffer, parsedImage.ext);
      const [photo] = await fastify.db
        .insert(candidatePhotos)
        .values({
          candidateId: candidate.id,
          storageKey: saved.storageKey,
          url: saved.url,
          isPrimary: existingPhotos.length === 0,
          sortOrder: existingPhotos.length,
        })
        .returning({
          id: candidatePhotos.id,
          url: candidatePhotos.url,
          isPrimary: candidatePhotos.isPrimary,
          sortOrder: candidatePhotos.sortOrder,
        });

      return reply.code(201).send(photo);
    }
  );

  // Delete photo
  fastify.delete(
    "/api/profiles/:id/photos/:photoId",
    { preHandler: [fastify.requireAuth] },
    async (request, reply) => {
      const params = PhotoParamsSchema.safeParse(request.params);
      if (!params.success) return reply.code(400).send({ error: "Invalid parameters" });

      const user = request.currentUser!;
      const [candidate] = await fastify.db
        .select({ id: candidateProfiles.id, ownerUserId: candidateProfiles.ownerUserId })
        .from(candidateProfiles)
        .where(eq(candidateProfiles.id, params.data.id))
        .limit(1);

      if (!candidate) return reply.code(404).send({ error: "Profile not found" });
      if (candidate.ownerUserId !== user.id && user.role !== "admin") {
        return reply.code(403).send({ error: "Forbidden" });
      }

      const [deleted] = await fastify.db
        .delete(candidatePhotos)
        .where(
          and(
            eq(candidatePhotos.id, params.data.photoId),
            eq(candidatePhotos.candidateId, candidate.id)
          )
        )
        .returning();

      if (!deleted) return reply.code(404).send({ error: "Photo not found" });
      await fastify.storage.deleteImage(deleted.storageKey);

      if (deleted.isPrimary) {
        const [next] = await fastify.db
          .select({ id: candidatePhotos.id })
          .from(candidatePhotos)
          .where(eq(candidatePhotos.candidateId, candidate.id))
          .orderBy(asc(candidatePhotos.sortOrder))
          .limit(1);
        if (next) {
          await fastify.db
            .update(candidatePhotos)
            .set({ isPrimary: true })
            .where(eq(candidatePhotos.id, next.id));
        }
      }

      return { deleted: true };
    }
  );

  // Admin: list self-submitted profiles for approval
  fastify.get(
    "/api/admin/profiles",
    { preHandler: [fastify.requireAdmin] },
    async (request, reply) => {
      const parsed = AdminProfilesQuerySchema.safeParse(request.query);
      if (!parsed.success) return reply.code(400).send({ error: "Invalid status filter" });

      const conditions = [eq(candidateProfiles.source, "self")];
      if (parsed.data.status) {
        conditions.push(eq(candidateProfiles.approvalStatus, parsed.data.status));
      }

      const rows = await fastify.db
        .select({
          id: candidateProfiles.id,
          ownerUserId: candidateProfiles.ownerUserId,
          ownerName: users.fullName,
          ownerPhone: users.phone,
          category: candidateProfiles.category,
          nameMr: candidateProfiles.nameMr,
          birthYear: candidateProfiles.birthYear,
          workCity: candidateProfiles.workCity,
          educationRaw: candidateProfiles.educationRaw,
          approvalStatus: candidateProfiles.approvalStatus,
          rejectionReason: candidateProfiles.rejectionReason,
          createdAt: candidateProfiles.createdAt,
        })
        .from(candidateProfiles)
        .leftJoin(users, eq(users.id, candidateProfiles.ownerUserId))
        .where(and(...conditions))
        .orderBy(
          sql`CASE WHEN ${candidateProfiles.approvalStatus} = 'pending' THEN 0 ELSE 1 END ASC`,
          desc(candidateProfiles.createdAt)
        );

      return rows.map(
        (r): AdminProfileSummary => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })
      );
    }
  );

  // Admin: approve or reject a self-submitted profile
  fastify.patch(
    "/api/admin/profiles/:id",
    { preHandler: [fastify.requireAdmin] },
    async (request, reply) => {
      const params = IdParamsSchema.safeParse(request.params);
      const body = ReviewProfileRequestSchema.safeParse(request.body);
      if (!params.success || !body.success) {
        return reply.code(400).send({ error: "Invalid review request" });
      }

      const adminUser = request.currentUser!;
      const { decision, reason } = body.data;
      const now = new Date();

      const result = await fastify.db.transaction(async (tx) => {
        const [profile] = await tx
          .select()
          .from(candidateProfiles)
          .where(eq(candidateProfiles.id, params.data.id))
          .limit(1);

        if (!profile) return { status: 404 as const, error: "Profile not found" };

        await tx
          .update(candidateProfiles)
          .set({
            approvalStatus: decision,
            approvedBy: decision === "approved" ? adminUser.id : null,
            approvedAt: decision === "approved" ? now : null,
            rejectionReason: decision === "rejected" ? (reason?.trim() || null) : null,
            updatedAt: now,
          })
          .where(eq(candidateProfiles.id, profile.id));

        if (decision === "approved" && profile.ownerUserId) {
          const [owner] = await tx
            .select({ role: users.role })
            .from(users)
            .where(eq(users.id, profile.ownerUserId))
            .limit(1);
          if (owner && owner.role === "normal") {
            await tx
              .update(users)
              .set({ role: "candidate", updatedAt: now })
              .where(eq(users.id, profile.ownerUserId));
          }
        }

        await tx.insert(auditLogs).values({
          actorUserId: adminUser.id,
          action: decision === "approved" ? "profile.approved" : "profile.rejected",
          entityType: "candidate_profile",
          entityId: profile.id,
          meta: { reason: reason?.trim() || null },
        });

        return { status: 200 as const, id: profile.id, approvalStatus: decision };
      });

      if (result.status !== 200) {
        return reply.code(result.status).send({ error: result.error });
      }
      return { id: result.id, approvalStatus: result.approvalStatus };
    }
  );
};
