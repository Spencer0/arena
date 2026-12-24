// Test entry: the shipped game plus a bot that can hold the controls.
import './main.js'; import { Bot } from '../bots/bot.js'; import { MOVE_IDS, MOVES } from './sim/moves.js'; import { MON_IDS } from './sim/monsters.js'; import { BOSS_IDS } from './sim/bosses.js'; import { WPN_IDS } from './sim/weapons.js'; import { SKIN_IDS } from './render/arena.js';
window.IDS = { MOVE_IDS, MON_IDS, BOSS_IDS, WPN_IDS, SKIN_IDS, MOVES };
window.auto = (o = {}) => { // plays through the real shell: same tick, same screens, faster than real time when asked
  const g = window.game, bot = new Bot(o.bot || 'expert', o.seed || 1); g.auto = () => { }; const real = g.input.poll.bind(g.input); g.input.poll = () => { real(); return g.world && !g.ui.top ? bot.input(g.world) : { mx: 0, mz: 0, aim: null, held: 0, pressed: 0 }; };
  window.skip = n => { let k = 0; while (k < n) { if (g.mode === 'run' && g.run && g.world && !g.ui.top) { g.tick(bot.input(g.world)); k++; if (o.god) g.world.p.hp = g.world.p.max; if (window.stopIf && window.stopIf(g)) return 'stop'; } else if (g.ui.top && g.mode === 'run') { const s = g.ui.top; if (s.on.pick) { const v = window.pickBest(g.run); s.on.pick(v); if (g.ui.top && g.ui.top !== s && g.ui.top.on.s) g.ui.top.on.s(k % 4); } else return 'screen'; } else return 'idle'; } return 'ok'; };
};
window.pickBest = r => { let b = 0, v = -1; r.offer.forEach((o, i) => { const s = (o.r || 1) + (o.syn?.length || 0) + (o.kind === 'move' && r.p.moves.some(m => !m) ? 4 : 0) + (o.kind === 'weapon' ? 1 : 0); if (s > v) { v = s; b = i; } }); return b; };
