"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Submit button for the sync form: disabled while pending, with elapsed time and k/N progress polled from /api/sync-progress. */
export function SyncButton({ total }: { total: number }) {
  const { pending } = useFormStatus();
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(0);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const start = Date.now();
    let baseline: number | null = null;
    let alive = true;
    /* eslint-disable react-hooks/set-state-in-effect -- reset per-run counters when a new sync starts (pending flips true) */
    setElapsed(0);
    setDone(0);
    setUnavailable(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    // baseline is taken right after click; the first snapshot lands ~15s later
    fetch("/api/sync-progress")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((j) => {
        if (typeof j.maxId !== "number") throw new Error("maxId bukan angka");
        baseline = j.maxId;
      })
      .catch((e) => {
        console.warn("sync-progress baseline gagal", e);
        if (alive) setUnavailable(true);
      });
    const timer = setInterval(async () => {
      setElapsed(Math.floor((Date.now() - start) / 1000));
      if (baseline === null) return;
      try {
        const r = await fetch(`/api/sync-progress?after=${baseline}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        if (alive && typeof j.count === "number") setDone(Math.min(j.count, total));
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
