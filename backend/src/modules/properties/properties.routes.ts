import { Router } from "express";
import fs from "fs";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import {
  AvailabilityStatus,
  ActivityType,
  DocumentStatus,
  FurnishingStatus,
  LeadSource,
  NotificationType,
  Prisma,
  PropertyCategory,
  PropertyType,
  Role,
} from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { badRequest, HttpError, notFound } from "../../lib/errors";
import { propertyEditors, requireAuth, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { UPLOAD_DIR, fileUpload, imageUpload, verifyImageContent, verifyVideoContent, videoUpload } from "../../middleware/upload";
import path from "path";
import { audit } from "../../services/audit.service";
import { notify } from "../../services/notification.service";
import { pushPropertyToWebsite } from "../../services/propertySync.service";
import { toCsv } from "../../lib/csv";
import { extractYouTubeId } from "../../lib/youtube";
import { sendEmail } from "../../services/email.service";
import { env } from "../../config/env";
import { askAI } from "../../services/openai.service";
import { demoInventory } from "./demoInventory";

const router = Router();
const publicEnquiryAttempts = new Map<string, { count:number; resetAt:number }>();

// Privacy-safe public listing used by share links. Owner, internal contact, assignment,
// sync identifiers and audit metadata are deliberately never returned here.
router.get("/public/:id", async (req, res, next) => {
  try {
    const property = await prisma.property.findFirst({
      where: { id: req.params.id, status: { not: AvailabilityStatus.INACTIVE } },
      select: {
        id: true, title: true, type: true, category: true, location: true, address: true,
        areaSqft: true, bedrooms: true, bathrooms: true, furnishing: true, amenities: true,
        price: true, currency: true, description: true, aiPresentation: true, videoUrl: true, youtubeUrl: true,
        latitude: true, longitude: true, status: true, updatedAt: true,
        images: { select: { id: true, url: true, isPrimary: true, sortOrder: true }, orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
      },
    });
    if (!property) throw notFound("Property");
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    prisma.propertyViewEvent.create({data:{propertyId:property.id,source:"public-share"}}).catch(()=>{});
    res.json({ data: property });
  } catch (err) { next(err); }
});

const publicEnquirySchema=z.object({name:z.string().trim().min(2).max(100),mobile:z.string().trim().regex(/^[\d+\s().-]{5,}$/,"Enter a valid mobile number"),email:z.string().email().optional().nullable().or(z.literal("")),message:z.string().trim().max(1500).optional().nullable(),preferredVisitAt:z.string().datetime().optional().nullable(),website:z.string().max(0).optional()});
router.post("/public/:id/enquiry",validate(publicEnquirySchema),async(req,res,next)=>{try{
  const key=req.ip||"unknown",now=Date.now(),attempt=publicEnquiryAttempts.get(key);if(attempt&&attempt.resetAt>now&&attempt.count>=5)throw new HttpError(429,"Too many enquiries. Please try again later.");publicEnquiryAttempts.set(key,{count:attempt&&attempt.resetAt>now?attempt.count+1:1,resetAt:attempt&&attempt.resetAt>now?attempt.resetAt:now+3600000});
  const property=await prisma.property.findFirst({where:{id:req.params.id,status:{not:AvailabilityStatus.INACTIVE}},select:{id:true,title:true,location:true,type:true,price:true,currency:true,assignedToId:true,branchId:true}});if(!property)throw notFound("Property");
  const mobile=req.body.mobile.replace(/[\s().-]/g,"");const visit=req.body.preferredVisitAt?new Date(req.body.preferredVisitAt):null;const context=`Enquiry for ${property.title} (${property.location})${req.body.message?`\nMessage: ${req.body.message}`:""}${visit?`\nPreferred visit: ${visit.toISOString()}`:""}`;
  let lead=await prisma.lead.findFirst({where:{mobile,status:{notIn:["CLOSED_LOST","INVALID"]}},orderBy:{updatedAt:"desc"}});
  if(lead){lead=await prisma.lead.update({where:{id:lead.id},data:{fullName:req.body.name,email:req.body.email||lead.email,assignedToId:lead.assignedToId||property.assignedToId,followUpAt:visit||lead.followUpAt,requirementNotes:[lead.requirementNotes,context].filter(Boolean).join("\n\n")}});await prisma.leadActivity.create({data:{leadId:lead.id,type:ActivityType.PROPERTY_MATCHED,message:`Public enquiry received for ${property.title}`,meta:{propertyId:property.id,preferredVisitAt:visit?.toISOString()}}});}
  else{lead=await prisma.lead.create({data:{fullName:req.body.name,mobile,whatsappNumber:mobile,email:req.body.email||null,source:LeadSource.WEBSITE_FORM,priority:"HIGH",propertyType:property.type,preferredArea:property.location,budgetMax:property.price,assignedToId:property.assignedToId,branchId:property.branchId,followUpAt:visit,requirementNotes:context,activities:{create:{type:ActivityType.LEAD_CREATED,message:`Public property enquiry: ${property.title}`,meta:{propertyId:property.id,preferredVisitAt:visit?.toISOString()}}}}});}
  await prisma.propertyMatch.upsert({where:{leadId_propertyId:{leadId:lead.id,propertyId:property.id}},update:{score:100},create:{leadId:lead.id,propertyId:property.id,score:100,savedById:property.assignedToId}});
  if(property.assignedToId)await notify({userId:property.assignedToId,type:NotificationType.LEAD_ASSIGNED,title:`Property enquiry: ${req.body.name}`,body:`${property.title} · ${mobile}${visit?` · Visit requested ${visit.toLocaleString("en-IN")}`:""}`,meta:{leadId:lead.id,propertyId:property.id}});
  res.status(201).json({message:"Thank you. The property team will contact you shortly.",data:{leadId:lead.id}});
}catch(err){next(err);}});

router.use(requireAuth);

const regulatoryDocumentSchema = z.object({
  name: z.string().trim().min(2).max(160),
  reference: z.string().trim().min(1).max(120),
  expiresAt: z.string().date().nullable(),
  notes: z.string().trim().max(2000).optional(),
});

async function requireApartment(id: string) {
  const apartment = await prisma.property.findFirst({ where: { id, type: PropertyType.APARTMENT }, select: { id: true } });
  if (!apartment) throw notFound("Apartment");
}

router.get("/:id/regulatory-documents", requireRole(...propertyEditors), async (req, res, next) => {
  try {
    await requireApartment(req.params.id);
    const data = await prisma.agencyDocument.findMany({
      where: { propertyId: req.params.id },
      include: { verifiedBy: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ data });
  } catch (err) { next(err); }
});

router.post("/:id/regulatory-documents", requireRole(...propertyEditors), validate(regulatoryDocumentSchema), async (req, res, next) => {
  try {
    const propertyId = req.params.id;
    await requireApartment(propertyId);
    const data = await prisma.$transaction(async (tx) => {
      const record = await tx.agencyDocument.create({ data: {
        ...req.body, type: "REGULATORY_APPROVAL", propertyId,
        expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      } });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: "apartment_regulatory_document_added", entity: "property", entityId: propertyId, meta: { documentId: record.id } } });
      return record;
    });
    res.status(201).json({ data });
  } catch (err) { next(err); }
});

router.put("/:id/regulatory-documents/:documentId/status", requireRole(Role.SALES_MANAGER), validate(z.object({ status: z.nativeEnum(DocumentStatus) })), async (req, res, next) => {
  try {
    const propertyId = req.params.id;
    const status: DocumentStatus = req.body.status;
    await prisma.$transaction(async (tx) => {
      const result = await tx.agencyDocument.updateMany({
        where: { id: req.params.documentId, propertyId, property: { type: PropertyType.APARTMENT } },
        data: { status, verifiedById: req.user!.id, verifiedAt: new Date() },
      });
      if (!result.count) throw notFound("Regulatory document");
      await tx.auditLog.create({ data: { userId: req.user!.id, action: "apartment_regulatory_document_reviewed", entity: "property", entityId: propertyId, meta: { documentId: req.params.documentId, status } } });
    });
    res.status(204).end();
  } catch (err) { next(err); }
});

router.post("/:id/ai-presentation", requireRole(Role.SALES_MANAGER, Role.PROPERTY_STAFF), async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({ where: { id: req.params.id }, include: { images: { select: { id: true } } } });
    if (!property) throw notFound("Property");
    const evidence = { title:property.title,type:property.type,category:property.category,location:property.location,address:property.address,areaSqft:property.areaSqft,bedrooms:property.bedrooms,bathrooms:property.bathrooms,furnishing:property.furnishing,amenities:property.amenities,price:Number(property.price),currency:property.currency,description:property.description,imageCount:property.images.length,hasVideo:!!(property.videoUrl||property.youtubeUrl) };
    const ai = await askAI([{ role:"system", content:"You are a careful real-estate listing editor. Use only supplied facts and never invent distances, approvals, ROI, legal status, features, or guarantees. Return strict JSON with: executiveSummary (2 sentences), highlights (array of 3-6 concise strings), idealFor (array of 2-4 buyer/tenant use cases based only on property facts, not protected traits), viewingChecklist (array of 4-6 practical questions), and marketingHeadline. If evidence is missing, omit the claim." },{ role:"user", content:JSON.stringify(evidence) }]);
    const match=ai.text.match(/\{[\s\S]*\}/); if(!match) throw badRequest("AI did not return structured property content");
    const parsed=JSON.parse(match[0]) as Record<string,unknown>;
    const presentation={ executiveSummary:String(parsed.executiveSummary||""), marketingHeadline:String(parsed.marketingHeadline||property.title), highlights:Array.isArray(parsed.highlights)?parsed.highlights.map(String).slice(0,6):[], idealFor:Array.isArray(parsed.idealFor)?parsed.idealFor.map(String).slice(0,4):[], viewingChecklist:Array.isArray(parsed.viewingChecklist)?parsed.viewingChecklist.map(String).slice(0,6):[], generatedAt:new Date().toISOString(), model:ai.model };
    const row=await prisma.property.update({where:{id:property.id},data:{aiPresentation:presentation}});
    await prisma.aiUsageLog.create({data:{userId:req.user!.id,feature:"property-presentation",model:ai.model,promptTokens:ai.usage.promptTokens,completionTokens:ai.usage.completionTokens,totalTokens:ai.usage.totalTokens,estimatedCostUsd:ai.usage.estimatedCostUsd}});
    await audit(req.user!.id,"property_ai_presentation_generated","property",property.id,{model:ai.model});
    res.json({data:row.aiPresentation});
  } catch(err){next(err);}
});

// Digits plus the punctuation a phone number is actually written with.
const phonePattern = /^[\d+\s().-]{5,}$/;
const inventoryText = z.string().trim().max(120).transform((value) => value || null).nullable().optional();
const inventoryDate = z.string().date().transform((value) => new Date(`${value}T00:00:00Z`)).nullable().optional();
const inventoryDateColumns = ["availableFrom", "handoverDate", "leaseExpiresAt"] as const;
const inventoryColumns = [
  "projectName", "projectPhase", "buildingName", "unitNumber", "floorLevel", "facing", "permittedUse",
  ...inventoryDateColumns, "securityDeposit",
];

const propertySchema = z.object({
  title: z.string().min(3),
  type: z.nativeEnum(PropertyType),
  category: z.nativeEnum(PropertyCategory),
  location: z.string().min(2),
  address: z.string().optional().nullable(),
  areaSqft: z.coerce.number().int().positive().optional().nullable(),
  bedrooms: z.coerce.number().int().min(0).optional().nullable(),
  bathrooms: z.coerce.number().int().min(0).optional().nullable(),
  furnishing: z.nativeEnum(FurnishingStatus).optional().nullable(),
  amenities: z.array(z.string()).default([]),
  price: z.coerce.number().positive(),
  currency: z.string().default("INR"),
  description: z.string().optional().nullable(),
  videoUrl: z.string().optional().nullable().or(z.literal("")),
  youtubeUrl: z.string().optional().nullable().or(z.literal("")),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  status: z.nativeEnum(AvailabilityStatus).default(AvailabilityStatus.AVAILABLE),
  ownerName: z.string().optional().nullable(),
  contactName: z.string().optional().nullable(),
  contactPhone: z.string().regex(phonePattern, "Enter a valid phone number").optional().nullable().or(z.literal("")),
  projectName: inventoryText,
  projectPhase: inventoryText,
  buildingName: inventoryText,
  unitNumber: inventoryText,
  floorLevel: inventoryText,
  facing: inventoryText,
  permittedUse: inventoryText,
  availableFrom: inventoryDate,
  handoverDate: inventoryDate,
  leaseExpiresAt: inventoryDate,
  securityDeposit: z.coerce.number().min(0).max(999999999999.99).optional().nullable(),
});

const includeImages = { images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] } } satisfies Prisma.PropertyInclude;

const SORTABLE_FIELDS = new Set(["createdAt", "updatedAt", "price", "title", "bedrooms", "areaSqft"]);

const emailShareSchema = z.object({
  email: z.string().email(),
  recipientName: z.string().max(100).optional().nullable(),
  message: z.string().max(2000).optional().nullable(),
  leadId: z.string().optional().nullable(),
});

function escapeHtml(value: string) {
  return value.replace(/[&<>'"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[ch]!));
}

router.post("/:id/share-email", requireRole(Role.SALES_MANAGER, Role.SALES_EXECUTIVE), validate(emailShareSchema), async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({ where: { id: req.params.id }, include: { images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }], take: 1 } } });
    if (!property) throw notFound("Property");
    const brandingSetting = await prisma.setting.findUnique({ where: { key: "branding" } });
    const branding = (brandingSetting?.value ?? {}) as { appName?: string; logoUrl?: string };
    const brandName = branding.appName || "Thanjai Property";
    const brandLogo = branding.logoUrl ? (branding.logoUrl.startsWith("http") ? branding.logoUrl : `${env.publicUrl}${branding.logoUrl}`) : null;
    const publicUrl = `${env.appUrl.replace(/\/$/, "")}/property/${property.id}`;
    const imageUrl = property.images[0]?.url ? (property.images[0].url.startsWith("http") ? property.images[0].url : `${env.publicUrl}${property.images[0].url}`) : null;
    const greeting = req.body.recipientName ? `Hello ${escapeHtml(req.body.recipientName)},` : "Hello,";
    const custom = req.body.message ? `<p>${escapeHtml(req.body.message).replace(/\n/g, "<br>")}</p>` : "<p>We thought this property may be a good match for you.</p>";
    await sendEmail(req.body.email, `${property.title} — ${property.location}`, `<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto">${brandLogo ? `<div style="padding:12px 0"><img src="${escapeHtml(brandLogo)}" alt="${escapeHtml(brandName)}" style="max-width:220px;max-height:64px;object-fit:contain"></div>` : `<h3>${escapeHtml(brandName)}</h3>`}<p>${greeting}</p>${custom}${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="" style="width:100%;max-height:360px;object-fit:cover;border-radius:10px">` : ""}<h2>${escapeHtml(property.title)}</h2><p><strong>${property.currency} ${Number(property.price).toLocaleString("en-IN")}</strong> · ${escapeHtml(property.location)}</p><p>${escapeHtml(property.type)} · ${property.bedrooms ?? "—"} bedrooms · ${property.areaSqft ? `${property.areaSqft.toLocaleString("en-IN")} sqft` : "Area on request"}</p><p><a href="${escapeHtml(publicUrl)}" style="display:inline-block;background:#ea580c;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">View full property</a></p><p style="color:#64748b;font-size:12px">Shared by ${escapeHtml(brandName)}. Availability and price are subject to confirmation.</p></div>`);
    await audit(req.user!.id, "property_shared_email", "property", property.id, { to: req.body.email, leadId: req.body.leadId || null });
    if (req.body.leadId) await prisma.leadActivity.create({ data: { leadId: req.body.leadId, actorId: req.user!.id, type: "PROPERTY_MATCHED", message: `Property emailed: ${property.title}`, meta: { propertyId: property.id, channel: "email" } } });
    res.json({ message: `Property emailed to ${req.body.email}`, data: { publicUrl } });
  } catch (err) { next(err); }
});

/** Return the value only if it is a member of the enum; invalid values are ignored instead of crashing the query. */
function asEnum<T extends Record<string, string>>(enumObj: T, value?: string): T[keyof T] | undefined {
  return value && Object.values(enumObj).includes(value) ? (value as T[keyof T]) : undefined;
}

// ── Search / list ────────────────────────────────────────────────────
router.get("/", async (req, res, next) => {
  try {
    const {
      q, type, category, status, location, bedrooms, priceMin, priceMax, amenity,
      page = "1", pageSize = "20", sort = "createdAt:desc", includeStatusCounts,
    } = req.query as Record<string, string>;

    const filters: Prisma.PropertyWhereInput = {
      AND: [
        q
          ? {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { location: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
                { projectName: { contains: q, mode: "insensitive" } },
                { buildingName: { contains: q, mode: "insensitive" } },
                { unitNumber: { contains: q, mode: "insensitive" } },
              ],
            }
          : {},
        { type: asEnum(PropertyType, type) },
        { category: asEnum(PropertyCategory, category) },
        location ? { location: { contains: location, mode: "insensitive" } } : {},
        bedrooms ? { bedrooms: Number(bedrooms) } : {},
        priceMin ? { price: { gte: Number(priceMin) } } : {},
        priceMax ? { price: { lte: Number(priceMax) } } : {},
        amenity ? { amenities: { has: amenity } } : {},
      ],
    };
    const where = { ...filters, status: asEnum(AvailabilityStatus, status) };

    const [rawField, dir] = sort.split(":");
    const field = SORTABLE_FIELDS.has(rawField) ? rawField : "createdAt";
    const take = Math.min(Number(pageSize) || 20, 100);
    const skip = (Math.max(Number(page) || 1, 1) - 1) * take;

    const [total, data, statusGroups] = await Promise.all([
      prisma.property.count({ where }),
      prisma.property.findMany({
        where,
        include: { ...includeImages, assignedTo: { select: { id: true, name: true } } },
        orderBy: { [field || "createdAt"]: dir === "asc" ? "asc" : "desc" },
        skip,
        take,
      }),
      includeStatusCounts === "true"
        ? prisma.property.groupBy({ by: ["status"], where: filters, _count: { _all: true } })
        : undefined,
    ]);
    const statusCounts = statusGroups && Object.fromEntries(statusGroups.map((group) => [group.status, group._count._all]));
    res.json({ data, total, page: Number(page), pageSize: take, statusCounts });
  } catch (err) {
    next(err);
  }
});

// ── CSV export (Super Admin only — bulk data export is a governance control).
// Must be registered before GET "/:id" or Express would match "/export" as an id. ──
router.get("/export", requireRole(), async (req, res, next) => {
  try {
    const type = req.query.type === PropertyType.PLOT ? PropertyType.PLOT : undefined;
    const properties = await prisma.property.findMany({ where: { type }, orderBy: { createdAt: "desc" } });
    const rows = properties.map((property) => ({
      ...property,
      ...Object.fromEntries(inventoryDateColumns.map((column) => [column, property[column]?.toISOString().slice(0, 10)])),
    }));
    const csv = toCsv(rows, [
      "id", "title", "type", "category", "location", "address", "areaSqft", "bedrooms", "bathrooms",
      "furnishing", "price", "currency", "status", "ownerName", "contactName", "contactPhone", ...inventoryColumns, "createdAt",
    ]);
    await audit(req.user!.id, "properties_exported", "property", undefined, { count: properties.length });
    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="properties-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: { ...includeImages, assignedTo: { select: { id: true, name: true } } },
    });
    if (!property) throw notFound("Property");
    // Fire-and-forget engagement tracking for the property-engagement report — never blocks the response.
    prisma.propertyViewEvent.create({ data: { propertyId: property.id, source: "dashboard" } }).catch(() => {});
    res.json({ data: property });
  } catch (err) {
    next(err);
  }
});

// ── Create / update / delete (property staff + managers) ─────────────
router.post("/", requireRole(...propertyEditors), validate(propertySchema), async (req, res, next) => {
  try {
    if (req.body.youtubeUrl && !extractYouTubeId(req.body.youtubeUrl)) {
      throw badRequest("Enter a valid YouTube video URL or embed link");
    }
    const property = await prisma.property.create({
      data: { ...req.body, videoUrl: req.body.videoUrl || null, youtubeUrl: req.body.youtubeUrl || null, assignedToId: req.user!.id },
      include: { ...includeImages, assignedTo: { select: { id: true, name: true } } },
    });
    await audit(req.user!.id, "property_created", "property", property.id, { title: property.title });
    pushPropertyToWebsite(property, "created");
    res.status(201).json({ data: property });
  } catch (err) {
    next(err);
  }
});

router.put("/:id", requireRole(...propertyEditors), validate(propertySchema.partial()), async (req, res, next) => {
  try {
    if (req.body.youtubeUrl && !extractYouTubeId(req.body.youtubeUrl)) {
      throw badRequest("Enter a valid YouTube video URL or embed link");
    }
    const before = await prisma.property.findUnique({ where: { id: req.params.id } });
    if (!before) throw notFound("Property");
    const property = await prisma.property.update({
      where: { id: req.params.id },
      data: {
        ...req.body,
        ...(req.body.videoUrl !== undefined ? { videoUrl: req.body.videoUrl || null } : {}),
        ...(req.body.youtubeUrl !== undefined ? { youtubeUrl: req.body.youtubeUrl || null } : {}),
      },
      include: { ...includeImages, assignedTo: { select: { id: true, name: true } } },
    });
    await audit(req.user!.id, "property_updated", "property", property.id);
    pushPropertyToWebsite(property, "updated");

    // Notify staff with this property shortlisted when availability changes
    if (req.body.status && req.body.status !== before.status) {
      const interested = await prisma.propertyMatch.findMany({
        where: { propertyId: property.id },
        include: { lead: { select: { assignedToId: true, fullName: true } } },
      });
      const staffIds = [...new Set(interested.map((m) => m.lead.assignedToId).filter(Boolean))] as string[];
      await Promise.all(
        staffIds.map((userId) =>
          notify({
            userId,
            type: NotificationType.PROPERTY_AVAILABILITY_CHANGED,
            title: `Property "${property.title}" is now ${property.status}`,
            meta: { propertyId: property.id },
          })
        )
      );
    }
    res.json({ data: property });
  } catch (err) {
    next(err);
  }
});

router.delete("/:id", requireRole(...propertyEditors), async (req, res, next) => {
  try {
    const existing = await prisma.property.findUnique({ where: { id: req.params.id }, include: { images: true } });
    if (!existing) throw notFound("Property");
    const property = await prisma.property.delete({ where: { id: req.params.id } });
    await audit(req.user!.id, "property_deleted", "property", req.params.id);
    pushPropertyToWebsite(property, "deleted");
    // The DB rows cascade-delete, but the uploaded files themselves don't clean up on their own.
    existing.images.forEach((img) => deleteLocalUpload(img.url));
    deleteLocalUpload(existing.videoUrl);
    res.json({ message: "Property deleted" });
  } catch (err) {
    next(err);
  }
});

// ── Images ───────────────────────────────────────────────────────────
router.post(
  "/:id/images",
  requireRole(...propertyEditors),
  imageUpload.array("images", 12),
  verifyImageContent,
  async (req, res, next) => {
    try {
      const property = await prisma.property.findUnique({
        where: { id: req.params.id },
        include: { images: true },
      });
      if (!property) throw notFound("Property");
      const files = (req.files as Express.Multer.File[]) ?? [];
      if (!files.length) throw badRequest("No images uploaded (field name: images)");
      const startOrder = property.images.length;
      const created = await Promise.all(
        files.map((f, i) =>
          prisma.propertyImage.create({
            data: {
              propertyId: property.id,
              url: `/uploads/${f.filename}`,
              isPrimary: startOrder === 0 && i === 0,
              sortOrder: startOrder + i,
            },
          })
        )
      );
      // Photos are added here, not through the create/update routes (the property form
      // saves the record first, then uploads photos on the edit page) — without this, a
      // property synced to the public website would never actually get its images.
      pushPropertyToWebsite({ ...property, images: [...property.images, ...created] }, "updated");
      res.status(201).json({ data: created });
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/:id/images/:imageId", requireRole(...propertyEditors), async (req, res, next) => {
  try {
    const image = await prisma.propertyImage.delete({ where: { id: req.params.imageId } });
    deleteLocalUpload(image.url);
    const property = await prisma.property.findUnique({ where: { id: req.params.id }, include: { images: true } });
    if (property) pushPropertyToWebsite(property, "updated");
    res.json({ message: "Image removed" });
  } catch (err) {
    next(err);
  }
});

// ── Video tour ───────────────────────────────────────────────────────
function deleteLocalUpload(url?: string | null) {
  if (!url || !url.startsWith("/uploads/")) return;
  const file = path.join(UPLOAD_DIR, path.basename(url));
  fs.unlink(file, () => {});
}

router.post(
  "/:id/video",
  requireRole(...propertyEditors),
  videoUpload.single("video"),
  verifyVideoContent,
  async (req, res, next) => {
    try {
      const property = await prisma.property.findUnique({ where: { id: req.params.id } });
      if (!property) throw notFound("Property");
      if (!req.file) throw badRequest("No video uploaded (field name: video)");
      deleteLocalUpload(property.videoUrl);
      const updated = await prisma.property.update({
        where: { id: property.id },
        data: { videoUrl: `/uploads/${req.file.filename}` },
        include: { images: true },
      });
      await audit(req.user!.id, "property_video_uploaded", "property", property.id);
      pushPropertyToWebsite(updated, "updated");
      res.status(201).json({ data: { videoUrl: updated.videoUrl } });
    } catch (err) {
      next(err);
    }
  }
);

router.delete("/:id/video", requireRole(...propertyEditors), async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({ where: { id: req.params.id } });
    if (!property) throw notFound("Property");
    deleteLocalUpload(property.videoUrl);
    const updated = await prisma.property.update({
      where: { id: property.id },
      data: { videoUrl: null },
      include: { images: true },
    });
    await audit(req.user!.id, "property_video_removed", "property", property.id);
    pushPropertyToWebsite(updated, "updated");
    res.json({ message: "Video removed" });
  } catch (err) {
    next(err);
  }
});

// ── Downloadable template matching the /import columns below ─────────────────
router.get("/import/sample", requireRole(...propertyEditors), (_req, res) => {
  const rows = demoInventory.map((property) => ({
    ...property,
    ...Object.fromEntries(inventoryDateColumns.map((column) => [column, property[column] ? new Date(property[column]).toISOString().slice(0, 10) : undefined])),
  }));
  const csv = toCsv(rows, [
    "title", "type", "category", "location", "address", "areaSqft", "bedrooms", "bathrooms", "furnishing", "amenities",
    "price", "currency", "description", "videoUrl", "youtubeUrl", "latitude", "longitude", "status", "ownerName", "contactName", "contactPhone",
    ...inventoryColumns,
  ]);
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=properties-import-sample.csv");
  res.send(csv);
});

// ── Bulk CSV import ──────────────────────────────────────────────────
router.post(
  "/import",
  requireRole(...propertyEditors),
  fileUpload.single("file"),
  async (req, res, next) => {
    try {
      if (!req.file) throw badRequest("CSV file is required (field name: file)");
      const rows: Record<string, string>[] = parse(fs.readFileSync(req.file.path), {
        bom: true,
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
      let created = 0;
      const errors: { row: number; message: string }[] = [];
      for (const [i, row] of rows.entries()) {
        try {
          const data = propertySchema.parse({
            ...Object.fromEntries(Object.entries(row).filter(([, value]) => value !== "")),
            amenities: row.amenities ? row.amenities.split("|").map((a) => a.trim()) : [],
          });
          const property = await prisma.property.create({
            data: { ...data, videoUrl: data.videoUrl || null, assignedToId: req.user!.id },
          });
          pushPropertyToWebsite({ ...property, images: [] }, "created");
          created++;
        } catch (e) {
          const message = e instanceof z.ZodError
            ? e.issues.map(({ path, message }) => `${path.join(".")}: ${message}`).join("; ")
            : "Could not import this property";
          errors.push({ row: i + 2, message: message.slice(0, 200) });
        }
      }
      await audit(req.user!.id, "properties_imported", "property", undefined, { created, failed: errors.length });
      res.json({ created, failed: errors.length, errors: errors.slice(0, 20) });
    } catch (err) {
      next(err);
    } finally {
      if (req.file) fs.unlink(req.file.path, () => {});
    }
  }
);

export default router;
