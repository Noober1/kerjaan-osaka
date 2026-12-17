import { describe, expect, test } from "bun:test";
import { diffPlans, formatSchedule, isAvailable, loadsFromCounts, planShifts, requiredStaff, shortageDays } from "./index";
import type { Staff } from "./index";

const S = { capacityPerStaff: 5 };
const a: Staff = { name: "A", sites: ["shinsaibashi", "kuromon"] };
const b: Staff = { name: "B", sites: ["shinsaibashi"], daysOff: ["2026-12-21"] };

describe("requiredStaff", () => {
  test("bulat ke atas, nol kalau tanpa beban", () => {
    expect([0, 1, 5, 6, 11].map((r) => requiredStaff(r, S))).toEqual([0, 1, 1, 2, 3]);
  });
  test("minimum hanya di hari berbeban", () => {
    expect([0, 1].map((r) => requiredStaff(r, { ...S, minStaffOnWorkDay: 2 }))).toEqual([0, 2]);
  });
  test("kapasitas wajib valid", () => {
    expect(() => requiredStaff(3, { capacityPerStaff: 0 })).toThrow();
    expect(() => requiredStaff(-1, S)).toThrow();
  });
});

describe("loadsFromCounts", () => {
  test("tandai perkiraan mulai tanggal tertentu", () => {
    const l = loadsFromCounts("kuromon", [{ tanggal: "2026-12-20", jumlahKamar: 3 }, { tanggal: "2026-12-22", jumlahKamar: 4 }], { estimatedFrom: "2026-12-21" });
    expect(l.map((x) => x.estimated)).toEqual([false, true]);
  });
});

describe("isAvailable", () => {
  test("lokasi, libur, hari kerja", () => {
    expect(isAvailable(b, "kuromon", "2026-12-20")).toBe(false);
    expect(isAvailable(b, "shinsaibashi", "2026-12-21")).toBe(false);
    expect(isAvailable({ ...a, weekdays: [1] }, "kuromon", "2026-12-21")).toBe(true); // Senin
    expect(isAvailable({ ...a, weekdays: [1] }, "kuromon", "2026-12-22")).toBe(false);
  });
});

describe("planShifts", () => {
  const loads = [
    ...loadsFromCounts("shinsaibashi", [{ tanggal: "2026-12-20", jumlahKamar: 8 }, { tanggal: "2026-12-21", jumlahKamar: 8 }]),
    ...loadsFromCounts("kuromon", [{ tanggal: "2026-12-20", jumlahKamar: 4 }, { tanggal: "2026-12-21", jumlahKamar: 0 }]),
  ];

  test("tidak double-book antar lokasi, laporkan kekurangan", () => {
    const p = planShifts(loads, [a, b], S);
    const d20s = p.find((x) => x.date === "2026-12-20" && x.site === "shinsaibashi")!;
    const d20k = p.find((x) => x.date === "2026-12-20" && x.site === "kuromon")!;
    expect(d20s.assigned.sort()).toEqual(["A", "B"]);
    expect(d20k.assigned).toEqual([]); // keduanya terpakai di Shinsaibashi
    expect(d20k.warnings).toContain("shortage");
    expect(d20k.gap).toBe(-1);
    expect(shortageDays(p).length).toBe(2); // 12-21: B libur, hanya A untuk butuh 2
  });

  test("tolak beban duplikat date+site", () => {
    expect(() => planShifts([...loads, loads[0]!], [a, b], S)).toThrow("duplikat");
  });

  test("tolak override tanpa beban yang cocok", () => {
    expect(() => planShifts(loads, [a, b], S, [{ date: "2026-12-25", site: "kuromon", delta: 1 }])).toThrow("2026-12-25|kuromon");
  });

  test("multiSite boleh double lokasi", () => {
    const p = planShifts(loads, [{ ...a, multiSite: true }], S);
    expect(p.find((x) => x.date === "2026-12-20" && x.site === "kuromon")!.assigned).toEqual(["A"]);
  });

  test("override menimpa saran dan tercatat", () => {
    const p = planShifts(loads, [a, b], S, [{ date: "2026-12-20", site: "kuromon", delta: -1 }, { date: "2026-12-21", site: "kuromon", delta: 1 }]);
    const k20 = p.find((x) => x.date === "2026-12-20" && x.site === "kuromon")!;
    expect(k20).toMatchObject({ suggested: 1, override: -1, required: 0 });
    expect(k20.warnings).not.toContain("shortage");
    expect(p.find((x) => x.date === "2026-12-21" && x.site === "kuromon")!.required).toBe(1);
  });

  test("peringatan beban tinggi hanya bila ambang diisi; perkiraan ditandai", () => {
    const est = loadsFromCounts("shinsaibashi", [{ tanggal: "2026-12-30", jumlahKamar: 10 }], { estimatedFrom: "2026-12-30" });
    expect(planShifts(est, [a], S)[0]!.warnings).toEqual(["shortage", "estimated"]);
    expect(planShifts(est, [a], { ...S, highLoadRooms: 10 })[0]!.warnings).toContain("highLoad");
  });

  test("penugasan dibagi rata", () => {
    const l = loadsFromCounts("shinsaibashi", [{ tanggal: "2026-12-20", jumlahKamar: 3 }, { tanggal: "2026-12-22", jumlahKamar: 3 }]);
    const p = planShifts(l, [a, { ...b, daysOff: [] }], S);
    expect(p.map((x) => x.assigned[0])).toEqual(["A", "B"]);
  });

  test("beban nol tidak butuh staf", () => {
    const p = planShifts(loadsFromCounts("kuromon", [{ tanggal: "2026-12-21", jumlahKamar: 0 }]), [a], S);
    expect(p[0]).toMatchObject({ required: 0, assigned: [], gap: 0, warnings: [] });
  });
});

describe("diffPlans & formatSchedule", () => {
  const before = planShifts(loadsFromCounts("kuromon", [{ tanggal: "2026-12-20", jumlahKamar: 4 }, { tanggal: "2026-12-21", jumlahKamar: 4 }]), [a], S);
  const after = planShifts(loadsFromCounts("kuromon", [{ tanggal: "2026-12-20", jumlahKamar: 4 }, { tanggal: "2026-12-21", jumlahKamar: 9 }]), [a], S);
  test("hanya yang berubah", () => {
    const d = diffPlans(before, after);
    expect(d.length).toBe(1);
    expect(d[0]).toMatchObject({ date: "2026-12-21", site: "kuromon" });
    expect(d[0]!.before!.rooms).toBe(4);
    expect(diffPlans(before, before)).toEqual([]);
  });
  test("tabel TSV", () => {
    expect(formatSchedule(before, [a, b])).toBe("tanggal\tA\tB\n2026-12-20\tkuromon\t\n2026-12-21\tkuromon\t");
  });
});

describe("edge cases", () => {
  const day = "2026-12-20"; // Minggu
  const one = (site: "kuromon" | "shinsaibashi", rooms: number) => loadsFromCounts(site, [{ tanggal: day, jumlahKamar: rooms }]);

  test("weekday 0 = Minggu", () => {
    expect(isAvailable({ ...a, weekdays: [0] }, "kuromon", day)).toBe(true);
    expect(isAvailable({ ...a, weekdays: [1, 2, 3, 4, 5, 6] }, "kuromon", day)).toBe(false);
  });

  test("beberapa override tanggal+lokasi sama dijumlah", () => {
    const [p] = planShifts(one("kuromon", 5), [a], S, [
      { date: day, site: "kuromon", delta: 1 },
      { date: day, site: "kuromon", delta: 2 },
    ]);
    expect(p).toMatchObject({ suggested: 1, override: 3, required: 4 });
  });

  test("override negatif besar: required minimal 0", () => {
    const [p] = planShifts(one("kuromon", 5), [a], S, [{ date: day, site: "kuromon", delta: -10 }]);
    expect(p).toMatchObject({ override: -10, required: 0, assigned: [] });
  });

  test("non-multiSite yang sudah bertugas tidak dipakai lokasi berikutnya", () => {
    const staff: Staff[] = ["A", "B", "C"].map((name) => ({ name, sites: ["kuromon", "shinsaibashi"] }));
    const p = planShifts([...one("shinsaibashi", 10), ...one("kuromon", 10)], staff, S);
    expect(p[0]!.assigned).toEqual(["A", "B"]);
    expect(p[1]!.assigned).toEqual(["C"]);
    expect(p[1]!.gap).toBe(-1);
  });

  test("seri dipecah menurut urutan input", () => {
    const staff: Staff[] = [{ name: "Z", sites: ["kuromon"] }, { name: "A", sites: ["kuromon"] }];
    expect(planShifts(one("kuromon", 3), staff, S)[0]!.assigned).toEqual(["Z"]);
  });

  test("nama staf duplikat ditolak", () => {
    expect(() => planShifts(one("kuromon", 3), [a, { ...a }], S)).toThrow();
  });

  test("diffPlans: hanya ditambah / hanya dihapus", () => {
    const p = planShifts(one("kuromon", 3), [a], S);
    expect(diffPlans([], p)).toMatchObject([{ date: day, site: "kuromon", before: null }]);
    expect(diffPlans(p, [])).toMatchObject([{ date: day, site: "kuromon", after: null }]);
  });

  test("formatSchedule multiSite: lokasi digabung dengan +", () => {
    const m = { ...a, multiSite: true };
    const p = planShifts([...one("shinsaibashi", 3), ...one("kuromon", 3)], [m], S);
    expect(formatSchedule(p, [m])).toBe(`tanggal\tA\n${day}\tshinsaibashi+kuromon`);
  });
});
