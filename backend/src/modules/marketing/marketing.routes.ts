import { Router } from "express";
import { CampaignStatus, ContentStatus, MarketingChannel, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../lib/prisma";
import { requireAuth, requireRole } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { askAI } from "../../services/openai.service";
import { audit } from "../../services/audit.service";
import { notFound } from "../../lib/errors";

const router = Router();
router.use(requireAuth, requireRole(Role.SALES_MANAGER));
const money = z.coerce.number().nonnegative();
const optionalDate = z.string().date().or(z.string().datetime()).optional().nullable();
const date = (v: unknown) => v ? new Date(String(v)) : null;

const campaignSchema = z.object({
  name: z.string().min(2), channel: z.nativeEnum(MarketingChannel), status: z.nativeEnum(CampaignStatus).default(CampaignStatus.DRAFT),
  objective: z.string().optional().nullable(), audience: z.string().optional().nullable(), budget: money.default(0), spend: money.default(0),
  revenue: money.default(0), startAt: optionalDate, endAt: optionalDate, utmSource: z.string().optional().nullable(),
  utmMedium: z.string().optional().nullable(), utmCampaign: z.string().optional().nullable(), notes: z.string().optional().nullable(),
});

router.get("/dashboard", async (_req, res, next) => {
  try {
    const [campaigns, touches, content, hotLeads] = await Promise.all([
      prisma.marketingCampaign.findMany({ include: { _count: { select: { touches: true, content: true } }, touches: { select: { event: true, leadId: true } } }, orderBy: { updatedAt: "desc" } }),
      prisma.marketingTouch.groupBy({ by: ["event"], _count: true, _sum: { value: true } }),
      prisma.marketingContent.count({ where: { status: ContentStatus.DRAFT } }),
      prisma.leadAiInsight.count({ where: { temperature: "HOT" } }),
    ]);
    const rows = campaigns.map((c) => {
      const leadIds = new Set(c.touches.map((t) => t.leadId).filter(Boolean));
      const conversions = c.touches.filter((t) => t.event === "CONVERSION").length;
      const spend = Number(c.spend); const revenue = Number(c.revenue);
      return { ...c, touches: undefined, leads: leadIds.size, conversions, costPerLead: leadIds.size ? spend / leadIds.size : 0, roi: spend ? ((revenue - spend) / spend) * 100 : 0 };
    });
    const totals = rows.reduce((a, c) => ({ budget: a.budget + Number(c.budget), spend: a.spend + Number(c.spend), revenue: a.revenue + Number(c.revenue), leads: a.leads + c.leads, conversions: a.conversions + c.conversions }), { budget: 0, spend: 0, revenue: 0, leads: 0, conversions: 0 });
    res.json({ data: { totals: { ...totals, roi: totals.spend ? ((totals.revenue - totals.spend) / totals.spend) * 100 : 0 }, campaigns: rows, events: touches, draftContent: content, hotLeads } });
  } catch (err) { next(err); }
});

router.get("/campaigns", async (_req, res, next) => { try { res.json({ data: await prisma.marketingCampaign.findMany({ include: { _count: { select: { touches: true, content: true } } }, orderBy: { updatedAt: "desc" } }) }); } catch (err) { next(err); } });
router.post("/campaigns", validate(campaignSchema), async (req, res, next) => {
  try { const row = await prisma.marketingCampaign.create({ data: { ...req.body, startAt: date(req.body.startAt), endAt: date(req.body.endAt) } }); await audit(req.user!.id, "campaign_created", "marketing_campaign", row.id); res.status(201).json({ data: row }); } catch (err) { next(err); }
});
router.put("/campaigns/:id", validate(campaignSchema.partial()), async (req, res, next) => {
  try { const row = await prisma.marketingCampaign.update({ where: { id: req.params.id }, data: { ...req.body, ...(req.body.startAt !== undefined ? { startAt: date(req.body.startAt) } : {}), ...(req.body.endAt !== undefined ? { endAt: date(req.body.endAt) } : {}) } }); await audit(req.user!.id, "campaign_updated", "marketing_campaign", row.id); res.json({ data: row }); } catch (err) { next(err); }
});

const touchSchema = z.object({ campaignId: z.string().min(1), leadId: z.string().optional().nullable(), event: z.string().min(2), value: money.optional().nullable(), source: z.string().optional().nullable(), medium: z.string().optional().nullable(), content: z.string().optional().nullable(), term: z.string().optional().nullable(), landingUrl: z.string().optional().nullable() });
router.post("/touches", validate(touchSchema), async (req, res, next) => {
  try { const row = await prisma.marketingTouch.create({ data: req.body }); if (req.body.event === "CONVERSION" && req.body.value) await prisma.marketingCampaign.update({ where: { id: req.body.campaignId }, data: { revenue: { increment: req.body.value } } }); res.status(201).json({ data: row }); } catch (err) { next(err); }
});

router.get("/content", async (_req, res, next) => { try { res.json({ data: await prisma.marketingContent.findMany({ include: { campaign: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 500 }) }); } catch (err) { next(err); } });
const contentSchema = z.object({ campaignId: z.string().optional().nullable(), title: z.string().min(2), platform: z.nativeEnum(MarketingChannel), format: z.string().min(2), language: z.string().default("English"), body: z.string().min(2), callToAction: z.string().optional().nullable(), status: z.nativeEnum(ContentStatus).default(ContentStatus.DRAFT) });
router.post("/content", validate(contentSchema), async (req, res, next) => { try { const row = await prisma.marketingContent.create({ data: req.body }); res.status(201).json({ data: row }); } catch (err) { next(err); } });
router.put("/content/:id/status", validate(z.object({ status: z.nativeEnum(ContentStatus) })), async (req, res, next) => { try { const row = await prisma.marketingContent.update({ where: { id: req.params.id }, data: { status: req.body.status, ...(req.body.status === "PUBLISHED" ? { publishedAt: new Date() } : {}) } }); res.json({ data: row }); } catch (err) { next(err); } });

const generateSchema = z.object({ campaignId: z.string().optional().nullable(), platform: z.nativeEnum(MarketingChannel), format: z.string().min(2), language: z.string().default("English"), topic: z.string().min(3), audience: z.string().optional(), tone: z.string().default("professional and persuasive"), callToAction: z.string().optional() });
router.post("/ai/generate-content", validate(generateSchema), async (req, res, next) => {
  try {
    const campaign = req.body.campaignId ? await prisma.marketingCampaign.findUnique({ where: { id: req.body.campaignId } }) : null;
    const prompt = `Create a ${req.body.format} for ${req.body.platform} in ${req.body.language}. Topic: ${req.body.topic}. Audience: ${req.body.audience || campaign?.audience || "property buyers and investors"}. Tone: ${req.body.tone}. CTA: ${req.body.callToAction || "Contact us for details"}. ${campaign ? `Campaign objective: ${campaign.objective || campaign.name}.` : ""} Return only the publish-ready content. Do not invent prices, approvals, returns, or availability.`;
    const ai = await askAI([{ role: "system", content: "You are a compliance-aware real estate marketing strategist for an Indian agency. Produce clear, credible, conversion-focused copy and never make unsupported guarantees." }, { role: "user", content: prompt }]);
    const title = `${req.body.platform} ${req.body.format}: ${req.body.topic}`.slice(0, 150);
    const row = await prisma.marketingContent.create({ data: { campaignId: req.body.campaignId || null, title, platform: req.body.platform, format: req.body.format, language: req.body.language, body: ai.text, callToAction: req.body.callToAction || null, generatedByAi: true } });
    await prisma.aiUsageLog.create({ data: { userId: req.user!.id, feature: "marketing-content", model: ai.model, promptTokens: ai.usage.promptTokens, completionTokens: ai.usage.completionTokens, totalTokens: ai.usage.totalTokens, estimatedCostUsd: ai.usage.estimatedCostUsd } });
    res.json({ data: row });
  } catch (err) { next(err); }
});

function parseJson(text: string) {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error("AI did not return structured scoring data");
  return JSON.parse(match[0]) as { score: number; temperature: string; conversionProbability: number; nextBestAction: string; reasons: string[]; risks: string[] };
}
router.post("/ai/score-lead/:leadId", async (req, res, next) => {
  try {
    const lead = await prisma.lead.findUnique({ where: { id: req.params.leadId }, include: { activities: { orderBy: { createdAt: "desc" }, take: 15 }, notes: { orderBy: { createdAt: "desc" }, take: 5 }, matches: { take: 10 } } });
    if (!lead) throw notFound("Lead");
    const context = { source: lead.source, status: lead.status, stage: lead.stage, priority: lead.priority, budgetMin: lead.budgetMin, budgetMax: lead.budgetMax, propertyType: lead.propertyType, preferredArea: lead.preferredArea, followUpAt: lead.followUpAt, createdAt: lead.createdAt, recentActivity: lead.activities.map((a) => ({ type: a.type, createdAt: a.createdAt })), noteCount: lead.notes.length, propertyMatches: lead.matches.length };
    const ai = await askAI([{ role: "system", content: "You score real estate leads using only supplied CRM evidence. Return strict JSON with score 0-100, temperature HOT/WARM/COLD, conversionProbability 0-100, nextBestAction, reasons array, and risks array. Do not infer protected traits." }, { role: "user", content: JSON.stringify(context) }]);
    const parsed = parseJson(ai.text); const score = Math.max(0, Math.min(100, Math.round(parsed.score))); const probability = Math.max(0, Math.min(100, Math.round(parsed.conversionProbability)));
    const row = await prisma.leadAiInsight.upsert({ where: { leadId: lead.id }, update: { score, temperature: parsed.temperature, conversionProbability: probability, nextBestAction: parsed.nextBestAction, reasons: parsed.reasons || [], risks: parsed.risks || [], model: ai.model, scoredAt: new Date() }, create: { leadId: lead.id, score, temperature: parsed.temperature, conversionProbability: probability, nextBestAction: parsed.nextBestAction, reasons: parsed.reasons || [], risks: parsed.risks || [], model: ai.model } });
    await prisma.aiUsageLog.create({ data: { userId: req.user!.id, feature: "lead-scoring", model: ai.model, promptTokens: ai.usage.promptTokens, completionTokens: ai.usage.completionTokens, totalTokens: ai.usage.totalTokens, estimatedCostUsd: ai.usage.estimatedCostUsd } });
    res.json({ data: row });
  } catch (err) { next(err); }
});

export default router;
