import { parseArgs } from "node:util";
import { ICROSS, HIKARI, needWindow, roomTypeOf, roomUsage, vendorOrder, type IsoDate, type RoomUsage, type Site } from "@osaka/linen";
import { connectChrome, scrapeSyncDay, HOUSES } from "./index";

const { values } = parseArgs({
  options: { site: { type: "string" }, vendor: { type: "string", default: "icross" }, "order-date": { type: "string" }, delivery: { type: "string" }, "next-delivery": { type: "string" } },
});
const site = values.site as Site;
const orderDate = values["order-date"] as IsoDate;
const VENDORS = { icross: ICROSS, hikari: HIKARI } as const;
if (!Object.hasOwn(VENDORS, values.vendor ?? "")) {
  console.error(`--vendor tidak dikenal: "${values.vendor}". Pilih: ${Object.keys(VENDORS).join(", ")}`);
  process.exit(1);
}
const vendor = VENDORS[values.vendor as keyof typeof VENDORS];
if (site && !Object.hasOwn(HOUSES, site)) {
  console.error(`--site tidak dikenal: "${site}". Pilih: ${Object.keys(HOUSES).join(", ")}`);
  process.exit(1);
}
if (!site || !orderDate) {
  console.error("Pakai: bun run order --site kuromon --order-date 2026-12-16 [--vendor icross|hikari] [--delivery YYYY-MM-DD] [--next-delivery YYYY-MM-DD]");
  process.exit(1);
}

const window = needWindow({ vendor, orderDate, delivery: values.delivery, nextDelivery: values["next-delivery"] });
const days = [...window.stockDays, ...window.orderDays];
console.error(`${vendor.name}: pesan ${orderDate}, 納品 ${window.delivery}, 納品 berikutnya ${window.nextDelivery}`);
console.error(`stok menutup ${window.stockDays.join(", ")} | pesanan menutup ${window.orderDays.join(", ")}`);

const { context, disconnect } = await connectChrome();
try {
  const usage: Record<IsoDate, RoomUsage[]> = {};
  for (const d of days) {
    const day = await scrapeSyncDay(context, site, d);
    usage[d] = day.rows
      .map((r) => roomUsage({ site, beds: roomTypeOf(site, r.room), guests: r.guests, nights: r.nights }));
    console.error(`${d}: ${usage[d].length} kamar, ${day.unassigned.length} unassigned, ${day.duplicates.length} duplikat`);
  }
  console.error("Catatan: stok tidak diisi dianggap pas menutup 'stok menutup', jadi jumlah pesan = hari pesanan saja. Stok kurang dari itu: tambah selisihnya.");
  console.table(vendorOrder({ vendor, window, usage }).map((l) => ({ item: l.item, "stok menutup": l.stockNeed, "pesan menutup": l.orderNeed, total: l.totalNeed, "jumlah pesan (stok = pas menutup, buffer 0)": l.order })));
} finally {
  await disconnect();
}
