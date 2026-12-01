CREATE TYPE "DealStatus" AS ENUM ('DRAFT','OFFER','NEGOTIATION','TOKEN_PAID','AGREEMENT','LOAN_PROCESSING','REGISTRATION_SCHEDULED','COMPLETED','CANCELLED');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING','PARTIAL','PAID','OVERDUE','CANCELLED');
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING','APPROVED','PAID','CANCELLED');
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING','VERIFIED','REJECTED','EXPIRED');

CREATE TABLE "Branch" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "code" TEXT NOT NULL,
  "phone" TEXT, "email" TEXT, "address" TEXT, "city" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PropertyOwner" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "phone" TEXT NOT NULL,
  "whatsapp" TEXT, "email" TEXT, "address" TEXT,
  "kycStatus" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
  "brokeragePercent" DECIMAL(5,2), "agreementType" TEXT,
  "agreementExpiresAt" TIMESTAMP(3), "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PropertyOwner_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Deal" (
  "id" TEXT NOT NULL, "reference" TEXT NOT NULL,
  "status" "DealStatus" NOT NULL DEFAULT 'DRAFT',
  "leadId" TEXT NOT NULL, "propertyId" TEXT NOT NULL, "agentId" TEXT NOT NULL,
  "branchId" TEXT, "agreedValue" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR', "brokerageAmount" DECIMAL(14,2),
  "tokenAmount" DECIMAL(14,2), "expectedCloseAt" TIMESTAMP(3),
  "registrationAt" TIMESTAMP(3), "lostReason" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Deal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "DealPayment" (
  "id" TEXT NOT NULL, "dealId" TEXT NOT NULL, "label" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL, "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING', "dueAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3), "reference" TEXT, "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DealPayment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgentCommission" (
  "id" TEXT NOT NULL, "dealId" TEXT NOT NULL, "agentId" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
  "approvedAt" TIMESTAMP(3), "paidAt" TIMESTAMP(3), "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AgentCommission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgentTarget" (
  "id" TEXT NOT NULL, "agentId" TEXT NOT NULL, "month" TIMESTAMP(3) NOT NULL,
  "leadTarget" INTEGER NOT NULL DEFAULT 0, "visitTarget" INTEGER NOT NULL DEFAULT 0,
  "dealTarget" INTEGER NOT NULL DEFAULT 0, "revenueTarget" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AgentTarget_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AgencyDocument" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "type" TEXT NOT NULL, "url" TEXT,
  "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING', "expiresAt" TIMESTAMP(3),
  "ownerId" TEXT, "dealId" TEXT, "verifiedById" TEXT, "verifiedAt" TIMESTAMP(3),
  "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AgencyDocument_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "User" ADD COLUMN "branchId" TEXT;
ALTER TABLE "Lead" ADD COLUMN "branchId" TEXT;
ALTER TABLE "Property" ADD COLUMN "ownerId" TEXT;
ALTER TABLE "Property" ADD COLUMN "branchId" TEXT;

CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");
CREATE UNIQUE INDEX "Deal_reference_key" ON "Deal"("reference");
CREATE UNIQUE INDEX "AgentCommission_dealId_agentId_key" ON "AgentCommission"("dealId","agentId");
CREATE UNIQUE INDEX "AgentTarget_agentId_month_key" ON "AgentTarget"("agentId","month");
CREATE INDEX "User_branchId_idx" ON "User"("branchId");
CREATE INDEX "Lead_branchId_idx" ON "Lead"("branchId");
CREATE INDEX "Property_ownerId_idx" ON "Property"("ownerId");
CREATE INDEX "Property_branchId_idx" ON "Property"("branchId");
CREATE INDEX "PropertyOwner_phone_idx" ON "PropertyOwner"("phone");
CREATE INDEX "PropertyOwner_agreementExpiresAt_idx" ON "PropertyOwner"("agreementExpiresAt");
CREATE INDEX "Deal_status_idx" ON "Deal"("status");
CREATE INDEX "Deal_leadId_idx" ON "Deal"("leadId");
CREATE INDEX "Deal_propertyId_idx" ON "Deal"("propertyId");
CREATE INDEX "Deal_agentId_idx" ON "Deal"("agentId");
CREATE INDEX "Deal_branchId_idx" ON "Deal"("branchId");
CREATE INDEX "Deal_expectedCloseAt_idx" ON "Deal"("expectedCloseAt");
CREATE INDEX "DealPayment_dealId_idx" ON "DealPayment"("dealId");
CREATE INDEX "DealPayment_status_dueAt_idx" ON "DealPayment"("status","dueAt");
CREATE INDEX "AgentCommission_agentId_status_idx" ON "AgentCommission"("agentId","status");
CREATE INDEX "AgentTarget_month_idx" ON "AgentTarget"("month");
CREATE INDEX "AgencyDocument_ownerId_idx" ON "AgencyDocument"("ownerId");
CREATE INDEX "AgencyDocument_dealId_idx" ON "AgencyDocument"("dealId");
CREATE INDEX "AgencyDocument_status_expiresAt_idx" ON "AgencyDocument"("status","expiresAt");

ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "PropertyOwner"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Property" ADD CONSTRAINT "Property_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "DealPayment" ADD CONSTRAINT "DealPayment_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AgentTarget" ADD CONSTRAINT "AgentTarget_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgencyDocument" ADD CONSTRAINT "AgencyDocument_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "PropertyOwner"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgencyDocument" ADD CONSTRAINT "AgencyDocument_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AgencyDocument" ADD CONSTRAINT "AgencyDocument_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
