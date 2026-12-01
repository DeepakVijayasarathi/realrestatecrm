CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT','ACTIVE','PAUSED','COMPLETED','ARCHIVED');
CREATE TYPE "MarketingChannel" AS ENUM ('FACEBOOK','INSTAGRAM','GOOGLE_ADS','WHATSAPP','EMAIL','YOUTUBE','WEBSITE','PORTAL','OFFLINE','REFERRAL','OTHER');
CREATE TYPE "ContentStatus" AS ENUM ('DRAFT','APPROVED','PUBLISHED','ARCHIVED');

CREATE TABLE "MarketingCampaign" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "channel" "MarketingChannel" NOT NULL,
  "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT', "objective" TEXT, "audience" TEXT,
  "budget" DECIMAL(14,2) NOT NULL DEFAULT 0, "spend" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "revenue" DECIMAL(14,2) NOT NULL DEFAULT 0, "startAt" TIMESTAMP(3), "endAt" TIMESTAMP(3),
  "utmSource" TEXT, "utmMedium" TEXT, "utmCampaign" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MarketingCampaign_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MarketingTouch" (
  "id" TEXT NOT NULL, "campaignId" TEXT NOT NULL, "leadId" TEXT, "event" TEXT NOT NULL,
  "value" DECIMAL(14,2), "source" TEXT, "medium" TEXT, "content" TEXT, "term" TEXT,
  "landingUrl" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MarketingTouch_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "MarketingContent" (
  "id" TEXT NOT NULL, "campaignId" TEXT, "title" TEXT NOT NULL,
  "platform" "MarketingChannel" NOT NULL, "format" TEXT NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'English', "body" TEXT NOT NULL, "callToAction" TEXT,
  "status" "ContentStatus" NOT NULL DEFAULT 'DRAFT', "generatedByAi" BOOLEAN NOT NULL DEFAULT false,
  "publishedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "MarketingContent_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LeadAiInsight" (
  "id" TEXT NOT NULL, "leadId" TEXT NOT NULL, "score" INTEGER NOT NULL,
  "temperature" TEXT NOT NULL, "conversionProbability" INTEGER NOT NULL,
  "nextBestAction" TEXT NOT NULL, "reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "risks" TEXT[] DEFAULT ARRAY[]::TEXT[], "model" TEXT NOT NULL,
  "scoredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LeadAiInsight_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "MarketingCampaign_status_idx" ON "MarketingCampaign"("status");
CREATE INDEX "MarketingCampaign_channel_idx" ON "MarketingCampaign"("channel");
CREATE INDEX "MarketingCampaign_startAt_endAt_idx" ON "MarketingCampaign"("startAt","endAt");
CREATE INDEX "MarketingTouch_campaignId_createdAt_idx" ON "MarketingTouch"("campaignId","createdAt");
CREATE INDEX "MarketingTouch_leadId_idx" ON "MarketingTouch"("leadId");
CREATE INDEX "MarketingTouch_event_idx" ON "MarketingTouch"("event");
CREATE INDEX "MarketingContent_campaignId_idx" ON "MarketingContent"("campaignId");
CREATE INDEX "MarketingContent_status_idx" ON "MarketingContent"("status");
CREATE UNIQUE INDEX "LeadAiInsight_leadId_key" ON "LeadAiInsight"("leadId");
CREATE INDEX "LeadAiInsight_score_idx" ON "LeadAiInsight"("score");
CREATE INDEX "LeadAiInsight_temperature_idx" ON "LeadAiInsight"("temperature");
ALTER TABLE "MarketingTouch" ADD CONSTRAINT "MarketingTouch_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketingTouch" ADD CONSTRAINT "MarketingTouch_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MarketingContent" ADD CONSTRAINT "MarketingContent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadAiInsight" ADD CONSTRAINT "LeadAiInsight_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE CASCADE ON UPDATE CASCADE;
