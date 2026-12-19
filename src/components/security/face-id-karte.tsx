"use client";

// Anmeldung & Sicherheit: Face ID in der App an/aus (components/app-sperre.tsx, lib/native-bridge.ts).
// Nur in der App mit eingerichtetem Face ID/Touch ID sichtbar; im Browser rendert die Karte nichts.
// Gleicher Schalter wie die übrigen Einstellungs-Zeilen (next-step-reminder-toggle.tsx).

import { useEffect, useState, useId } from "react";
import { ScanFace } from "lucide-react";
import { Card, CardHeader } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { biometrie, faceIdAn, faceIdBeenden, faceIdEinrichten, isNativeApp } from "@/lib/native-bridge";
import { Switch } from "@/components/ui/switch";

export function FaceIdKarte({ disabled = false }: { disabled?: boolean }) {
  const toast = useToast();
  const [name, setName] = useState<string | null>(null);
  const schalterId = useId();
  const [on, setOn] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!isNativeApp()) return;
    let aktiv = true;
    void biometrie().then((b) => {
      if (!aktiv || !b.verfuegbar) return;
      setName(b.name);
      setOn(faceIdAn());
    });
    return () => {
      aktiv = false;
    };
  }, []);

  if (!name) return null;

  const toggle = async () => {
    if (pending) return;
    if (on) {
      faceIdBeenden({ abgewaehlt: true });
      setOn(false);
      toast.show({ message: `${name} aus` });
      return;
    }
    setPending(true);
    const ok = await faceIdEinrichten();
    setPending(false);
    setOn(ok);
    toast.show(ok ? { message: `${name} an` } : { message: `${name} ließ sich nicht einrichten. Bitte in den iPhone-Einstellungen für performancegrowth erlauben.`, tone: "error" });
  };

  return (
    <Card>
      <CardHeader title={name} icon={ScanFace} />
      <div className="flex min-h-[64px] items-center gap-4 px-5 py-3">
        <label htmlFor={schalterId} className="min-w-0 flex-1 cursor-pointer">
          <span className="block font-medium">App mit {name} entsperren</span>
          <span className="block text-sm text-[color:var(--muted)]">Sie bleiben angemeldet und brauchen beim Öffnen kein Passwort.</span>
        </label>
        <Switch
          checked={on}
          id={schalterId}
          aria-label={`App mit ${name} entsperren`}
          disabled={pending || disabled}
          onClick={() => void toggle()}
        />
      </div>
    </Card>
  );
}
