export interface LevelingActivity {
  id: string;
  code: string;
  name: string;
  es: number;
  ef: number;
  float: number;
  predecessors: Array<{ id: string; type: string; lag: number }>;
  allocations: Array<{ resource_id: string; resource_name: string; daily_units: number; capacity: number }>;
}

export interface LevelingResult {
  before_duration: number;
  after_duration: number;
  before_peak_ratio: number;
  after_peak_ratio: number;
  overloaded_days_before: number;
  overloaded_days_after: number;
  shifts: Array<{
    id: string;
    code: string;
    name: string;
    before_es: number;
    after_es: number;
    delay_days: number;
    reason: string;
  }>;
}

export function simulateResourceLeveling(activities: LevelingActivity[], maxShiftDays = 365): LevelingResult {
  const byId = new Map(activities.map((a) => [a.id, { ...a, curEs: Math.max(0, Math.floor(a.es)), curEf: Math.max(0, Math.ceil(a.ef)) }]));
  const span = (a: { curEs: number; curEf: number }) => Math.max(0, a.curEf - a.curEs);

  const computeLoad = () => {
    const load = new Map<string, Map<number, { used: number; cap: number; name: string }>>();
    for (const a of byId.values()) {
      const start = a.curEs, end = a.curEf;
      if (end <= start) continue;
      for (const alloc of a.allocations) {
        if (alloc.capacity <= 0 || alloc.daily_units <= 0) continue;
        if (!load.has(alloc.resource_id)) load.set(alloc.resource_id, new Map());
        const rMap = load.get(alloc.resource_id)!;
        for (let d = start; d < end; d++) {
          const prev = rMap.get(d) || { used: 0, cap: alloc.capacity, name: alloc.resource_name };
          prev.used += alloc.daily_units;
          rMap.set(d, prev);
        }
      }
    }
    let peak = 0;
    let overloadedDays = 0;
    for (const rMap of load.values()) {
      for (const cell of rMap.values()) {
        const ratio = cell.used / cell.cap;
        if (ratio > peak) peak = ratio;
        if (cell.used > cell.cap + 1e-6) overloadedDays++;
      }
    }
    return { load, peak: Math.round(peak * 100) / 100, overloadedDays };
  };

  const beforeStats = computeLoad();
  const beforeDuration = Math.max(0, ...[...byId.values()].map((a) => a.curEf));

  // Level in descending float order (non-critical activities yield first)
  const candidates = [...byId.values()]
    .filter((a) => a.allocations.some((al) => al.capacity > 0 && al.daily_units > 0) && span(a) > 0)
    .sort((a, b) => b.float - a.float || a.curEs - b.curEs);

  const shifts: LevelingResult["shifts"] = [];

  for (const act of candidates) {
    const dur = span(act);
    const origEs = act.curEs;
    let minAllowedEs = origEs;
    for (const pred of act.predecessors || []) {
      const p = byId.get(pred.id);
      if (!p) continue;
      const from = pred.type[0] === "F" ? p.curEf : p.curEs;
      const target = from + pred.lag - (pred.type[1] === "F" ? dur : 0);
      minAllowedEs = Math.max(minAllowedEs, Math.ceil(target));
    }

    // Check if current placement has overload for any of act's resources
    let candidateEs = minAllowedEs;
    let reason = "";
    for (let shift = 0; shift <= maxShiftDays; shift++) {
      const tryEs = minAllowedEs + shift;
      // Temporarily exclude act from load, then check if [tryEs, tryEs + dur) fits capacity
      act.curEs = -1;
      act.curEf = -1;
      const { load } = computeLoad();
      let conflictRes = "";
      for (const alloc of act.allocations) {
        if (alloc.capacity <= 0 || alloc.daily_units <= 0) continue;
        const rMap = load.get(alloc.resource_id);
        for (let d = tryEs; d < tryEs + dur; d++) {
          const used = rMap?.get(d)?.used || 0;
          if (used + alloc.daily_units > alloc.capacity + 1e-6) {
            conflictRes = alloc.resource_name;
            break;
          }
        }
        if (conflictRes) break;
      }
      if (!conflictRes) {
        candidateEs = tryEs;
        break;
      }
      if (!reason) reason = conflictRes;
    }

    act.curEs = candidateEs;
    act.curEf = candidateEs + dur;
    if (candidateEs > origEs) {
      shifts.push({
        id: act.id,
        code: act.code,
        name: act.name,
        before_es: origEs,
        after_es: candidateEs,
        delay_days: candidateEs - origEs,
        reason: reason || "资源峰值超限",
      });
    }
  }

  // Propagate successor logic after leveling
  for (let pass = 0; pass < byId.size; pass++) {
    let changed = false;
    for (const act of byId.values()) {
      const dur = span(act);
      for (const pred of act.predecessors || []) {
        const p = byId.get(pred.id);
        if (!p) continue;
        const from = pred.type[0] === "F" ? p.curEf : p.curEs;
        const reqEs = Math.ceil(from + pred.lag - (pred.type[1] === "F" ? dur : 0));
        if (reqEs > act.curEs) {
          act.curEs = reqEs;
          act.curEf = reqEs + dur;
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  const afterStats = computeLoad();
  const afterDuration = Math.max(0, ...[...byId.values()].map((a) => a.curEf));

  return {
    before_duration: beforeDuration,
    after_duration: afterDuration,
    before_peak_ratio: beforeStats.peak,
    after_peak_ratio: afterStats.peak,
    overloaded_days_before: beforeStats.overloadedDays,
    overloaded_days_after: afterStats.overloadedDays,
    shifts,
  };
}
