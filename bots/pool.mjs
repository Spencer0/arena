// Runs many games across CPU cores. Used by every balance script.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { Run, TUNE } from '../src/sim/run.js'; import { Bot } from './bot.js'; import { MOVE_IDS } from '../src/sim/moves.js'; import { Rng } from '../src/sim/math.js';
export function play(j) {
  const o = { seed: j.seed, weapon: j.weapon, heat: j.heat || 0, perks: j.perks || {}, ranks: j.ranks, dmgIn: j.dmgIn, moves: j.moves, startMove: j.startMove, hidden: j.hidden };
  const run = new Run(o); const picks = []; const offered = []; const mk = run.makeOffer.bind(run); run.makeOffer = r => { const x = mk(r); for (const q of x) offered.push(q.id); return x; };
  const bot = new Bot(j.bot, j.seed, { scheme: j.scheme, ...(j.over || {}) }); let bossT = [], t0 = 0;
  if (j.loadout) { const sw = run.startWave.bind(run); let first = 1; run.startWave = () => { const w = sw(); if (first) { first = 0; j.loadout.forEach((m, i) => w.p.give(m, i)); } return w; }; }
  let err = null; try { bot.playRun(run, j.cap || 60 * 60 * 70); } catch (e) { err = String(e.stack).slice(0, 400); }
  const h = run.w?.p.lastHit; return { ...j, win: run.state === 'won', wave: run.wave, time: run.time / 3600, state: run.state, err, log: run.log, killer: run.state === 'dead' && h ? (h.own || '-') + '/' + h.atk : null, warn: run.state === 'dead' && h ? h.warn : null, killBoss: run.boss ? run.boss.id : null, bossHp: run.boss ? run.boss.hp / run.boss.max : 0, picks: run.picked || [], offered, earned: run.earned, total: run.total, bosses: run.bosses };
}
export function runAll(jobs, n = os.cpus().length) {
  return new Promise((res, rej) => { const out = new Array(jobs.length); let i = 0, done = 0; if (!jobs.length) return res(out); for (let k = 0; k < Math.min(n, jobs.length); k++) { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { tune: TUNE } }); const next = () => { if (i < jobs.length) { w.postMessage([i, jobs[i++]]); } else w.terminate(); }; w.on('message', ([j, r]) => { out[j] = r; if (++done === jobs.length) res(out); next(); }); w.on('error', rej); next(); } });
}
if (!isMainThread && workerData?.tune) { Object.assign(TUNE, workerData.tune); parentPort.on('message', ([i, j]) => parentPort.postMessage([i, play(j)])); }
