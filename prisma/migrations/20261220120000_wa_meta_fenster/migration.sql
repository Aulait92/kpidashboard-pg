-- WhatsApp verbinden über das Meta-Fenster (Embedded Signup, Partner-Hosted über 360dialog). Nur additiv.
ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "waConnectFlow" TEXT;
ALTER TABLE "SetupSettings" ADD COLUMN IF NOT EXISTS "waConnectFlow" TEXT;
ALTER TABLE "WhatsAppAccount" ADD COLUMN IF NOT EXISTS "connectFlow" TEXT;
ALTER TABLE "WhatsAppAccount" ADD COLUMN IF NOT EXISTS "metaPhoneNumberId" TEXT;
