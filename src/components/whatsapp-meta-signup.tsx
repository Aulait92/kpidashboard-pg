"use client";

// Knopf „Mit Facebook verbinden“: öffnet das Meta-Fenster (Embedded Signup v4) und schickt das Ergebnis an den Server
// (lib/whatsapp/meta-signup.ts). Das Facebook-SDK lädt nur hier, also nur auf der Seite mit diesem Knopf.

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, LifeBuoy, Loader2, MessageCircle, RotateCcw } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { ConnectPath } from "@/lib/whatsapp/connect-guide";
import { FEHLER_TEXT, istMetaOrigin, loginExtras, parseSessionInfo, type MetaFensterConfig, type MetaSignupFehler } from "@/lib/whatsapp/meta-signup-shared";
import { metaSignupAbbruchAction, metaSignupFertigAction, metaSignupStartAction, type MetaSignupAntwort } from "@/app/buyer/einrichtung/meta-signup-actions";

type FbLoginResponse = { authResponse?: { code?: string } | null; status?: string };
type FbSdk = {
  init: (o: { appId: string; autoLogAppEvents?: boolean; xfbml?: boolean; version: string }) => void;
  login: (cb: (r: FbLoginResponse) => void, o: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    FB?: FbSdk;
    fbAsyncInit?: () => void;
  }
}

let sdkPromise: Promise<FbSdk> | null = null;

/** SDK einmal laden und initialisieren (Fehler oder 15 Sekunden ohne SDK: blockiert, z. B. Firmennetz). */
function ladeSdk(cfg: MetaFensterConfig): Promise<FbSdk> {
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise<FbSdk>((resolve, reject) => {
    const fertig = () => {
      if (!window.FB) return reject(new Error("FB fehlt"));
      window.FB.init({ appId: cfg.appId, autoLogAppEvents: true, xfbml: false, version: cfg.graphVersion });
      resolve(window.FB);
    };
    if (window.FB) return fertig();
    window.fbAsyncInit = fertig;
    const s = document.createElement("script");
    s.id = "facebook-jssdk";
    s.src = "https://connect.facebook.net/de_DE/sdk.js";
    s.async = true;
    s.defer = true;
    s.crossOrigin = "anonymous";
    s.onerror = () => reject(new Error("SDK lädt nicht"));
    document.body.appendChild(s);
    setTimeout(() => reject(new Error("SDK Zeitüberschreitung")), 15_000);
  }).catch((e: unknown) => {
    sdkPromise = null;
    throw e;
  });
  return sdkPromise;
}

type Zustand = { art: "laden" } | { art: "bereit" } | { art: "fenster" } | { art: "verarbeiten" } | { art: "fehler"; fehler: MetaSignupFehler; meldung?: string | null };

const MAX_WARTEN_MS = 60_000;

export function WhatsAppMetaSignup({
  config,
  path,
  readOnly,
  helpHref,
  initialFehler = null,
}: {
  config: MetaFensterConfig;
  path: ConnectPath | null;
  readOnly: boolean;
  /** „Im Einrichtungstermin gemeinsam“ */
  helpHref: string;
  /** Fehler aus der URL (?wa=meta_…), z. B. nach Neuladen */
  initialFehler?: MetaSignupFehler | null;
}) {
  const router = useRouter();
  const [z, setZ] = useState<Zustand>(initialFehler ? { art: "fehler", fehler: initialFehler } : { art: "laden" });
  const sdk = useRef<FbSdk | null>(null);
  const sitzung = useRef<unknown>(null);

  useEffect(() => {
    let aktiv = true;
    ladeSdk(config)
      .then((fb) => {
        sdk.current = fb;
        if (aktiv) setZ((alt) => (alt.art === "laden" ? { art: "bereit" } : alt));
      })
      .catch(() => {
        if (aktiv) setZ((alt) => (alt.art === "laden" ? { art: "fehler", fehler: "blockiert" } : alt));
      });
    // Sitzungsdaten aus dem Fenster (WA_EMBEDDED_SIGNUP), nur von facebook.com
    const onMessage = (e: MessageEvent) => {
      if (!istMetaOrigin(e.origin)) return;
      if (parseSessionInfo(e.data)) sitzung.current = e.data;
    };
    window.addEventListener("message", onMessage);
    return () => {
      aktiv = false;
      window.removeEventListener("message", onMessage);
    };
  }, [config]);

  const zeigeFehler = useCallback((fehler: MetaSignupFehler, meldung?: string | null) => {
    setZ({ art: "fehler", fehler, meldung });
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("wa", `meta_${fehler}`);
      window.history.replaceState(null, "", u.toString());
    } catch {
      /* egal */
    }
  }, []);

  const auswerten = useCallback(
    async (r: FbLoginResponse) => {
      const code = r?.authResponse?.code ?? null;
      // Das message-Event kommt meist vor dem Callback, sonst kurz warten
      for (let i = 0; i < 10 && !sitzung.current; i++) await new Promise((ok) => setTimeout(ok, 200));
      setZ({ art: "verarbeiten" });
      const zeit = new Promise<MetaSignupAntwort>((ok) => setTimeout(() => ok({ status: "error", fehler: "zeitueberschreitung" }), MAX_WARTEN_MS));
      const antwort = await Promise.race([
        code ? metaSignupFertigAction({ code, session: sitzung.current, weg: path }) : metaSignupAbbruchAction({ session: sitzung.current }),
        zeit,
      ]).catch((): MetaSignupAntwort => ({ status: "error", fehler: "fehler" }));
      if (antwort.status === "error") return zeigeFehler(antwort.fehler, antwort.meldung);
      router.replace(`/buyer/einrichtung?wa=${antwort.status === "connected" ? "ok" : "pending"}#whatsapp`);
      router.refresh();
    },
    [path, router, zeigeFehler],
  );

  const starten = () => {
    const fb = sdk.current;
    if (!fb) {
      void metaSignupAbbruchAction({ blockiert: true });
      return zeigeFehler("blockiert");
    }
    sitzung.current = null;
    setZ({ art: "fenster" });
    // FB.login direkt im Klick aufrufen, sonst blockiert der Browser das Fenster. Callback darf nicht async sein.
    fb.login(
      (r) => {
        void auswerten(r);
      },
      { config_id: config.configId, response_type: "code", override_default_response_type: true, extras: loginExtras(path) },
    );
    void metaSignupStartAction(path);
  };

  const beschaeftigt = z.art === "fenster" || z.art === "verarbeiten";
  const fehler = z.art === "fehler" ? FEHLER_TEXT[z.fehler] : null;

  // Was nach dem Klick passiert (Ole, 19.12.2026: „besser erklären, was passiert, wenn man auf den blauen Button klickt“)
  const ablauf = [
    "Ein Fenster von Meta öffnet sich. Dort mit Ihrem Facebook-Login anmelden.",
    "Ihr Unternehmensportfolio (Business-Konto) auswählen und den Namen bestätigen, den Kunden in WhatsApp sehen.",
    path === "business"
      ? "Ihre Nummer eintragen und in der WhatsApp Business App auf dem Handy bestätigen."
      : "Ihre Nummer eintragen und mit dem Code per SMS oder Anruf bestätigen.",
    "Das Fenster schließt sich von selbst. Wir verbinden die Nummer, hier steht dann „Verbunden“.",
  ];
  return (
    <div className="space-y-3" data-wa-meta-signup={z.art}>
      {!beschaeftigt ? (
        <div data-wa-meta-ablauf>
          <p className="text-[15px] font-semibold">So läuft es nach dem Klick</p>
          <ol className="mt-2 space-y-2 text-[15px]">
            {ablauf.map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-xs font-semibold text-[color:var(--brand)] ring-1 ring-[color:var(--border-strong)]" aria-hidden>
                  {i + 1}
                </span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-[color:var(--muted)]">Bitte das Fenster bis zum Ende durchgehen, sonst bricht Meta ab. Dauer etwa 5 Minuten.</p>
        </div>
      ) : null}
      {fehler && z.art === "fehler" ? (
        <div role="alert" className="rounded-[var(--radius-md)] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-wa-meta-fehler={z.fehler}>
          <p className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden /> {fehler.titel}
          </p>
          <p className="mt-1">{fehler.text}</p>
          {z.meldung ? <p className="mt-1 text-amber-800/80">Meldung von Meta: „{z.meldung}“</p> : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {!fehler || fehler.nochmal ? (
          <button
            type="button"
            onClick={starten}
            disabled={readOnly || beschaeftigt || z.art === "laden"}
            className={buttonClass("primary", "md", cn("justify-center", (readOnly || z.art === "laden") && "opacity-60"))}
            data-wa-meta-start
          >
            {beschaeftigt || z.art === "laden" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : fehler ? <RotateCcw className="h-4 w-4" aria-hidden /> : <MessageCircle className="h-4 w-4" aria-hidden />}
            {z.art === "fenster" ? "Fenster von Meta ist offen …" : z.art === "verarbeiten" ? "Nummer wird verbunden …" : fehler ? "Erneut versuchen" : "Mit Facebook verbinden"}
          </button>
        ) : null}
        <Link href={helpHref} className={buttonClass("secondary", "md", "h-auto min-h-10 justify-center gap-1.5 whitespace-normal py-2 text-center")} data-wa-meta-gemeinsam>
          <LifeBuoy className="h-4 w-4" aria-hidden /> Gemeinsam im Einrichtungstermin
        </Link>
      </div>
    </div>
  );
}
