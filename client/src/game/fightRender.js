// Shared renderer for the fighting games (elemental duel, hero arena): round
// banners, screen shake and flash, floating numbers, fighters, HUD bars and
// names. Each game passes a "kit" with its own arena, effects and colours:
//
//   colors[id] = { main, light, dark }   names[id] = 'Огонь' | 'Воин' ...
//   ultOf(id)                    ultimate name for the HUD hint
//   buildArena()                 canvas DUEL_W + 2 * WING wide (arena at x = WING)
//   colorOf(v)                   colours for an event's index field
//   ultName(v)                   ultimate name for the banner
//   onEvent(e, now, ctx)         game-specific events (return true when handled)
//   drawBack / drawFront(g, snap, now, ctx, frame)   effects under / over fighters
//   drawProjectile(g, pr, now, ctx)
//   fighterAlpha(p, isSelf)      0..1 (invisible heroes)
//   fighterExtras(g, p, now, ctx)
//   superHint(me)                { name, ready }
//   ambient(fx, frame)           optional particles every frame
//   skyTop, wingShade            sky above the arena when the frame is taller, and the
//                                shade buildArena puts over the scenery past the walls
import { DUEL_W, DUEL_H, FLOOR_Y, ST, WINS_NEEDED, ULT_MAX } from '@shared/duel.js';
import { fighterSprite } from './sprites.js';
import { Particles, Seen } from './particles.js';
import { play } from './sfx.js';

// Scenery past the arena walls on each side: wide phone screens show it
// instead of black bars (and the touch controls sit over it, not over the
// fight). The arena itself stays DUEL_W wide.
export const WING = 112;
export const TW = DUEL_W + WING * 2;
const SKY_MAX = 110; // extra sky above the arena on screens taller than 16:9

// Compact HUD block for 3–4 fighters: two columns, two rows.
const SMALL_W = 100;
function smallSlot(i) {
  const left = i % 2 === 0;
  return { left, x: left ? 10 : DUEL_W - 10 - SMALL_W, y: 3 + (i >> 1) * 19 };
}

export function frameFor(p, now) {
  switch (p.st) {
    case ST.RUN:
      return Math.floor(now / 110) % 2 ? 'run1' : 'run2';
    case ST.AIR:
    case ST.DASH:
      return 'air';
    case ST.CAST:
      return 'cast';
    case ST.HURT:
    case ST.KO:
      return 'hurt';
    case ST.SHIELD:
      return 'shield';
    default:
      return Math.floor(now / 500) % 2 ? 'idle2' : 'idle';
  }
}

function bar(g, x, y, w, h, frac, fg, bgc, dir = 1) {
  g.fillStyle = '#120d24';
  g.fillRect(x - 1, y - 1, w + 2, h + 2);
  g.fillStyle = bgc;
  g.fillRect(x, y, w, h);
  const fw = Math.round(w * Math.max(0, Math.min(1, frac)));
  g.fillStyle = fg;
  if (dir === 1) g.fillRect(x, y, fw, h);
  else g.fillRect(x + w - fw, y, fw, h);
}

// `makeKit(ctx)` builds the game's kit; ctx gives it particles, sound,
// floating text, shake, flash and banners.
export function createFightRenderer(makeKit, opts = {}) {
  const sfx = opts.silent ? () => {} : play;
  const fx = new Particles(700);
  const seen = new Seen();
  const seenProj = new Seen();
  let lastPhase = null;
  let banner = null; // { text, sub, until, color, size, y }
  let flash = null; // { until, color } — screen flash when an ultimate goes off
  let shake = 0;
  const nums = []; // floating numbers { x, y, text, color, t0, size }

  const ctx = {
    fx,
    sfx,
    seenProj,
    number(x, y, d, color, prefix = '', now, size = 4) {
      if (!(d > 0.05)) return;
      const v = d < 1 ? d.toFixed(1) : String(Math.round(d));
      ctx.text(x + (Math.random() - 0.5) * 6, y, prefix + v, color, now, size);
    },
    text(x, y, text, color, now, size = 4) {
      nums.push({ x, y, text, color, t0: now, size });
      if (nums.length > 30) nums.shift();
    },
    shake(n) {
      shake = Math.max(shake, n);
    },
    flash(color, now, ms = 280) {
      flash = { until: now + ms, ms, color };
    },
    banner(b) {
      banner = b;
    },
  };
  const kit = makeKit(ctx);
  const bg = kit.buildArena();
  // A few stars for the extra sky above the arena.
  const stars = Array.from({ length: 40 }, () => [Math.random(), Math.random() * SKY_MAX, Math.random() < 0.3]);
  const alphaOf = (p, isSelf) => (kit.fighterAlpha ? kit.fighterAlpha(p, isSelf) : 1);

  function onEvent(e, now) {
    if (kit.onEvent && kit.onEvent(e, now, ctx)) return;
    const [, k, x, y, v, d] = e;
    const C = kit.colorOf(v);
    if (k === 'hit') {
      fx.burst(x, y, 14, [C.light, C.main, '#ffffff'], 90, 0.45, 160);
      sfx('hit');
      ctx.shake(2);
      ctx.number(x, y - 10, d, '#ffffff', '', now);
    } else if (k === 'block') {
      fx.burst(x, y, 8, ['#ffffff', C.light], 60, 0.3, 60);
      sfx('block');
      ctx.number(x, y - 10, d, '#a99fc6', '', now);
    } else if (k === 'dot') {
      ctx.number(x, y, d, C.light, '', now);
      fx.burst(x, y + 6, 3, [C.main, C.light], 30, 0.3, -30);
    } else if (k === 'heal') {
      ctx.number(x, y, d, '#6be38f', '+', now);
      fx.burst(x, y + 6, 8, ['#6be38f', '#bfe6ff'], 30, 0.5, -40);
      sfx('heal');
    } else if (k === 'ult') {
      banner = { text: `${kit.ultName(v).toUpperCase()}!`, until: now + 1200, color: C.light, size: 9, y: 40 };
      flash = { until: now + 280, ms: 280, color: C.main };
      ctx.shake(3);
      fx.burst(x, y, 28, [C.light, C.main, '#ffffff'], 90, 0.6, -20);
      sfx('ult', v);
    } else if (k === 'clash') {
      fx.burst(x, y, 16, [C.light, '#ffffff', C.main], 80, 0.4, 40);
      sfx('clash');
    } else if (k === 'ko') {
      fx.burst(x, y, 30, ['#ffffff', '#ffe08a', '#ff7a2f'], 120, 0.9, 120);
      sfx('ko');
      shake = 5;
    } else if (k === 'cast') {
      fx.burst(x, y, 10, [C.light, C.main], 50, 0.4, -40);
      sfx('cast');
    } else if (k === 'go') {
      sfx('go');
    }
  }

  function drawFighter(g, p, now, isSelf) {
    const alpha = alphaOf(p, isSelf);
    if (alpha <= 0) return;
    const frame = frameFor(p, now);
    const hurtFlash = p.st === ST.HURT && Math.floor(now / 60) % 2 === 0;
    const spr = fighterSprite(p.el, frame, p.f, hurtFlash);
    const C = kit.colors[p.el];
    const X = Math.round(p.x - spr.width / 2);
    const Y = Math.round(p.y - spr.height + 1);
    g.globalAlpha = alpha;
    // Shadow on the surface below
    g.fillStyle = 'rgba(20,12,36,0.45)';
    g.fillRect(Math.round(p.x - 5), Math.round(p.og ? p.y : Math.min(FLOOR_Y, p.y + 40)), 10, 1);
    if (p.st === ST.DASH) {
      g.globalAlpha = 0.35 * alpha;
      g.drawImage(spr, X - p.f * 10, Y);
      g.globalAlpha = 0.18 * alpha;
      g.drawImage(spr, X - p.f * 20, Y);
      g.globalAlpha = alpha;
      fx.add(p.x - p.f * 6, p.y - 4 - Math.random() * 10, -p.f * 60, 0, 0.2, '#ffffff', 1, 0);
    }
    if (kit.fighterBehind) kit.fighterBehind(g, p, now, ctx);
    if (p.st === ST.KO) {
      g.save();
      g.translate(Math.round(p.x), Math.round(p.y - 3));
      g.rotate((-p.f * Math.PI) / 2);
      g.drawImage(spr, -spr.width / 2, -spr.height / 2);
      g.restore();
    } else {
      g.drawImage(spr, X, Y);
    }
    if (kit.fighterExtras) kit.fighterExtras(g, p, now, ctx, frame);
    if (p.st === ST.SHIELD) {
      const r = 11 + (Math.floor(now / 90) % 2);
      g.fillStyle = C.light;
      for (let a = 0; a < 28; a++) {
        const ang = (a / 28) * Math.PI * 2 + now / 400;
        if (a % 2) continue;
        g.fillRect(Math.round(p.x + Math.cos(ang) * r), Math.round(p.y - 8 + Math.sin(ang) * r), 1, 1);
      }
      g.globalAlpha = 0.18 * alpha;
      g.fillStyle = C.main;
      g.fillRect(Math.round(p.x - 8), Math.round(p.y - 17), 16, 17);
    }
    g.globalAlpha = 1;
    if (isSelf) {
      g.fillStyle = '#ffe08a';
      const ay = Math.round(p.y - 22 + Math.sin(now / 180));
      g.fillRect(Math.round(p.x) - 1, ay, 3, 1);
      g.fillRect(Math.round(p.x), ay + 1, 1, 1);
    }
  }

  return {
    lw: DUEL_W,
    lh: DUEL_H,
    ox: 0, // where arena x = 0 sits in the (possibly wider) frame
    oy: 0, // ...and y = 0: the arena sits at the bottom, extra sky above it
    // `w` x `h`: how many scene pixels fit on the screen.
    fit(w, h = DUEL_H) {
      this.lw = Math.max(DUEL_W, Math.min(TW, Math.ceil(w / 2) * 2));
      this.ox = (this.lw - DUEL_W) / 2;
      this.lh = Math.max(DUEL_H, Math.min(DUEL_H + SKY_MAX, Math.floor(h)));
      this.oy = this.lh - DUEL_H;
    },
    draw(g, snap, { now, dt, selfId }) {
      fx.step(dt);
      const m = this.ox;
      const oy = this.oy;
      if (oy > 0) {
        g.fillStyle = kit.skyTop || '#0c0a1a';
        g.fillRect(0, 0, this.lw, oy + 1);
        for (const [sx, sy, bright] of stars) {
          if (sy >= oy) continue;
          g.fillStyle = bright ? '#fff3c4' : '#8f86c8';
          g.fillRect(Math.floor(sx * this.lw), Math.floor(sy), 1, 1);
        }
        // Same shade over the sides as the scenery below them.
        if (kit.wingShade && m > 0) {
          g.fillStyle = kit.wingShade;
          g.fillRect(0, 0, m, oy);
          g.fillRect(m + DUEL_W, 0, this.lw - m - DUEL_W, oy);
        }
      }
      if (!snap) {
        g.drawImage(bg, m - WING, oy);
        return;
      }
      if (snap.ph !== lastPhase) {
        if (snap.ph === 'intro') {
          banner = { text: `РАУНД ${snap.rd}`, until: now + 1800, color: '#ffe08a' };
          seen.clear();
        } else if (snap.ph === 'fight' && lastPhase === 'intro') banner = { text: 'БОЙ!', until: now + 800, color: '#ff9a3c' };
        else if (snap.ph === 'roundEnd') {
          const w = snap.ps.find((p) => p.id === snap.rw);
          const ko = snap.ps.some((p) => p.hp <= 0);
          banner = { text: ko ? 'НОКАУТ!' : 'ВРЕМЯ!', sub: w ? `Раунд за ${w.n}` : 'Ничья', until: now + 2600, color: '#ff5d6c' };
        } else if (snap.ph === 'matchEnd') {
          const w = snap.ps.find((p) => p.id === snap.win);
          banner = { text: 'ПОБЕДА!', sub: w ? w.n : '', until: now + 4000, color: '#6be38f' };
          sfx('win');
        }
        lastPhase = snap.ph;
      }
      for (const e of snap.ev || []) if (seen.fresh(e[0])) onEvent(e, now);

      const frame = { lw: this.lw, m, selfId };
      shake = Math.max(0, shake - dt * 12);
      const sx = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      const sy = shake > 0 ? Math.round((Math.random() - 0.5) * shake) : 0;
      g.save();
      g.translate(m + sx, oy + sy);
      g.drawImage(bg, -WING, 0);
      if (kit.ambient) kit.ambient(fx, frame);
      if (kit.drawBack) kit.drawBack(g, snap, now, ctx, frame);
      for (const p of snap.ps) drawFighter(g, p, now, p.id === selfId);
      if (kit.drawFront) kit.drawFront(g, snap, now, ctx, frame);
      for (const pr of snap.pr || []) kit.drawProjectile(g, pr, now, ctx);
      fx.draw(g);
      g.restore();
      if (flash && now < flash.until) {
        g.globalAlpha = ((flash.until - now) / (flash.ms || 280)) * 0.35;
        g.fillStyle = flash.color;
        g.fillRect(0, 0, this.lw, this.lh);
        g.globalAlpha = 1;
      }
      g.save();
      g.translate(m, oy);

      // Bars (pixel style): two big ones in a duel, compact ones for 3–4.
      const many = snap.ps.length > 2;
      const [a, b] = snap.ps;
      const ultGlow = Math.floor(now / 150) % 2 ? '#fff3c4' : '#ffd25e';
      const pips = (p, x, y) => {
        for (let i = 0; i < WINS_NEEDED; i++) {
          g.fillStyle = '#120d24';
          g.fillRect(x(i) - 1, y, 6, 6);
          g.fillStyle = i < p.w ? '#ffe08a' : '#3a2d4a';
          g.fillRect(x(i), y + 1, 4, 4);
        }
      };
      const drawSmallBars = (p, i) => {
        const { left, x, y } = smallSlot(i);
        const C = kit.colors[p.el];
        const d = left ? 1 : -1;
        bar(g, x, y + 7, SMALL_W, 4, p.hp / 100, p.hp > 30 ? '#6be38f' : '#ff5d6c', '#3a2140', d);
        bar(g, left ? x : x + SMALL_W - 70, y + 13, 70, 2, p.chi / 100, C.main, '#2a2350', d);
        bar(g, left ? x : x + SMALL_W - 70, y + 17, 70, 1, (p.u || 0) / ULT_MAX, p.u >= ULT_MAX ? ultGlow : '#c9a24a', '#2a2350', d);
        pips(p, (k) => (left ? x + SMALL_W + 4 + k * 7 : x - 10 - k * 7), y + 6);
      };
      const drawBars = (p, left) => {
        if (!p) return;
        const x = left ? 10 : DUEL_W - 10 - 112;
        const C = kit.colors[p.el];
        bar(g, x, 14, 112, 6, p.hp / 100, p.hp > 30 ? '#6be38f' : '#ff5d6c', '#3a2140', left ? 1 : -1);
        bar(g, left ? x : x + 32, 23, 80, 3, p.chi / 100, C.main, '#2a2350', left ? 1 : -1);
        // The ultimate meter.
        bar(g, left ? x : x + 32, 28, 80, 2, (p.u || 0) / ULT_MAX, p.u >= ULT_MAX ? ultGlow : '#c9a24a', '#2a2350', left ? 1 : -1);
        pips(p, (i) => (left ? x + 116 + i * 7 : x - 10 - i * 7), 14);
      };
      if (many) snap.ps.forEach(drawSmallBars);
      else {
        drawBars(a, true);
        drawBars(b, false);
      }
      g.restore();
    },
    overlay(h, snap, { now, selfId }) {
      if (!snap) return;
      if (snap.ps.length > 2) {
        // Names in the fighter's colour; knocked out ones greyed.
        snap.ps.forEach((p, i) => {
          const { left, x, y } = smallSlot(i);
          const color = p.st === ST.KO ? '#7d7299' : kit.colors[p.el].light;
          h.text(p.n, left ? x : x + SMALL_W, y, { size: 4, color, align: left ? 'left' : 'right' });
        });
        // ...and over every visible opponent's head, so you can tell who is who.
        for (const p of snap.ps) {
          if (p.id === selfId || p.st === ST.KO || alphaOf(p, false) <= 0.1) continue;
          h.text(p.n, p.x, p.y - 27, { size: 3, color: kit.colors[p.el].light, align: 'center', alpha: 0.85 });
        }
      } else {
        const [a, b] = snap.ps;
        if (a) h.text(a.n, 10, 3, { size: 5, color: '#f4ead7' });
        if (b) h.text(b.n, DUEL_W - 10, 3, { size: 5, color: '#f4ead7', align: 'right' });
        if (a) h.text(kit.names[a.el], 10, 32, { size: 4, color: kit.colors[a.el].light });
        if (b) h.text(kit.names[b.el], DUEL_W - 10, 32, { size: 4, color: kit.colors[b.el].light, align: 'right' });
      }
      h.text(String(snap.rt ?? ''), DUEL_W / 2, 6, { size: 10, color: snap.rt <= 10 ? '#ff5d6c' : '#ffe08a', align: 'center' });
      h.text(`Раунд ${snap.rd}`, DUEL_W / 2, 20, { size: 4, color: '#a99fc6', align: 'center' });

      const me = snap.ps.find((p) => p.id === selfId);
      if (me && snap.ph === 'fight' && me.st !== ST.KO) {
        const sup = kit.superHint(me);
        h.text(sup.ready ? `★ ${sup.name}` : `${sup.name}…`, DUEL_W / 2, DUEL_H - 9, {
          size: 4,
          color: sup.ready ? kit.colors[me.el].light : '#7d7299',
          align: 'center',
        });
        if (me.u >= ULT_MAX) {
          h.text(`УЛЬТА: ${kit.ultOf(me.el)}`, DUEL_W / 2, DUEL_H - 17, {
            size: 4,
            color: Math.floor(now / 200) % 2 ? '#fff3c4' : '#ffd25e',
            align: 'center',
          });
        }
      }
      for (let i = nums.length - 1; i >= 0; i--) {
        const n = nums[i];
        const age = (now - n.t0) / 900;
        if (age >= 1 || age < 0) {
          nums.splice(i, 1);
          continue;
        }
        h.text(n.text, n.x, n.y - age * 14, { size: n.size || 4, color: n.color, align: 'center', alpha: 1 - age * age });
      }
      if (banner && now < banner.until) {
        h.text(banner.text, DUEL_W / 2, banner.y ?? 66, { size: banner.size || 14, color: banner.color, align: 'center' });
        if (banner.sub) h.text(banner.sub, DUEL_W / 2, 88, { size: 6, color: '#f4ead7', align: 'center' });
      }
    },
  };
}
