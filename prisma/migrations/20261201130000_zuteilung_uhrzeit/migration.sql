-- Zuteilung nach Uhrzeit (Ole, 01.12.2026): Regeln je Team-Mitglied, additiv
-- CreateTable
CREATE TABLE "LeadZuteilungsRegel" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "vonMin" INTEGER NOT NULL,
    "bisMin" INTEGER NOT NULL,
    "wochentage" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadZuteilungsRegel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadZuteilungsRegel_customerId_idx" ON "LeadZuteilungsRegel"("customerId");

-- AddForeignKey
ALTER TABLE "LeadZuteilungsRegel" ADD CONSTRAINT "LeadZuteilungsRegel_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadZuteilungsRegel" ADD CONSTRAINT "LeadZuteilungsRegel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

