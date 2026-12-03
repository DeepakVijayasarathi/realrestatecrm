import { Router } from "express";
import { BookingApprovalStatus, CommissionStatus, DealStatus, DocumentStatus, PaymentStatus, Prisma, PropertyType, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { audit } from "../../services/audit.service";
import { conflict, notFound } from "../../lib/errors";

const router = Router();
router.use(requireAuth, requireRole(Role.SALES_MANAGER));

const optionalDate = z.string().datetime().or(z.string().date()).optional().nullable();
const money = z.coerce.number().nonnegative();
const toDate = (value: unknown) => value ? new Date(String(value)) : null;

const branchSchema = z.object({
  name: z.string().min(2), code: z.string().min(2).max(20), phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")), address: z.string().optional().nullable(),
  city: z.string().optional().nullable(), isActive: z.boolean().default(true),
});

const ownerSchema = z.object({
  name: z.string().min(2), phone: z.string().min(5), whatsapp: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal("")), address: z.string().optional().nullable(),
  kycStatus: z.nativeEnum(DocumentStatus).default(DocumentStatus.PENDING), brokeragePercent: money.max(100).optional().nullable(),
  agreementType: z.string().optional().nullable(), agreementExpiresAt: optionalDate, notes: z.string().optional().nullable(),
});

const dealSchema = z.object({
  leadId: z.string().min(1), propertyId: z.string().min(1), agentId: z.string().min(1), branchId: z.string().optional().nullable(),
  status: z.nativeEnum(DealStatus).default(DealStatus.DRAFT), agreedValue: money, currency: z.string().default("INR"),
  brokerageAmount: money.optional().nullable(), tokenAmount: money.optional().nullable(), expectedCloseAt: optionalDate,
  registrationAt: optionalDate, lostReason: z.string().optional().nullable(), notes: z.string().optional().nullable(),
});

const bookingStages = new Set<DealStatus>([
  DealStatus.TOKEN_PAID, DealStatus.AGREEMENT, DealStatus.LOAN_PROCESSING,
  DealStatus.REGISTRATION_SCHEDULED, DealStatus.COMPLETED,
]);

function checkBookingApproval(status: DealStatus, approval: BookingApprovalStatus | null) {
  if (bookingStages.has(status) && approval !== BookingApprovalStatus.APPROVED && approval !== BookingApprovalStatus.LEGACY) {
    throw conflict("Approve the apartment booking before moving this deal to a booking stage");
  }
}

async function updateBooking<T>(operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  try {
    return await prisma.$transaction(operation, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
      throw conflict("The deal changed during this request. Refresh and try again.");
    }
    throw err;
  }
}

router.get("/summary", async (_req, res, next) => {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const [owners, activeDeals, overduePayments, expiringAgreements, completed, collections, commissions] = await Promise.all([
      prisma.propertyOwner.count(),
      prisma.deal.count({ where: { status: { notIn: [DealStatus.COMPLETED, DealStatus.CANCELLED] } } }),
      prisma.dealPayment.count({ where: { status: { in: [PaymentStatus.PENDING, PaymentStatus.PARTIAL, PaymentStatus.OVERDUE] }, dueAt: { lt: now } } }),
      prisma.propertyOwner.count({ where: { agreementExpiresAt: { gte: now, lte: new Date(now.getTime() + 30 * 86400000) } } }),
      prisma.deal.aggregate({ where: { status: DealStatus.COMPLETED, updatedAt: { gte: monthStart } }, _sum: { brokerageAmount: true }, _count: true }),
      prisma.dealPayment.aggregate({ where: { paidAt: { gte: monthStart } }, _sum: { paidAmount: true } }),
      prisma.agentCommission.aggregate({ where: { status: { in: [CommissionStatus.PENDING, CommissionStatus.APPROVED] } }, _sum: { amount: true } }),
    ]);
    res.json({ data: { owners, activeDeals, overduePayments, expiringAgreements, completedDealsThisMonth: completed._count, brokerageThisMonth: completed._sum.brokerageAmount ?? 0, collectionsThisMonth: collections._sum.paidAmount ?? 0, commissionsPayable: commissions._sum.amount ?? 0 } });
  } catch (err) { next(err); }
});

router.get("/branches", async (_req, res, next) => {
  try { res.json({ data: await prisma.branch.findMany({ include: { _count: { select: { users: true, leads: true, properties: true, deals: true } } }, orderBy: { name: "asc" } }) }); }
  catch (err) { next(err); }
});
router.post("/branches", validate(branchSchema), async (req, res, next) => {
  try { const data = { ...req.body, code: req.body.code.toUpperCase(), email: req.body.email || null }; const row = await prisma.branch.create({ data }); await audit(req.user!.id, "branch_created", "branch", row.id); res.status(201).json({ data: row }); }
  catch (err) { next(err); }
});
router.put("/branches/:id", validate(branchSchema.partial()), async (req, res, next) => {
  try { const row = await prisma.branch.update({ where: { id: req.params.id }, data: { ...req.body, ...(req.body.code ? { code: req.body.code.toUpperCase() } : {}), ...(req.body.email !== undefined ? { email: req.body.email || null } : {}) } }); await audit(req.user!.id, "branch_updated", "branch", row.id); res.json({ data: row }); }
  catch (err) { next(err); }
});

router.get("/owners", async (req, res, next) => {
  try {
    const q = String(req.query.q ?? "").trim();
    const data = await prisma.propertyOwner.findMany({ where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { email: { contains: q, mode: "insensitive" } }] } : {}, include: { _count: { select: { properties: true, documents: true } } }, orderBy: { updatedAt: "desc" }, take: 500 });
    res.json({ data });
  } catch (err) { next(err); }
});
router.post("/owners", validate(ownerSchema), async (req, res, next) => {
  try { const row = await prisma.propertyOwner.create({ data: { ...req.body, email: req.body.email || null, agreementExpiresAt: toDate(req.body.agreementExpiresAt) } }); await audit(req.user!.id, "owner_created", "property_owner", row.id); res.status(201).json({ data: row }); }
  catch (err) { next(err); }
});
router.put("/owners/:id", validate(ownerSchema.partial()), async (req, res, next) => {
  try { const row = await prisma.propertyOwner.update({ where: { id: req.params.id }, data: { ...req.body, ...(req.body.email !== undefined ? { email: req.body.email || null } : {}), ...(req.body.agreementExpiresAt !== undefined ? { agreementExpiresAt: toDate(req.body.agreementExpiresAt) } : {}) } }); await audit(req.user!.id, "owner_updated", "property_owner", row.id); res.json({ data: row }); }
  catch (err) { next(err); }
});

const dealInclude = { lead: { select: { id: true, fullName: true, mobile: true } }, property: { select: { id: true, title: true, location: true, type: true } }, agent: { select: { id: true, name: true } }, branch: { select: { id: true, name: true } }, payments: { orderBy: { dueAt: "asc" as const } }, commissions: { include: { agent: { select: { id: true, name: true } } } }, documents: true };
router.get("/deals", async (req, res, next) => {
  try { const status = req.query.status ? String(req.query.status) as DealStatus : undefined; res.json({ data: await prisma.deal.findMany({ where: status ? { status } : {}, include: dealInclude, orderBy: { updatedAt: "desc" }, take: 500 }) }); }
  catch (err) { next(err); }
});
router.post("/deals", validate(dealSchema), async (req, res, next) => {
  try {
    const input = req.body as z.infer<typeof dealSchema>;
    const row = await updateBooking(async (tx) => {
      const property = await tx.property.findUnique({ where: { id: input.propertyId }, select: { type: true } });
      if (!property) throw notFound("Property");
      const bookingApproval = property.type === PropertyType.APARTMENT ? BookingApprovalStatus.PENDING : null;
      if (bookingApproval) checkBookingApproval(input.status, bookingApproval);
      const count = await tx.deal.count();
      const reference = `DEAL-${new Date().getFullYear()}-${String(count + 1).padStart(5, "0")}`;
      return tx.deal.create({ data: { ...input, reference, bookingApproval, expectedCloseAt: toDate(input.expectedCloseAt), registrationAt: toDate(input.registrationAt) }, include: dealInclude });
    });
    await audit(req.user!.id, "deal_created", "deal", row.id, { reference: row.reference });
    res.status(201).json({ data: row });
  } catch (err) { next(err); }
});
const dealUpdateSchema = dealSchema.partial();
router.put("/deals/:id", validate(dealUpdateSchema), async (req, res, next) => {
  try {
    const input = req.body as z.infer<typeof dealUpdateSchema>;
    const row = await updateBooking(async (tx) => {
      const id = req.params.id;
      const existing = await tx.deal.findUnique({ where: { id }, include: { property: { select: { type: true } } } });
      if (!existing) throw notFound("Deal");
      const property = input.propertyId && input.propertyId !== existing.propertyId
        ? await tx.property.findUnique({ where: { id: input.propertyId }, select: { type: true } })
        : existing.property;
      if (!property) throw notFound("Property");
      const status = input.status ?? existing.status;
      const termsChanged = (input.propertyId !== undefined && input.propertyId !== existing.propertyId)
        || (input.leadId !== undefined && input.leadId !== existing.leadId)
        || (input.agreedValue !== undefined && !existing.agreedValue.equals(input.agreedValue))
        || (input.tokenAmount !== undefined && (existing.tokenAmount?.toNumber() ?? null) !== input.tokenAmount)
        || (input.currency !== undefined && input.currency !== existing.currency);
      const isApartment = property.type === PropertyType.APARTMENT;
      const resetApproval = termsChanged || status === DealStatus.CANCELLED || existing.status === DealStatus.CANCELLED;
      const bookingApproval = isApartment
        ? (resetApproval ? BookingApprovalStatus.PENDING : existing.bookingApproval ?? BookingApprovalStatus.PENDING)
        : null;
      if (isApartment) checkBookingApproval(status, bookingApproval);
      const deal = await tx.deal.update({ where: { id }, data: {
        ...input, bookingApproval,
        bookingReviewedAt: !isApartment || resetApproval ? null : existing.bookingReviewedAt,
        expectedCloseAt: input.expectedCloseAt === undefined ? undefined : toDate(input.expectedCloseAt),
        registrationAt: input.registrationAt === undefined ? undefined : toDate(input.registrationAt),
      }, include: dealInclude });
      if (deal.status === DealStatus.COMPLETED) await tx.lead.update({ where: { id: deal.leadId }, data: { status: "CONVERTED", stage: "REGISTRATION", convertedAt: new Date() } });
      return deal;
    });
    await audit(req.user!.id, "deal_updated", "deal", row.id, { status: row.status });
    res.json({ data: row });
  } catch (err) { next(err); }
});

router.put("/deals/:id/booking-approval", validate(z.object({ decision: z.enum(["PENDING", "APPROVED", "REJECTED"]) })), async (req, res, next) => {
  try {
    const decision = req.body.decision as BookingApprovalStatus;
    const data = await updateBooking(async (tx) => {
      const id = req.params.id;
      const deal = await tx.deal.findUnique({ where: { id }, include: { property: { select: { type: true } } } });
      if (!deal || deal.property.type !== PropertyType.APARTMENT) throw notFound("Apartment deal");
      if (bookingStages.has(deal.status) || deal.status === DealStatus.CANCELLED) throw conflict("This deal is closed for booking review");
      const current = deal.bookingApproval ?? BookingApprovalStatus.PENDING;
      if (decision === current) return tx.deal.findUniqueOrThrow({ where: { id }, include: dealInclude });
      if (decision !== BookingApprovalStatus.PENDING && current !== BookingApprovalStatus.PENDING) {
        throw conflict("Reopen the booking review before changing the decision");
      }
      const updated = await tx.deal.update({ where: { id }, data: {
        bookingApproval: decision, bookingReviewedAt: decision === BookingApprovalStatus.PENDING ? null : new Date(),
      }, include: dealInclude });
      await tx.auditLog.create({ data: { userId: req.user!.id, action: "apartment_booking_reviewed", entity: "deal", entityId: id, meta: { previous: current, decision } } });
      return updated;
    });
    res.json({ data });
  } catch (err) { next(err); }
});

const paymentSchema = z.object({ label: z.string().min(2), amount: money, paidAmount: money.default(0), status: z.nativeEnum(PaymentStatus).default(PaymentStatus.PENDING), dueAt: optionalDate, paidAt: optionalDate, reference: z.string().optional().nullable(), notes: z.string().optional().nullable() });
router.post("/deals/:id/payments", validate(paymentSchema), async (req, res, next) => {
  try { const row = await prisma.dealPayment.create({ data: { ...req.body, dealId: req.params.id, dueAt: toDate(req.body.dueAt), paidAt: toDate(req.body.paidAt) } }); await audit(req.user!.id, "payment_created", "deal", req.params.id, { amount: req.body.amount }); res.status(201).json({ data: row }); }
  catch (err) { next(err); }
});
router.put("/payments/:id", validate(paymentSchema.partial()), async (req, res, next) => {
  try { const existing = await prisma.dealPayment.findUnique({ where: { id: req.params.id } }); if (!existing) throw notFound("Payment"); const row = await prisma.dealPayment.update({ where: { id: req.params.id }, data: { ...req.body, ...(req.body.dueAt !== undefined ? { dueAt: toDate(req.body.dueAt) } : {}), ...(req.body.paidAt !== undefined ? { paidAt: toDate(req.body.paidAt) } : {}) } }); await audit(req.user!.id, "payment_updated", "deal", existing.dealId); res.json({ data: row }); }
  catch (err) { next(err); }
});

const commissionSchema = z.object({ agentId: z.string().min(1), amount: money, status: z.nativeEnum(CommissionStatus).default(CommissionStatus.PENDING), notes: z.string().optional().nullable() });
router.post("/deals/:id/commissions", validate(commissionSchema), async (req, res, next) => {
  try { const row = await prisma.agentCommission.upsert({ where: { dealId_agentId: { dealId: req.params.id, agentId: req.body.agentId } }, update: req.body, create: { ...req.body, dealId: req.params.id } }); await audit(req.user!.id, "commission_saved", "deal", req.params.id); res.status(201).json({ data: row }); }
  catch (err) { next(err); }
});
router.put("/commissions/:id/status", validate(z.object({ status: z.nativeEnum(CommissionStatus) })), async (req, res, next) => {
  try { const now = new Date(); const row = await prisma.agentCommission.update({ where: { id: req.params.id }, data: { status: req.body.status, ...(req.body.status === "APPROVED" ? { approvedAt: now } : {}), ...(req.body.status === "PAID" ? { paidAt: now } : {}) } }); await audit(req.user!.id, "commission_status_changed", "commission", row.id, { status: row.status }); res.json({ data: row }); }
  catch (err) { next(err); }
});

const documentSchema = z.object({ name: z.string().min(2), type: z.string().min(2), url: z.string().optional().nullable(), status: z.nativeEnum(DocumentStatus).default(DocumentStatus.PENDING), expiresAt: optionalDate, ownerId: z.string().optional().nullable(), dealId: z.string().optional().nullable(), notes: z.string().optional().nullable() });
router.post("/documents", validate(documentSchema.refine((v) => !!v.ownerId !== !!v.dealId, "Attach the document to either an owner or a deal")), async (req, res, next) => {
  try { const row = await prisma.agencyDocument.create({ data: { ...req.body, expiresAt: toDate(req.body.expiresAt) } }); await audit(req.user!.id, "document_created", "agency_document", row.id); res.status(201).json({ data: row }); }
  catch (err) { next(err); }
});
router.put("/documents/:id/status", validate(z.object({ status: z.nativeEnum(DocumentStatus), notes: z.string().optional().nullable() })), async (req, res, next) => {
  try { const row = await prisma.agencyDocument.update({ where: { id: req.params.id, propertyId: null }, data: { ...req.body, verifiedById: req.user!.id, verifiedAt: new Date() } }); await audit(req.user!.id, "document_verified", "agency_document", row.id, { status: row.status }); res.json({ data: row }); }
  catch (err) { next(err); }
});

const targetSchema = z.object({ agentId: z.string().min(1), month: z.string().min(7), leadTarget: z.coerce.number().int().nonnegative(), visitTarget: z.coerce.number().int().nonnegative(), dealTarget: z.coerce.number().int().nonnegative(), revenueTarget: money });
router.get("/targets", async (req, res, next) => {
  try { const month = req.query.month ? new Date(`${String(req.query.month).slice(0, 7)}-01T00:00:00.000Z`) : new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)); res.json({ data: await prisma.agentTarget.findMany({ where: { month }, include: { agent: { select: { id: true, name: true } } }, orderBy: { agent: { name: "asc" } } }) }); }
  catch (err) { next(err); }
});
router.post("/targets", validate(targetSchema), async (req, res, next) => {
  try { const { agentId, month: monthValue, ...values } = req.body; const month = new Date(`${monthValue.slice(0, 7)}-01T00:00:00.000Z`); const row = await prisma.agentTarget.upsert({ where: { agentId_month: { agentId, month } }, update: values, create: { agentId, month, ...values } }); await audit(req.user!.id, "agent_target_saved", "user", agentId); res.json({ data: row }); }
  catch (err) { next(err); }
});

export default router;
