import type { EffectiveRow, IsoDate, OrderItem, Site, SyncRow } from "@osaka/linen";
import { LONG_WINDOW_DAYS, ORDER_ITEMS } from "@osaka/linen";
import { AlertTriangle, CheckCircle2, Trash2, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { SyncButton } from "@/components/sync-button";
import { SiteTabs } from "@/components/site-tabs";
import { ThemeToggle } from "@/components/theme-toggle";
import { CopyButton } from "@/components/copy-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { addHoliday, addUnassigned, deleteHoliday, deleteOverride, deleteUnassigned, saveBuffer, saveOverride, syncData } from "./actions";
import { loadData, loadHolidays } from "../lib/data";
import { BUFFER_SHARED } from "../lib/inputs";
import { SITES, VENDORS, type ManualEntry, buildOrder, latestSync, mergeUnassigned, overrideView, planOrder } from "../lib/pipeline";

export const dynamic = "force-dynamic";

type Params = Record<string, string | undefined>;

const todayJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const num = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : Number(v));
const fmtTime = (d: Date) => d.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });

type Tone = "error" | "warn" | "ok";
const TONE: Record<Tone, { cls: string; icon: ReactNode }> = {
  error: { cls: "border-red-300 bg-red-50 text-red-900 dark:border-red-500/50 dark:bg-red-950/60 dark:text-red-100", icon: <XCircle /> },
  warn: { cls: "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/50 dark:bg-amber-950/60 dark:text-amber-100", icon: <AlertTriangle /> },
  ok: { cls: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/50 dark:bg-emerald-950/60 dark:text-emerald-100", icon: <CheckCircle2 /> },
};

function Notice({ tone, title, children }: { tone: Tone; title?: string; children: ReactNode }) {
  return (
    <Alert className={TONE[tone].cls}>
      {TONE[tone].icon}
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription className="text-current/90">{children}</AlertDescription>
    </Alert>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={`grid gap-1.5 ${className ?? ""}`}>
      <Label className="flex-col items-stretch gap-1.5"><span className="text-xs text-muted-foreground">{label}</span>{children}</Label>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<Params> }) {
  const q = await searchParams;
  const orderDate: IsoDate = q.orderDate || todayJst();
  let data;
  let plan;
  let holidays;
  try {
    holidays = await loadHolidays();
    plan = planOrder(orderDate, holidays.byVendor);
    data = await loadData(plan.dates);
  } catch (e) {
    return (
      <main className="mx-auto max-w-6xl p-4 sm:p-6">
        <h1 className="mb-4 text-2xl font-semibold">Osaka control panel</h1>
        <Notice tone="error">{e instanceof Error ? e.message : String(e)}</Notice>
      </main>
    );
  }
  const hid = <input type="hidden" name="orderDate" value={orderDate} />;
  const syncTimes = SITES.map((s) => latestSync(data.snapshots, s).syncedAt).filter((d): d is Date => !!d);
  const lastSync = syncTimes.length ? new Date(Math.max(...syncTimes.map((d) => d.getTime()))) : undefined;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Osaka control panel</h1>
          <p className="text-sm text-muted-foreground">
            Sync terakhir: {lastSync ? fmtTime(lastSync) : "belum pernah"}
          </p>
        </div>
        <ThemeToggle />
        <form action={syncData} className="flex flex-col items-start gap-1 sm:items-end">
          {hid}
          <SyncButton total={plan.dates.length * SITES.length} />
          <span className="max-w-xs text-xs text-muted-foreground sm:text-right">
            Butuh Chrome login minpakuIN (hanya jalan di PC lokal). Sync {plan.dates[0]} s/d {plan.dates.at(-1)}.
          </span>
        </form>
      </header>

      {q.error && <Notice tone="error" title="Gagal">{q.error}</Notice>}
      {q.ok && <Notice tone="ok">{q.ok}</Notice>}

      <form method="get" className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle role="heading" aria-level={2}>Tanggal 発注</CardTitle>
            <CardDescription>Pilih tanggal pemesanan, lalu klik Hitung (juga setelah mengisi stok / kantong).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label="Tanggal pesan">
                <Input type="date" name="orderDate" defaultValue={orderDate} className="w-44" />
              </Field>
              <Button type="submit">Hitung</Button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {VENDORS.map((v) => {
                const w = plan.windows[v.name];
                return (
                  <div key={v.name} className="rounded-md border bg-muted/40 p-3 text-sm">
                    <div className="mb-1 font-medium">{v.name}</div>
                    <div className="text-muted-foreground">
                      納品 <b className="text-foreground">{w.delivery}</b>, berikutnya {w.nextDelivery}
                    </div>
                    <div className="text-muted-foreground">
                      stok {w.stockDays.length} hari + pesan {w.orderDays.length} hari
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        <SiteTabs
          initial={SITES.includes(q.tab as Site) ? q.tab! : SITES[0]}
          tabs={SITES.map((site) => ({ id: site, label: site, content: <SiteSection site={site} orderDate={orderDate} plan={plan} data={data} q={q} /> }))}
        />
      </form>

      {/* targets for the `form=` inputs of ManualFields (a <form> cannot nest in the GET form) */}
      {SITES.map((site) => <form key={site} id={`m-${site}`} action={addUnassigned} />)}
      {SITES.map((site) => <form key={site} id={`o-${site}`} action={saveOverride} />)}
      {SITES.flatMap((site) => [...VENDORS.map((v) => v.name), BUFFER_SHARED].map((scope) => <form key={`${site}-${scope}`} id={`b-${site}-${scope}`} action={saveBuffer} />))}
      {/* React drops a submitter's name/value when its formAction is a function, so delete ids travel in hidden inputs of their own forms */}
      {data.manual.map((m) => <DeleteForm key={m.id} id={`dm-${m.id}`} action={deleteUnassigned} rowId={m.id} orderDate={orderDate} />)}
      {Object.values(data.overrideIds).map((oid) => <DeleteForm key={oid} id={`do-${oid}`} action={deleteOverride} rowId={oid} orderDate={orderDate} />)}

      <Card>
        <CardHeader>
          <CardTitle role="heading" aria-level={2}>Hari libur vendor</CardTitle>
          <CardDescription>Tanggal tutup vendor, dipakai untuk menghitung jendela 納品.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {holidays.rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada hari libur.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {holidays.rows.map((h) => (
                <li key={h.vendor + h.date}>
                  <form action={deleteHoliday} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                    {hid}<input type="hidden" name="vendor" value={h.vendor} /><input type="hidden" name="date" value={h.date} />
                    <span><b>{h.vendor}</b> {h.date}</span>
                    <Button variant="ghost" size="icon" className="size-7 text-destructive" aria-label={`hapus libur ${h.vendor} ${h.date}`}>
                      <Trash2 />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          <form action={addHoliday} className="flex flex-wrap items-end gap-3">
            {hid}
            <Field label="Vendor">
              <select name="vendor" className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
                {VENDORS.map((v) => <option key={v.name}>{v.name}</option>)}
              </select>
            </Field>
            <Field label="Tanggal libur">
              <Input type="date" name="date" required className="w-44" />
            </Field>
            <Button variant="secondary">Tambah</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}

function DeleteForm({ id, action, rowId, orderDate }: { id: string; action: (f: FormData) => Promise<void>; rowId: number; orderDate: IsoDate }) {
  return (
    <form id={id} action={action}>
      <input type="hidden" name="id" value={rowId} />
      <input type="hidden" name="orderDate" value={orderDate} />
    </form>
  );
}

type Data = Awaited<ReturnType<typeof loadData>>;
type Plan = ReturnType<typeof planOrder>;

function SiteSection({ site, orderDate, plan, data, q }: { site: Site; orderDate: IsoDate; plan: Plan; data: Data; q: Params }) {
  const sync = latestSync(data.snapshots, site);
  const manual = data.manual.filter((m) => m.site === site);
  let merged;
  try {
    // manual entries are merged per date so a collision on one date does not affect others
    const byDate: Record<IsoDate, SyncRow[]> = {};
    const conflicts: ManualEntry[] = [];
    for (const d of Object.keys(sync.byDate)) {
      const r = mergeUnassigned(sync.byDate[d], manual.filter((m) => m.date === d));
      byDate[d] = r.rows;
      conflicts.push(...r.conflicts);
    }
    merged = { byDate, conflicts };
  } catch (e) {
    return (
      <Card>
        <CardHeader><CardTitle role="heading" aria-level={2} className="capitalize">{site}</CardTitle></CardHeader>
        <CardContent><Notice tone="error">{e instanceof Error ? e.message : String(e)}</Notice></CardContent>
      </Card>
    );
  }
  const latestSnaps = Object.keys(sync.byDate).map((d) =>
    data.snapshots.filter((s) => s.site === site && s.date === d).sort((a, b) => b.syncedAt.getTime() - a.syncedAt.getTime())[0],
  );
  const unassigned = latestSnaps.flatMap((s) => s.unassigned.map((u) => ({ date: s.date, u })));
  const duplicates = latestSnaps.flatMap((s) => s.duplicates.map((u) => ({ date: s.date, u })));
  const { diff } = sync;
  const hasDiff = diff.added.length > 0 || diff.removed.length > 0 || diff.changed.length > 0;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle role="heading" aria-level={2} className="text-xl capitalize">{site}</CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Sync: {sync.syncedAt ? fmtTime(sync.syncedAt) : "belum pernah"}</span>
            <Badge variant="outline" className="text-emerald-700 dark:text-emerald-400">+{diff.added.length}</Badge>
            <Badge variant="outline" className="text-red-700 dark:text-red-400">-{diff.removed.length}</Badge>
            <Badge variant="outline" className="text-amber-700 dark:text-amber-400">~{diff.changed.length}</Badge>
          </div>
        </div>
        <CardDescription>Diff vs sync sebelumnya.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {hasDiff && (
          <details className="rounded-md border p-3 text-sm">
            <summary className="cursor-pointer font-medium">Rincian diff</summary>
            <ul className="mt-2 space-y-0.5 font-mono text-xs">
              {diff.added.map((r) => <li key={"a" + r.date + r.room} className="text-emerald-700 dark:text-emerald-400">+ {r.date} {r.room} ({r.guests ?? "-"}/{r.nights ?? "-"})</li>)}
              {diff.removed.map((r) => <li key={"r" + r.date + r.room} className="text-red-700 dark:text-red-400">- {r.date} {r.room}</li>)}
              {diff.changed.map((c) => (
                <li key={"c" + c.after.date + c.after.room} className="text-amber-700 dark:text-amber-400">
                  ~ {c.after.date} {c.after.room}: {c.before.guests ?? "-"}/{c.before.nights ?? "-"} to {c.after.guests ?? "-"}/{c.after.nights ?? "-"}
                </li>
              ))}
            </ul>
          </details>
        )}

        {duplicates.length > 0 && (
          <Notice tone="warn" title="Entri ganda (hanya baris pertama dipakai)">
            {duplicates.map(({ date, u }) => `${date} ${u.kamar} ${u.tipe ?? ""} (${u.dewasa}+${u.anak})`).join("; ")}
          </Notice>
        )}
        {merged.conflicts.length > 0 && (
          <Notice tone="warn" title="Input manual bentrok dengan kamar di sync (sync dipakai)">
            {merged.conflicts.map((c) => `${c.date} ${c.room}`).join(", ")}
          </Notice>
        )}

        <div className="grid gap-6">
          {VENDORS.map((v) => (
            <VendorOrder key={v.name} site={site} vendor={v} plan={plan} data={data} merged={merged.byDate} q={q} />
          ))}
        </div>

        <details open={unassigned.length > 0} className="space-y-3 rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-semibold">Booking tanpa nomor kamar / input manual ({manual.length})</summary>
          <div className="mt-3 space-y-3">
          {unassigned.length > 0 && (
            <Notice tone="warn">
              {unassigned.map(({ date, u }) => `${date} ${u.tipe ?? "?"} (${u.dewasa}+${u.anak}, ${u.malamKe}/${u.malamTotal})`).join("; ")}. Isi manual di bawah.
            </Notice>
          )}
          {manual.length > 0 && (
            <ul className="divide-y rounded-md border text-sm">
              {manual.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span>
                    <b>{m.date}</b> {m.room} {m.type ?? ""} 計人数 {m.guests ?? "-"} 泊数 {m.nights ?? "-"}
                  </span>
                  <Button form={`dm-${m.id}`} variant="ghost" size="sm" className="text-destructive"><Trash2 /> hapus</Button>
                </li>
              ))}
            </ul>
          )}
          <ManualFields site={site} orderDate={orderDate} />
          </div>
        </details>
        <OverrideSection site={site} orderDate={orderDate} rows={overrideView(site, merged.byDate, data.overrides)} ids={data.overrideIds} edit={q.editO} />
        <BufferSection site={site} orderDate={orderDate} row={data.buffers.find((b) => b.site === site)} />
      </CardContent>
    </Card>
  );
}

function VendorOrder({ site, vendor: v, plan, data, merged, q }: { site: Site; vendor: (typeof VENDORS)[number]; plan: Plan; data: Data; merged: Record<IsoDate, SyncRow[]>; q: Params }) {
  const w = plan.windows[v.name];
  const items = ORDER_ITEMS[v.name];
  const stock: Partial<Record<OrderItem, number>> = {};
  for (const it of items) {
    const n = num(q[`stock.${site}.${it.item}`]);
    if (n !== undefined) stock[it.item] = n;
  }
  const bufRow = data.buffers.find((b) => b.site === site);
  let result;
  try {
    result = buildOrder({
      site,
      vendor: v,
      window: w,
      byDate: merged,
      overrides: data.overrides,
      stock,
      bufferPct: (bufRow?.pct ?? {}) as Partial<Record<OrderItem, number>>,
      longWindowMultiplier: bufRow?.longWindowMultiplier,
      bags: num(q[`bag.${site}.${v.name}`]),
    });
  } catch (e) {
    result = { ok: false as const, error: e instanceof Error ? e.message : String(e) };
  }
  return (
    <section className="min-w-0 space-y-3 rounded-lg border p-3 sm:p-4">
      <h3 className="text-base font-semibold">{v.name}</h3>
      {"error" in result ? (
        <Notice tone="error">{result.error}</Notice>
      ) : !result.ok ? (
        <Notice tone="warn">Data belum ada untuk: {result.missing.join(", ")}. Klik Sync data.</Notice>
      ) : (
        <>
          {result.usedCapacity > 0 && <Notice tone="warn">{result.usedCapacity} kamar pakai kapasitas ranjang (tanpa booking berikutnya).</Notice>}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Stok harus menutup</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Pesan menutup</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Total</TableHead>
                <TableHead className="text-right">Stok kamu</TableHead>
                <TableHead className="bg-primary/10 text-right text-primary">PESAN</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.lines.map((l, i) => (
                <TableRow key={l.item}>
                  <TableCell className="whitespace-normal font-medium">{items[i].excelName}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{l.stockNeed}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{l.orderNeed}</TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">{l.totalNeed}</TableCell>
                  <TableCell className="text-right">
                    <Input type="number" min="0" name={`stock.${site}.${l.item}`} aria-label={`Stok ${items[i].excelName} ${site}`} placeholder={`kosong = ${l.stockNeed}`} defaultValue={q[`stock.${site}.${l.item}`]} className="ml-auto h-8 w-32 text-right sm:w-40" />
                  </TableCell>
                  <TableCell className="bg-primary/10 text-right text-base font-bold tabular-nums text-primary">{l.order}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-medium">{result.form.at(-1)!.excelName}</TableCell>
                <TableCell colSpan={4} className="hidden text-right text-muted-foreground sm:table-cell">input manual</TableCell>
                                <TableCell className="text-right">
                  <Input type="number" min="0" name={`bag.${site}.${v.name}`} aria-label={`Kantong ${v.name} ${site}`} defaultValue={q[`bag.${site}.${v.name}`]} className="ml-auto h-8 w-32 text-right sm:w-40" />
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Siap salin (paste ke sel jumlah item pertama di sheet)</Label>
              <CopyButton text={result.tsv} />
            </div>
            <Textarea readOnly rows={result.form.length} value={result.tsv} aria-label={`${v.name} ${site} siap salin`} className="w-28 resize-none font-mono" />
          </div>
        </>
      )}
    </section>
  );
}

// Separate <form> elements cannot nest inside the GET form, so the fields use the `form` attribute + their own submit.
function ManualFields({ site, orderDate }: { site: Site; orderDate: IsoDate }) {
  const id = `m-${site}`;
  return (
    <div className="flex flex-wrap items-end gap-3">
      <input form={id} type="hidden" name="orderDate" value={orderDate} />
      <input form={id} type="hidden" name="site" value={site} />
      <Field label="Tanggal"><Input form={id} type="date" name="date" required className="w-40" /></Field>
      <Field label="Kamar"><Input form={id} name="room" placeholder="kamar 803" required className="w-32" /></Field>
      <Field label="Tipe (opsi)"><Input form={id} name="type" placeholder="tipe (opsi)" className="w-32" /></Field>
      <Field label="計人数"><Input form={id} type="number" min="0" name="guests" placeholder="計人数" className="w-24" /></Field>
      <Field label="泊数"><Input form={id} type="number" min="1" name="nights" placeholder="泊数" className="w-24" /></Field>
      <Button form={id} variant="secondary">Simpan</Button>
    </div>
  );
}

const val = (v: number | undefined) => (v === undefined ? "-" : v);

function OverrideSection({ site, orderDate, rows, ids, edit }: { site: Site; orderDate: IsoDate; rows: EffectiveRow[]; ids: Record<string, number>; edit?: string }) {
  const id = `o-${site}`;
  const key = (r: EffectiveRow) => `${r.site}|${r.date}|${r.room}`;
  const cur = rows.find((r) => key(r) === edit)?.override;
  return (
    <details open={!!edit} className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-semibold">Override manual ({rows.length})</summary>
      <div className="mt-3 space-y-3">
      {rows.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {rows.map((r) => (
            <li key={key(r)} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                <b>{r.date}</b> {r.room}: 計人数 {val(r.sync?.guests)} to <b>{val(r.guests)}</b>, 泊数 {val(r.sync?.nights)} to <b>{val(r.nights)}</b>
                {!r.cleaned && <Badge variant="destructive" className="ml-2">TIDAK dibersihkan</Badge>}
                {r.sync === null && <Badge variant="outline" className="ml-2">kamar tidak ada di sync</Badge>}
                {r.stale && (
                  <Badge variant="outline" className="ml-2 border-amber-400 text-amber-800 dark:border-amber-500/60 dark:text-amber-300">
                    sync berubah sejak dikoreksi (asli {val(r.override?.original?.guests)}/{val(r.override?.original?.nights)}), cek ulang
                  </Badge>
                )}
              </span>
              <span className="flex items-center gap-1">
                <Button asChild variant="outline" size="sm">
                  <a href={`/?${new URLSearchParams({ orderDate, editO: key(r) })}`}>ubah</a>
                </Button>
                <Button form={`do-${ids[key(r)]}`} variant="ghost" size="sm" className="text-destructive"><Trash2 /> hapus</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <input form={id} type="hidden" name="orderDate" value={orderDate} />
        <input form={id} type="hidden" name="site" value={site} />
        <Field label="Tanggal"><Input form={id} type="date" name="date" required defaultValue={cur?.date} className="w-40" /></Field>
        <Field label="Kamar"><Input form={id} name="room" placeholder="kamar 803" required defaultValue={cur?.room} className="w-32" /></Field>
        <Field label="計人数"><Input form={id} type="number" min="0" name="guests" placeholder="計人数" defaultValue={cur?.guests} className="w-24" /></Field>
        <Field label="泊数"><Input form={id} type="number" min="1" name="nights" placeholder="泊数" defaultValue={cur?.nights} className="w-24" /></Field>
        <Label className="h-9 gap-2 text-sm font-normal">
          <input form={id} type="checkbox" name="cleanedOff" defaultChecked={cur?.cleaned === false} className="size-4 accent-primary" /> batal bersihkan
        </Label>
        <Button form={id} variant="secondary">Simpan override</Button>
      </div>
      <p className="text-xs text-muted-foreground">Kosong = pakai nilai sync; simpan ulang untuk ubah.</p>
      </div>
    </details>
  );
}

function BufferSection({ site, orderDate, row }: { site: Site; orderDate: IsoDate; row?: { pct: Record<string, number>; longWindowMultiplier: number } }) {
  // one form per vendor + one "umum": saving one never overwrites the others (merged in saveBuffer)
  const hidden = (id: string, scope: string) => (
    <>
      <input form={id} type="hidden" name="orderDate" value={orderDate} />
      <input form={id} type="hidden" name="site" value={site} />
      <input form={id} type="hidden" name="vendor" value={scope} />
    </>
  );
  return (
    <details className="rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-semibold">Buffer {site}</summary>
      <div className="mt-3 space-y-4">
        {VENDORS.map((v) => {
          const id = `b-${site}-${v.name}`;
          return (
            <div key={v.name} className="space-y-3 rounded-md border bg-muted/30 p-3">
              <h4 className="text-sm font-semibold">{v.name}</h4>
              {hidden(id, v.name)}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {ORDER_ITEMS[v.name].map((s) => (
                  <Field key={s.item} label={`${s.excelName} %`}>
                    <Input form={id} type="number" min="0" step="any" name={`pct.${s.item}`} defaultValue={row?.pct[s.item]} />
                  </Field>
                ))}
              </div>
              <Button form={id} variant="secondary">Simpan buffer {v.name}</Button>
            </div>
          );
        })}
        <div className="space-y-3 rounded-md border bg-muted/30 p-3">
          <h4 className="text-sm font-semibold">Umum (semua vendor)</h4>
          {hidden(`b-${site}-${BUFFER_SHARED}`, BUFFER_SHARED)}
          <div className="flex flex-wrap items-end gap-3">
            <Field label={`Pengali jendela ${LONG_WINDOW_DAYS}+ hari`}>
              <Input form={`b-${site}-${BUFFER_SHARED}`} type="number" min="1" max="10" step="any" name="multiplier" defaultValue={row?.longWindowMultiplier ?? 1} className="w-32" />
            </Field>
            <Button form={`b-${site}-${BUFFER_SHARED}`} variant="secondary">Simpan pengali</Button>
          </div>
        </div>
      </div>
    </details>
  );
}
