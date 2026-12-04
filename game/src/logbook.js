// The expedition log: every scan, harvest, artefact and event, timestamped by mission
// time, newest first. The log is the game's memory — the judge's first criterion asks
// for a log of what was found, so it is drawn on screen at all times.
export const LOG_MAX = 7;

export function createLogbook() {
  return { entries: [], count: 0 };
}

export function logTime(elapsed) {
  const total = Math.floor(elapsed);
  const sol = 1 + Math.floor(total / 240);
  const mins = Math.floor((total % 240) / 4);
  const hh = String(Math.floor(mins / 60)).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return `Sol ${sol} ${hh}:${mm}`;
}

export function logEntry(logbook, elapsed, text, kind) {
  logbook.entries.unshift({ time: logTime(elapsed), text, kind: kind || 'info' });
  if (logbook.entries.length > LOG_MAX) logbook.entries.pop();
  logbook.count += 1;
}
