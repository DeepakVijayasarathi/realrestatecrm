CREATE TYPE "TaskStatus" AS ENUM ('OPEN','IN_PROGRESS','COMPLETED','CANCELLED');
CREATE TYPE "TaskType" AS ENUM ('CALL','WHATSAPP','EMAIL','FOLLOW_UP','SITE_VISIT','DOCUMENT','PAYMENT','OTHER');
CREATE TYPE "OfferStatus" AS ENUM ('DRAFT','SUBMITTED','COUNTERED','ACCEPTED','REJECTED','EXPIRED','WITHDRAWN');

ALTER TABLE "LeadAiInsight" ADD COLUMN "objections" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "LeadAiInsight" ADD COLUMN "dealRisks" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "LeadAiInsight" ADD COLUMN "suggestedMessage" TEXT;
ALTER TABLE "LeadAiInsight" ADD COLUMN "conversationSummary" TEXT;

CREATE TABLE "LeadTask" (
  "id" TEXT NOT NULL, "leadId" TEXT NOT NULL, "assigneeId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL, "title" TEXT NOT NULL, "description" TEXT,
  "type" "TaskType" NOT NULL DEFAULT 'FOLLOW_UP', "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
  "priority" "Priority" NOT NULL DEFAULT 'MEDIUM', "dueAt" TIMESTAMP(3), "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LeadTask_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PropertyOffer" (
  "id" TEXT NOT NULL, "leadId" TEXT NOT NULL, "propertyId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL, "parentOfferId" TEXT, "version" INTEGER NOT NULL DEFAULT 1,
  "amount" DECIMAL(14,2) NOT NULL, "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "OfferStatus" NOT NULL DEFAULT 'DRAFT', "offeredBy" TEXT NOT NULL DEFAULT 'BUYER',
  "conditions" TEXT, "expiresAt" TIMESTAMP(3), "respondedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PropertyOffer_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LeadTask_assigneeId_status_dueAt_idx" ON "LeadTask"("assigneeId","status","dueAt");
CREATE INDEX "LeadTask_leadId_idx" ON "LeadTask"("leadId");
CREATE INDEX "LeadTask_status_dueAt_idx" ON "LeadTask"("status","dueAt");
CREATE INDEX "PropertyOffer_leadId_createdAt_idx" ON "PropertyOffer"("leadId","createdAt");
CREATE INDEX "PropertyOffer_propertyId_idx" ON "PropertyOffer"("propertyId");
CREATE INDEX "PropertyOffer_status_expiresAt_idx" ON "PropertyOffer"("status","expiresAt");
CREATE INDEX "PropertyOffer_parentOfferId_idx" ON "PropertyOffer"("parentOfferId");
ALTER TABLE "LeadTask" ADD CONSTRAINT "LeadTask_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeadTask" ADD CONSTRAINT "LeadTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadTask" ADD CONSTRAINT "LeadTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PropertyOffer" ADD CONSTRAINT "PropertyOffer_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PropertyOffer" ADD CONSTRAINT "PropertyOffer_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PropertyOffer" ADD CONSTRAINT "PropertyOffer_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
