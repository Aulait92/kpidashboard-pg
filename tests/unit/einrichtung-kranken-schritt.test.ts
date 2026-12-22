// Kranken, BU und Leben (Ole, 22.12.2026): kein Einrichtungsschritt mehr, Zustimmung im Moment der ersten Police
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const st = vi.hoisted(() => ({
  customer: null as Record<string, unknown> | null,
  updates: [] as unknown[],
  pushes: [] as { userId: string; payload: { title: string; body: string; url?: string } }[],
  audit: [] as unknown[],
  users: [{ id: "u-inhaber" }],
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    customer: {
      findUnique: async () => st.customer,
      updateMany: async (a: { where: { policenGesundheitWartetAt?: null }; data: Record<string, unknown> }) => {
        st.updates.push({ op: "updateMany", ...a });
        if (st.customer?.policenGesundheitWartetAt) return { count: 0 };
        Object.assign(st.customer ?? {}, a.data);
        return { count: 1 };
      },
      update: async (a: { data: Record<string, unknown> }) => {
        st.updates.push({ op: "update", ...a });
        Object.assign(st.customer ?? {}, a.data);
        return st.customer;
      },
    },
    lead: { findUnique: async () => ({ name: "Anna Muster" }) },
    user: { findMany: async (a: unknown) => (st.updates.push({ op: "user.findMany", a }), st.users) },
    policenNachweis: { create: async () => ({}) },
    erstinformation: { findUnique: async () => null },
  },
}));
vi.mock("@/lib/push", () => ({ sendToUser: async (userId: string, payload: { title: string; body: string }) => void st.pushes.push({ userId, payload }) }));
vi.mock("@/lib/audit", () => ({ audit: async (...a: unknown[]) => void st.audit.push(a) }));
vi.mock("@/lib/policen/verantwortlicher", () => ({ policenDatenschutzUrl: async () => "https://app.example/datenschutz/policen?k=x" }));

import { CUSTOMER_SETUP_KEYS, STEP_SKIP_KEYS } from "@/lib/onboarding";
import { SETUP_STEPS } from "@/lib/selbst-einrichtung";
import { SELBST_KEYS } from "@/lib/einrichtung-ablauf";
import { merkeWartendePolice, spaeterAvv, stimmeAvvZu } from "@/lib/policen/freischaltung";
import { AVV_POLICEN_VERSION } from "@/lib/policen/regeln";
import { decktGesundheit, EINWILLIGUNG_TEXT_VERSION, EINWILLIGUNG_TEXT_VERSION_SACH } from "@/lib/policen/bitte";
import { FLOW_TEXT_VERSION, FLOW_TEXT_VERSION_SACH } from "@/lib/policen/flow/texte";

const ohneFreigabe = () => ({ isTest: false, policenIntern: false, policenAvvZugestimmtAt: null, policenAvvVersion: null, policenDatenschutzUrl: null, policenGesundheitWartetAt: null, policenGesundheitWartetLeadId: null, name: "Agentur" });
const inhaber = { customerId: "c1", userId: "u-inhaber", preview: false, teamRole: "owner" };

beforeEach(() => {
  st.customer = ohneFreigabe();
  st.updates = [];
  st.pushes = [];
  st.audit = [];
  delete process.env.POLICEN_GESUNDHEIT_AUS;
});

describe("Einrichtung ohne Schritt Kranken, BU und Leben", () => {
  it("nicht in Zählung, Ablauf, Checkliste und Erinnerungen", () => {
    expect(CUSTOMER_SETUP_KEYS as readonly string[]).not.toContain("policenGesundheit");
    expect(STEP_SKIP_KEYS as readonly string[]).not.toContain("policenGesundheit");
    expect(SELBST_KEYS as readonly string[]).not.toContain("policenGesundheit");
    expect(SETUP_STEPS.map((s) => s.key as string)).not.toContain("policenGesundheit");
    expect(readFileSync("src/lib/onboarding.ts", "utf8")).not.toContain('key: "policenGesundheit"');
    expect(readFileSync("src/app/buyer/einrichtung/page.tsx", "utf8")).not.toContain("policenGesundheit");
  });
  it("Freigabe bleibt in den Einstellungen und kommt als Karte im Chat, Kontakt und auf Heute", () => {
    expect(readFileSync("src/app/buyer/einstellungen/page.tsx", "utf8")).toContain('ort="einstellungen"');
    expect(readFileSync("src/app/buyer/chats/page.tsx", "utf8")).toContain('ort="karte" leadId={active.lead.id} imChat');
    expect(readFileSync("src/app/buyer/kontakte/[id]/page.tsx", "utf8")).toContain('ort="karte" leadId={id}');
    expect(readFileSync("src/app/buyer/page.tsx", "utf8")).toContain('ort="karte"');
  });
});

describe("Just in time: erste Police mit Gesundheitsbezug", () => {
  it("merkt Lead und Zeitpunkt, Push nur an Inhaber, neutral und nur einmal", async () => {
    expect(await merkeWartendePolice({ customerId: "c1", leadId: "l1", conversationId: "k1" })).toBe(true);
    expect(st.customer?.policenGesundheitWartetLeadId).toBe("l1");
    expect(st.customer?.policenGesundheitWartetAt).toBeInstanceOf(Date);
    expect(st.pushes).toHaveLength(1);
    const p = st.pushes[0].payload;
    expect(p.url).toBe("/buyer/chats?c=k1");
    // A7: keine Sparte, keine Gesundheitsangaben im Push
    expect(`${p.title} ${p.body}`).not.toMatch(/kranken|bu\b|berufsunf|leben|gesundheit/i);
    expect(JSON.stringify(st.updates.find((u) => (u as { op: string }).op === "user.findMany"))).toContain("advisor");

    // zweite Police (anderer Lead): Karte zeigt auf den neuen Lead, kein zweiter Push
    expect(await merkeWartendePolice({ customerId: "c1", leadId: "l2", conversationId: "k2" })).toBe(false);
    expect(st.customer?.policenGesundheitWartetLeadId).toBe("l2");
    expect(st.pushes).toHaveLength(1);
  });

  it("nichts, wenn schon freigegeben oder Notschalter an", async () => {
    st.customer = { ...ohneFreigabe(), policenAvvZugestimmtAt: new Date(), policenAvvVersion: AVV_POLICEN_VERSION, policenDatenschutzUrl: "https://x.de/ds" };
    expect(await merkeWartendePolice({ customerId: "c1", leadId: "l1", conversationId: null })).toBe(false);
    st.customer = ohneFreigabe();
    process.env.POLICEN_GESUNDHEIT_AUS = "1";
    expect(await merkeWartendePolice({ customerId: "c1", leadId: "l1", conversationId: null })).toBe(false);
    expect(st.pushes).toHaveLength(0);
  });

  it("Zustimmen schaltet frei wie bisher und löscht den Merker; „Nicht jetzt“ blendet bis zur nächsten Police aus", async () => {
    await merkeWartendePolice({ customerId: "c1", leadId: "l1", conversationId: "k1" });
    expect(await stimmeAvvZu(inhaber)).toBe(true);
    expect(st.customer).toMatchObject({ policenAvvVersion: AVV_POLICEN_VERSION, policenGesundheitWartetAt: null, policenGesundheitWartetLeadId: null });

    st.customer = ohneFreigabe();
    await merkeWartendePolice({ customerId: "c1", leadId: "l1", conversationId: "k1" });
    expect(await spaeterAvv(inhaber)).toBe(true);
    expect(st.customer).toMatchObject({ policenGesundheitWartetAt: null, policenGesundheitWartetLeadId: null });
    // Berater (kein Inhaber) kann nicht zustimmen
    expect(await stimmeAvvZu({ ...inhaber, teamRole: "advisor" })).toBe(false);
  });
});

describe("Einwilligung des Leads deckt Gesundheitsangaben nur in der g-Fassung", () => {
  it("g ja, s und Altbestand nein", () => {
    expect(decktGesundheit(EINWILLIGUNG_TEXT_VERSION)).toBe(true);
    expect(decktGesundheit(FLOW_TEXT_VERSION)).toBe(true);
    expect(decktGesundheit("2026-11-18.g1")).toBe(true);
    expect(decktGesundheit(EINWILLIGUNG_TEXT_VERSION_SACH)).toBe(false);
    expect(decktGesundheit(FLOW_TEXT_VERSION_SACH)).toBe(false);
    expect(decktGesundheit(null)).toBe(false);
  });
  it("Eingang: ohne Freigabe verworfen und gemerkt, mit Sach-Einwilligung verworfen", () => {
    const src = readFileSync("src/lib/policen/server.ts", "utf8");
    expect(src).toMatch(/gesundheit_nicht_freigegeben[\s\S]{0,300}mediaWeg[\s\S]{0,200}gesundheitAusText[\s\S]{0,300}wartendePolice\(chat, now\)/);
    expect(src).toContain("consent && !decktGesundheit(consent.textVersion)");
    expect(src).toContain("(!sp.gesundheitAn || !decktGesundheit(merker.textVersion))");
  });
});
