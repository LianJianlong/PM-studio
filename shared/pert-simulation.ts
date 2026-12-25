export interface PertActivity {
  id: string;
  code: string;
  name: string;
  duration: number;
  optimistic?: number;
  most_likely?: number;
  pessimistic?: number;
  predecessors: Array<{ id: string; type: "FS" | "SS" | "FF" | "SF"; lag: number }>;
}

export interface PertResult {
  iterations: number;
  deterministic_duration: number;
  mean_duration: number;
  std_dev: number;
  p50_duration: number;
  p80_duration: number;
  p90_duration: number;
  min_duration: number;
  max_duration: number;
  risk_drivers: Array<{
    id: string;
    code: string;
    name: string;
    criticality_pct: number;
    mean_duration: number;
  }>;
}

function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleTriangular(o: number, m: number, p: number, u: number): number {
  if (p <= o) return m;
  const fc = (m - o) / (p - o);
  if (u < fc) return o + Math.sqrt(u * (p - o) * (m - o));
  return p - Math.sqrt((1 - u) * (p - o) * (p - m));
}

export function simulatePertMonteCarlo(
  activities: PertActivity[],
  options: { iterations?: number; optimisticFactor?: number; pessimisticFactor?: number; seed?: number } = {},
): PertResult {
  const iterations = Math.min(2000, Math.max(50, options.iterations ?? 500));
  const optFactor = options.optimisticFactor ?? 0.85;
  const pessFactor = options.pessimisticFactor ?? 1.3;
  const rand = mulberry32(options.seed ?? 20261225);

  const byId = new Map(activities.map((a) => [a.id, a]));
  const ordered: string[] = [];
  const state = new Map<string, number>();
  const visit = (id: string) => {
    const s = state.get(id);
    if (s === 2) return;
    if (s === 1) return;
    state.set(id, 1);
    for (const d of byId.get(id)?.predecessors || []) if (byId.has(d.id)) visit(d.id);
    state.set(id, 2);
    ordered.push(id);
  };
  for (const a of activities) visit(a.id);

  const runPass = (durations: Map<string, number>) => {
    const es = new Map<string, number>();
    const ef = new Map<string, number>();
    for (const id of ordered) {
      const a = byId.get(id)!;
      const dur = durations.get(id) ?? 0;
      let start = 0;
      for (const d of a.predecessors || []) {
        if (!byId.has(d.id)) continue;
        const from = d.type[0] === "F" ? ef.get(d.id)! : es.get(d.id)!;
        const target = from + d.lag - (d.type[1] === "F" ? dur : 0);
        if (target > start) start = target;
      }
      es.set(id, start);
      ef.set(id, start + dur);
    }
    const total = Math.max(0, ...[...ef.values()]);
    const ls = new Map<string, number>();
    const lf = new Map<string, number>();
    for (const id of ordered) {
      const dur = durations.get(id) ?? 0;
      lf.set(id, total);
      ls.set(id, total - dur);
    }
    for (const id of [...ordered].reverse()) {
      const a = byId.get(id)!;
      const aDur = durations.get(id) ?? 0;
      const aLs = ls.get(id)!;
      for (const d of a.predecessors || []) {
        if (!byId.has(d.id)) continue;
        const pDur = durations.get(d.id) ?? 0;
        const edge = ({ FS: pDur, SS: 0, FF: pDur - aDur, SF: -aDur }[d.type] ?? pDur) + d.lag;
        const candLs = aLs - edge;
        if (candLs < ls.get(d.id)!) {
          ls.set(d.id, candLs);
          lf.set(d.id, candLs + pDur);
        }
      }
    }
    return { total, es, ls };
  };

  const detDur = new Map(activities.map((a) => [a.id, Math.max(0, Number(a.duration || 0))]));
  const deterministic_duration = Math.round(runPass(detDur).total * 100) / 100;

  const totals: number[] = [];
  const criticalCount = new Map<string, number>();
  const sumDur = new Map<string, number>();

  for (let i = 0; i < iterations; i++) {
    const sample = new Map<string, number>();
    for (const a of activities) {
      const m = Math.max(0, Number(a.most_likely ?? a.duration ?? 0));
      const o = Math.max(0, Number(a.optimistic ?? m * optFactor));
      const p = Math.max(m, Number(a.pessimistic ?? m * pessFactor));
      const val = m === 0 && p === 0 ? 0 : sampleTriangular(o, m, p, rand());
      sample.set(a.id, val);
      sumDur.set(a.id, (sumDur.get(a.id) || 0) + val);
    }
    const pass = runPass(sample);
    totals.push(pass.total);
    for (const a of activities) {
      if ((sample.get(a.id) || 0) > 0 && Math.abs((pass.ls.get(a.id) || 0) - (pass.es.get(a.id) || 0)) < 1e-6) {
        criticalCount.set(a.id, (criticalCount.get(a.id) || 0) + 1);
      }
    }
  }

  totals.sort((a, b) => a - b);
  const mean = totals.reduce((s, v) => s + v, 0) / totals.length;
  const variance = totals.reduce((s, v) => s + (v - mean) ** 2, 0) / totals.length;
  const pct = (q: number) => Math.round(totals[Math.min(totals.length - 1, Math.floor((totals.length - 1) * q))] * 10) / 10;

  const risk_drivers = activities
    .filter((a) => (criticalCount.get(a.id) || 0) > 0)
    .map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      criticality_pct: Math.round(((criticalCount.get(a.id) || 0) / iterations) * 1000) / 10,
      mean_duration: Math.round(((sumDur.get(a.id) || 0) / iterations) * 10) / 10,
    }))
    .sort((a, b) => b.criticality_pct - a.criticality_pct)
    .slice(0, 8);

  return {
    iterations,
    deterministic_duration,
    mean_duration: Math.round(mean * 10) / 10,
    std_dev: Math.round(Math.sqrt(variance) * 10) / 10,
    p50_duration: pct(0.5),
    p80_duration: pct(0.8),
    p90_duration: pct(0.9),
    min_duration: Math.round((totals[0] ?? 0) * 10) / 10,
    max_duration: Math.round((totals[totals.length - 1] ?? 0) * 10) / 10,
    risk_drivers,
  };
}
