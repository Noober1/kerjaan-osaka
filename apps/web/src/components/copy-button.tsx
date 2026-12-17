"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("fail"); // clipboard needs https/localhost; user can still select the textarea
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }
  return (
    <Button type="button" variant="outline" size="sm" onClick={copy}>
      {state === "ok" ? <Check /> : <Copy />}
      {state === "ok" ? "Tersalin" : state === "fail" ? "Gagal, salin manual" : "Salin"}
    </Button>
  );
}
