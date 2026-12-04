-- Ole, 04.12.2026 (Kundenfall CL Capital Living): Maklervollmacht per WhatsApp nicht zugestellt (Status-Webhook „failed“).
ALTER TABLE "Maklervollmacht" ADD COLUMN IF NOT EXISTS "waFehlerAt" TIMESTAMP(3);
ALTER TABLE "Maklervollmacht" ADD COLUMN IF NOT EXISTS "waFehlerCode" INTEGER;
