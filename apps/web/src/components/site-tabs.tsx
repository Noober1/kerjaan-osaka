"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const KEY = "osaka.tab";

/**
 * All panels stay mounted (forceMount) so the surrounding GET form submits inputs of every site.
 * Active tab is kept in ?tab= (also submitted by Hitung through the hidden input) and sessionStorage (survives action redirects).
 */
export function SiteTabs({ initial, tabs }: { initial: string; tabs: { id: string; label: string; content: ReactNode }[] }) {
  const [active, setActive] = useState(initial);
  useEffect(() => {
    const url = new URL(location.href);
    const wanted = url.searchParams.get("tab") ?? sessionStorage.getItem(KEY);
    if (wanted && tabs.some((t) => t.id === wanted)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- URL/sessionStorage exist only after mount (SSR-safe), so state cannot be derived during render
      if (wanted !== active) setActive(wanted);
      // actions redirect using the Referer's ?tab=, so the address bar must carry it
      if (url.searchParams.get("tab") !== wanted) {
        url.searchParams.set("tab", wanted);
        history.replaceState(null, "", url);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only: reads URL/sessionStorage once; deps (active, tabs) would re-run and fight user tab changes
  }, []);
  function change(v: string) {
    setActive(v);
    sessionStorage.setItem(KEY, v);
    const url = new URL(location.href);
    url.searchParams.set("tab", v);
    history.replaceState(null, "", url);
  }
  // Mirror typed stock/bag values into the URL so the server redirect helper (data PR) can read them from the Referer.
  function mirror(e: React.FormEvent<HTMLDivElement>) {
    const el = e.target as HTMLInputElement;
    if (!/^(stock|bag)\./.test(el.name ?? "")) return;
    const url = new URL(location.href);
    if (el.value === "") url.searchParams.delete(el.name);
    else url.searchParams.set(el.name, el.value);
    history.replaceState(null, "", url);
  }
  return (
    <div onInput={mirror}>
    <Tabs value={active} onValueChange={change}>
      <input type="hidden" name="tab" value={active} />
      <TabsList className="mb-3">
        {tabs.map((t) => <TabsTrigger key={t.id} value={t.id} className="capitalize">{t.label}</TabsTrigger>)}
      </TabsList>
      {tabs.map((t) => (
        <TabsContent key={t.id} value={t.id} forceMount className="data-[state=inactive]:hidden">{t.content}</TabsContent>
      ))}
    </Tabs>
    </div>
  );
}
