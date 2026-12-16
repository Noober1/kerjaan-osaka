import type { IsoDate, OrderItem, Site } from "@osaka/linen";
import { ORDER_ITEMS } from "@osaka/linen";
import { addHoliday, addUnassigned, deleteHoliday, deleteUnassigned, syncData } from "./actions";
import { loadData, loadHolidays } from "../lib/data";
import { SITES, VENDORS, type ManualEntry, buildOrder, latestSync, mergeUnassigned, planOrder } from "../lib/pipeline";

export const dynamic = "force-dynamic";

type Params = Record<string, string | undefined>;

const todayJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const num = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : Number(v));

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
      <main>
        <h1>Osaka control panel</h1>
        <p className="err">{e instanceof Error ? e.message : String(e)}</p>
      </main>
    );
  }
  const hid = <input type="hidden" name="orderDate" value={orderDate} />;

  return (
    <main>
      <h1>Osaka control panel</h1>
      {q.error && <p className="err">{q.error}</p>}
      {q.ok && <p className="ok">{q.ok}</p>}

      <form action={syncData}>
        {hid}
        <button type="submit">Sync data</button> <small>butuh Chrome login minpakuIN (hanya jalan di PC lokal); sync {plan.dates[0]} s/d {plan.dates.at(-1)}</small>
      </form>

      <form method="get">
        <p>
          Tanggal 発注: <input type="date" name="orderDate" defaultValue={orderDate} style={{ width: "auto" }} />{" "}
          <button type="submit">Hitung</button>
        </p>
        <p>
          {VENDORS.map((v) => {
            const w = plan.windows[v.name];
            return (
              <span key={v.name}>
                {v.name}: 納品 {w.delivery}, berikutnya {w.nextDelivery}, stok {w.stockDays.length} hari + pesan {w.orderDays.length} hari.{" "}
              </span>
            );
          })}
        </p>
        {SITES.map((site) => (
          <SiteSection key={site} site={site} orderDate={orderDate} plan={plan} data={data} q={q} hid={hid} />
        ))}
      </form>

      {/* targets for the `form=` inputs of ManualFields (a <form> cannot nest in the GET form) */}
      {SITES.map((site) => <form key={site} id={`m-${site}`} action={addUnassigned} />)}

      <fieldset>
        <legend>Hari libur vendor</legend>
        <ul>
          {holidays.rows.map((h) => (
            <li key={h.vendor + h.date}>
              {h.vendor} {h.date}
              <form action={deleteHoliday} style={{ display: "inline" }}>
                {hid}<input type="hidden" name="vendor" value={h.vendor} /><input type="hidden" name="date" value={h.date} />
                <button>hapus</button>
              </form>
            </li>
          ))}
        </ul>
        <form action={addHoliday}>
          {hid}
          <select name="vendor">{VENDORS.map((v) => <option key={v.name}>{v.name}</option>)}</select>{" "}
          <input type="date" name="date" style={{ width: "auto" }} required /> <button>Tambah</button>
        </form>
      </fieldset>
    </main>
  );
}

type Data = Awaited<ReturnType<typeof loadData>>;
type Plan = ReturnType<typeof planOrder>;

function SiteSection({ site, orderDate, plan, data, q, hid }: { site: Site; orderDate: IsoDate; plan: Plan; data: Data; q: Params; hid: React.ReactNode }) {
  const sync = latestSync(data.snapshots, site);
  const manual = data.manual.filter((m) => m.site === site);
  let merged;
  try {
    // manual entries are merged per date so a collision on one date does not affect others
    const byDate: Record<IsoDate, import("@osaka/linen").SyncRow[]> = {};
    const conflicts: ManualEntry[] = [];
    for (const d of Object.keys(sync.byDate)) {
      const r = mergeUnassigned(sync.byDate[d], manual.filter((m) => m.date === d));
      byDate[d] = r.rows;
      conflicts.push(...r.conflicts);
    }
    merged = { byDate, conflicts };
  } catch (e) {
    return <fieldset><legend>{site}</legend><p className="err">{e instanceof Error ? e.message : String(e)}</p></fieldset>;
  }
  const latestSnaps = Object.keys(sync.byDate).map((d) =>
    data.snapshots.filter((s) => s.site === site && s.date === d).sort((a, b) => b.syncedAt.getTime() - a.syncedAt.getTime())[0],
  );
  const unassigned = latestSnaps.flatMap((s) => s.unassigned.map((u) => ({ date: s.date, u })));
  const duplicates = latestSnaps.flatMap((s) => s.duplicates.map((u) => ({ date: s.date, u })));
  const { diff } = sync;

  return (
    <fieldset>
      <legend>{site}</legend>
      <p>
        Sync terakhir: {sync.syncedAt ? sync.syncedAt.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "belum pernah"}.{" "}
        Diff vs sync sebelumnya: +{diff.added.length} / -{diff.removed.length} / ~{diff.changed.length}
      </p>
      {(diff.added.length > 0 || diff.removed.length > 0 || diff.changed.length > 0) && (
        <ul>
          {diff.added.map((r) => <li key={"a" + r.date + r.room}>+ {r.date} {r.room} ({r.guests ?? "-"}/{r.nights ?? "-"})</li>)}
          {diff.removed.map((r) => <li key={"r" + r.date + r.room}>- {r.date} {r.room}</li>)}
          {diff.changed.map((c) => (
            <li key={"c" + c.after.date + c.after.room}>
              ~ {c.after.date} {c.after.room}: {c.before.guests ?? "-"}/{c.before.nights ?? "-"} to {c.after.guests ?? "-"}/{c.after.nights ?? "-"}
            </li>
          ))}
        </ul>
      )}
      {duplicates.length > 0 && (
        <p className="warn">
          Entri ganda (hanya baris pertama dipakai):{" "}
          {duplicates.map(({ date, u }) => `${date} ${u.kamar} ${u.tipe ?? ""} (${u.dewasa}+${u.anak})`).join("; ")}
        </p>
      )}
      {merged.conflicts.length > 0 && <p className="warn">Input manual bentrok dengan kamar di sync (sync dipakai): {merged.conflicts.map((c) => `${c.date} ${c.room}`).join(", ")}</p>}

      {unassigned.length > 0 && (
        <p className="warn">
          Booking tanpa nomor kamar: {unassigned.map(({ date, u }) => `${date} ${u.tipe ?? "?"} (${u.dewasa}+${u.anak}, ${u.malamKe}/${u.malamTotal})`).join("; ")}.
          Isi manual di bawah.
        </p>
      )}
      <ul>
        {manual.map((m) => (
          <li key={m.id}>
            {m.date} {m.room} {m.type ?? ""} 計人数 {m.guests ?? "-"} 泊数 {m.nights ?? "-"}
            <button formAction={deleteUnassigned} name="id" value={m.id} formNoValidate>hapus</button>
          </li>
        ))}
      </ul>
      <ManualForm site={site} orderDate={orderDate} />

      {VENDORS.map((v) => {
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
            byDate: merged.byDate,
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
          <section key={v.name}>
            <h3>{v.name}</h3>
            {"error" in result ? (
              <p className="err">{result.error}</p>
            ) : !result.ok ? (
              <p className="warn">Data belum ada untuk: {result.missing.join(", ")}. Klik Sync data.</p>
            ) : (
              <>
                {result.usedCapacity > 0 && <p className="warn">{result.usedCapacity} kamar pakai kapasitas ranjang (tanpa booking berikutnya).</p>}
                <table>
                  <thead>
                    <tr><th>Item</th><th>stok harus menutup</th><th>pesan menutup</th><th>total</th><th>stok kamu</th><th>PESAN</th></tr>
                  </thead>
                  <tbody>
                    {result.lines.map((l, i) => (
                      <tr key={l.item}>
                        <td>{items[i].excelName}</td><td>{l.stockNeed}</td><td>{l.orderNeed}</td><td>{l.totalNeed}</td>
                        <td><input type="number" min="0" name={`stock.${site}.${l.item}`} defaultValue={q[`stock.${site}.${l.item}`]} /></td>
                        <td><b>{l.order}</b></td>
                      </tr>
                    ))}
                    <tr>
                      <td>{result.form.at(-1)!.excelName}</td><td colSpan={4}>input manual</td>
                      <td><input type="number" min="0" name={`bag.${site}.${v.name}`} defaultValue={q[`bag.${site}.${v.name}`]} /></td>
                    </tr>
                  </tbody>
                </table>
                <textarea readOnly rows={result.form.length} cols={8} value={result.tsv} aria-label={`${v.name} ${site} siap salin`} />
                <small> paste ke sel jumlah item pertama di sheet; tekan Hitung setelah isi stok/kantong</small>
              </>
            )}
          </section>
        );
      })}
    </fieldset>
  );
}

// Separate <form> elements cannot nest inside the GET form, so the manual form uses the `form` attribute fields + its own submit.
function ManualForm({ site, orderDate }: { site: Site; orderDate: IsoDate }) {
  return (
    <div>
      <b>Input manual:</b>{" "}
      <ManualFields site={site} orderDate={orderDate} />
    </div>
  );
}

function ManualFields({ site, orderDate }: { site: Site; orderDate: IsoDate }) {
  const id = `m-${site}`;
  return (
    <>
      <input form={id} type="hidden" name="orderDate" value={orderDate} />
      <input form={id} type="hidden" name="site" value={site} />
      <input form={id} type="date" name="date" required style={{ width: "auto" }} />{" "}
      <input form={id} name="room" placeholder="kamar 803" required />{" "}
      <input form={id} name="type" placeholder="tipe (opsi)" />{" "}
      <input form={id} type="number" min="0" name="guests" placeholder="計人数" />{" "}
      <input form={id} type="number" min="1" name="nights" placeholder="泊数" />{" "}
      <button form={id}>Simpan</button>
    </>
  );
}
