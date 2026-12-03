CREATE TYPE "BookingApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'LEGACY');

ALTER TABLE "Deal"
ADD COLUMN "bookingApproval" "BookingApprovalStatus",
ADD COLUMN "bookingReviewedAt" TIMESTAMP(3);

UPDATE "Deal" AS deal
SET "bookingApproval" = CASE
  WHEN deal.status IN ('TOKEN_PAID', 'AGREEMENT', 'LOAN_PROCESSING', 'REGISTRATION_SCHEDULED', 'COMPLETED')
    THEN 'LEGACY'::"BookingApprovalStatus"
  ELSE 'PENDING'::"BookingApprovalStatus"
END
FROM "Property" AS property
WHERE deal."propertyId" = property.id AND property.type = 'APARTMENT';

ALTER TABLE "AgencyDocument"
ADD COLUMN "propertyId" TEXT,
ADD COLUMN "reference" TEXT;

CREATE INDEX "AgencyDocument_propertyId_idx" ON "AgencyDocument"("propertyId");

ALTER TABLE "AgencyDocument" ADD CONSTRAINT "AgencyDocument_propertyId_fkey"
FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
