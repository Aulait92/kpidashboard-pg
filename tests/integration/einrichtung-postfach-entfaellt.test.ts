// Postfach-Schritt entfällt für Allianz- und Signal-Iduna-Vertreter (Ole, 19.12.2026): nicht in der Checkliste, nicht
// im Fortschritt; Makler mit gleichem Namen behalten ihn.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { customerSetupProgress, loadOnboarding, onboardingChecklist } from "@/lib/onboarding";
import { ohnePostfachMerken } from "@/lib/mail/ohne-postfach";
import { mailFeaturesOffFor } from "@/lib/mail/postfach";
import { cleanupCustomer, makeBuyer, makeCustomer, requireTestDb } from "./db";

const ids: string[] = [];
async function kunde(extra: Record<string, unknown>) {
  const c = await makeCustomer({ plan: "software", ...extra });
  ids.push(c.id);
  await makeBuyer(c.id, "owner");
  await prisma.onboarding.create({ data: { customerId: c.id, package: "software" } });
  return c.id;
}
const schluessel = async (customerId: string) => onboardingChecklist((await loadOnboarding({ customerId }))!, null).map((i) => i.key);

describe("Einrichtung: Postfach entfällt für Konzernvertreter", () => {
  beforeAll(() => requireTestDb());
  afterAll(async () => {
    for (const id of ids) await cleanupCustomer(id);
  });

  it("Signal-Iduna-Vertreter (gewählte Gesellschaft): kein Postfach-Schritt, nicht im Fortschritt", async () => {
    const id = await kunde({ vermittlerTyp: "vertreter", tarifGesellschaften: ["signal-iduna"] });
    const keys = await schluessel(id);
    expect(keys).not.toContain("mailbox");
    expect(keys).toContain("calendar");
    const items = onboardingChecklist((await loadOnboarding({ customerId: id }))!, null);
    expect(customerSetupProgress(items, { appDone: false, provisionDone: false }).steps.map((s) => s.key)).not.toContain("mailbox");
  });

  it("Allianz-Vertreter (Name): kein Postfach-Schritt; E-Mail-Funktionen bleiben unverändert", async () => {
    const id = await kunde({ vermittlerTyp: "vertreter", name: `Allianz Agentur Test ${Date.now()}` });
    expect(await schluessel(id)).not.toContain("mailbox");
    expect((await prisma.customer.findUnique({ where: { id }, select: { mailFeaturesOff: true } }))?.mailFeaturesOff).toBe(false);
  });

  it("ohne Postfach (Fehler, „Etwas anderes“): Schritt erledigt, E-Mail-Funktionen bleiben an", async () => {
    const id = await kunde({ vermittlerTyp: "makler" });
    const item = async () => onboardingChecklist((await loadOnboarding({ customerId: id }))!, null).find((i) => i.key === "mailbox");
    expect(await item()).toMatchObject({ done: false });
    await prisma.onboarding.update({ where: { customerId: id }, data: { stepSkips: { calendar: { at: "2026-12-19", reason: "gesellschaft" } } } });
    await ohnePostfachMerken(id);
    expect(await item()).toMatchObject({ done: true });
    expect(await mailFeaturesOffFor(id)).toBe(false);
    const ob = await loadOnboarding({ customerId: id });
    expect(ob!.stepSkips).toMatchObject({ calendar: { reason: "gesellschaft" }, mailbox: { reason: "ohne_postfach" } });
  });

  it("Makler und andere Vertreter behalten den Schritt", async () => {
    expect(await schluessel(await kunde({ vermittlerTyp: "makler", name: `Allianz Makler Test ${Date.now()}` }))).toContain("mailbox");
    expect(await schluessel(await kunde({ vermittlerTyp: "vertreter", tarifGesellschaften: ["axa"] }))).toContain("mailbox");
  });
});
