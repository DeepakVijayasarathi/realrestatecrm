ALTER TABLE "Property"
  ADD COLUMN "projectName" TEXT,
  ADD COLUMN "projectPhase" TEXT,
  ADD COLUMN "buildingName" TEXT,
  ADD COLUMN "unitNumber" TEXT,
  ADD COLUMN "floorLevel" TEXT,
  ADD COLUMN "facing" TEXT,
  ADD COLUMN "permittedUse" TEXT,
  ADD COLUMN "availableFrom" DATE,
  ADD COLUMN "handoverDate" DATE,
  ADD COLUMN "leaseExpiresAt" DATE,
  ADD COLUMN "securityDeposit" DECIMAL(14,2);
