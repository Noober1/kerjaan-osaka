"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Submit button for the sync form: disabled while pending, with elapsed time and k/N per-day scrape progress polled from /api/sync-progress. */
export function SyncButton({ total }: { total: number }) {
  const { pending } = useFormStatus();
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(0);

  useEffect(() => {
    if (!pending) return;
    const start = Date.now();
    let alive = true;
    /* eslint-disable react-hooks/set-state-in-effect -- reset per-run counters when a new sync starts (pending flips true) */
    setElapsed(0);
    setDone(0);
    /* eslint-enable react-hooks/set-state-in-effect */
    const timer = setInterval(async () => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
      try {
        const r = await fetch("/api/sync-progress");
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        if (alive && typeof j.done === "number") setDone(Math.min(j.done, total));
      } catch (e) {
        console.warn("sync-progress poll gagal (coba lagi)", e); // transient; next tick retries
      }
    }, 1000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [pending, total]);

  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
        {pending ? `Sync berjalan… ${elapsed}s` : "Sync data"}
      </Button>
      {pending && (
        <div className="w-full min-w-56 space-y-1">
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-all" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </div>
          <p role="status" className="text-xs text-muted-foreground sm:text-right">{done}/{total} hari (±17 detik per hari, jangan tutup halaman)</p>
        </div>
      )}
    </div>
  );
}
