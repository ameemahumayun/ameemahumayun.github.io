/* ==========================================================================
   Homepage runner: a tiny faded blob-person with flowing hair who lives on
   the double line through the portrait. On a loop they:
     run in from the left -> try to jump the photo and bonk off it ->
     scratch their head -> pull out a trampoline -> bounce, a little higher
     each time -> sail over onto the top of the photo -> cheer ->
     walk to the far edge, peer over, and jump -> land badly, lie there ->
     get up, brush off -> limp away off the right. Then again.
   Drawn as one SVG over .hero__portrait-frame (styles: .hero-runner in
   components.css), positioned in the frame's own pixel coordinates.
   Touch her with the cursor and she's knocked flying, lands in a heap,
   gets up and goes back to where the story was (or, if she was knocked
   onto a different level, picks the story up from that level).
   Click-explosion debris (main.js shares it as window.siteDebris) can hit
   her too: from above it squishes her flat, from the side it knocks her
   back; either way she shakes it off. Resting debris in her path she
   hops over.
   Skipped for reduced motion.
   ========================================================================== */
(function () {
  const frame = document.querySelector(".hero__portrait-frame");
  if (!frame) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const NS = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };

  const OVER = 80;      // room above/below the frame for jumps
  const G = 600;        // gravity, px/s^2
  const LINE_HALF = 3.5; // half the double line's thickness (2px + 3px + 2px)

  // ----- DOM ---------------------------------------------------------------
  const svg = mk("svg", { class: "hero-runner", "aria-hidden": "true" });
  frame.appendChild(svg);
  const world = mk("g", {}, svg);

  const tramp = mk("g", { class: "hero-runner__tramp" }, world);
  const trampLegL = mk("line", { class: "limb" }, tramp);
  const trampLegR = mk("line", { class: "limb" }, tramp);
  const trampBed = mk("path", { class: "limb" }, tramp);

  const fig = mk("g", {}, world);
  const body = mk("g", {}, fig);
  const hair = mk("path", { class: "limb hair" }, body);
  const legB = mk("line", { class: "limb" }, body);
  const armB = mk("line", { class: "limb" }, body);
  mk("ellipse", { class: "solid", cx: 0, cy: -7, rx: 2.8, ry: 3.8 }, body);
  const legF = mk("line", { class: "limb" }, body);
  const armF = mk("line", { class: "limb" }, body);
  mk("circle", { class: "solid", cx: 0.6, cy: -13, r: 2.6 }, body);

  const HIP = [0, -4.5];
  const SHOULDER = [0, -9.5];
  const line = (el, a, b) => {
    el.setAttribute("x1", a[0]); el.setAttribute("y1", a[1]);
    el.setAttribute("x2", b[0]); el.setAttribute("y2", b[1]);
  };

  // ----- poses -------------------------------------------------------------
  // Local coords: feet at (0,0), up is -y, facing +x. Each pose gives
  // feet/hands, a forward lean, a vertical squash, a hair tip and a bob.
  const STAND_LEGS = [[-1.3, 0], [1.3, 0]];
  const POSES = {
    stand: () => ({ legs: STAND_LEGS, arms: [[-1.8, -5.5], [1.8, -5.5]], hair: [-3.5, -9.5] }),
    run: (p) => {
      const s = Math.sin(p), c = Math.cos(p);
      return {
        legs: [[s * 3, -Math.max(0, c) * 1.6], [-s * 3, -Math.max(0, -c) * 1.6]],
        arms: [[-s * 2.6, -6.5], [s * 2.6, -6.5]],
        lean: 12, hair: [-7.5, -12.5 + Math.sin(p * 1.5) * 0.8], bob: -Math.abs(s) * 0.8,
      };
    },
    walk: (p) => {
      const s = Math.sin(p);
      return {
        legs: [[s * 2, -Math.max(0, Math.cos(p)) * 0.8], [-s * 2, -Math.max(0, -Math.cos(p)) * 0.8]],
        arms: [[-s * 1.6, -5.8], [s * 1.6, -5.8]],
        lean: 4, hair: [-5, -10.5 + Math.sin(p) * 0.4], bob: -Math.abs(s) * 0.4,
      };
    },
    limp: (p) => {
      const s = Math.sin(p);
      return {
        legs: [[s * 2, 0], [-s * 1.2, -0.2]],
        arms: [[-1.4, -5], [2.6, -6.8]],
        lean: s < 0 ? 12 : 5, hair: [-4, -10], bob: s < 0 ? Math.abs(s) * 1.1 : 0,
      };
    },
    air: (vy) => ({
      legs: [[-1.5, -2.2], [1.8, -1.6]],
      arms: [[-3.2, -12], [3.2, -12.5]],
      lean: 6, hair: vy < 0 ? [-3.5, -8] : [-3, -17],
    }),
    tuck: () => ({ legs: [[-1.8, 0], [1.8, 0]], arms: [[-2.6, -5], [2.6, -5]], squash: 0.72, hair: [-3.5, -8.5] }),
    cheer: (p) => ({
      legs: STAND_LEGS,
      arms: [[-3.2 + Math.sin(p) * 0.9, -15.5], [3.2 - Math.sin(p) * 0.9, -15.5]],
      hair: [-3.5, -10 + Math.sin(p) * 0.6],
    }),
    scratch: (p) => ({ legs: STAND_LEGS, arms: [[-1.8, -5.5], [1.4 + Math.sin(p) * 0.6, -14.8]], lean: -4, hair: [-3.5, -9.5] }),
    pull: () => ({ legs: [[-1.8, 0], [1.6, 0]], arms: [[3.6, -8], [4.2, -7]], lean: 14, hair: [-4, -10] }),
    look: (p) => ({ legs: [[-1, 0], [1.4, 0]], arms: [[-3, -7.5], [-2.4, -6.5]], lean: 30 + Math.sin(p) * 3, hair: [-1, -7] }),
    flail: (p) => {
      const s = Math.sin(p), c = Math.cos(p);
      return { legs: [[-1.5 + s, -1], [1.8 - s, c * 0.6]], arms: [[-3 + s, -14.5], [3 - s, -14 + c]], hair: [-2, -18.5] };
    },
    lie: (p) => ({ legs: [[-1, 0.2], [1, 0]], arms: [[3.5, -11 + Math.sin(p) * 0.5], [3.2, -9.5]], lie: 1, hair: [-1, -16] }),
    getup: (k) => ({ legs: STAND_LEGS, arms: [[2.5, -7], [2.2, -6]], lie: 1 - k, lean: 10 * (1 - k), hair: [-2.5, -12 + 3 * k] }),
    flat: () => ({ legs: [[-2.6, 0], [2.6, 0]], arms: [[-4.2, -2.5], [4.2, -2.5]], squash: 0.38, hair: [-4.5, -4] }),
    shake: (p) => ({ legs: STAND_LEGS, arms: [[-3.4, -8.5], [3.4, -8.5]], lean: Math.sin(p) * 13, hair: [-3 + Math.sin(p) * 2.5, -11] }),
    brush: (p) => ({
      legs: STAND_LEGS,
      arms: [[-1.8, -5.5], [Math.sin(p) * 2.2, -6 + Math.cos(p) * 1.6]],
      lean: 14, hair: [-3, -9.5],
    }),
  };

  const draw = (st) => {
    const pose = POSES[st.pose](st.p);
    const lean = pose.lean || 0;
    const squash = pose.squash || 1;
    const lie = pose.lie || 0;
    // Lying = rotated 90deg forward about the feet, lifted so the body
    // rests on the line instead of half through it.
    const rot = lean + lie * (90 - lean);
    fig.setAttribute("transform", "translate(" + st.x.toFixed(2) + "," + (st.y + (pose.bob || 0) - lie * 2.8).toFixed(2) + ") scale(" + st.face + ",1)");
    body.setAttribute("transform", "rotate(" + rot.toFixed(1) + ") scale(1," + squash + ")");
    line(legB, HIP, pose.legs[0]);
    line(legF, HIP, pose.legs[1]);
    line(armB, SHOULDER, pose.arms[0]);
    line(armF, SHOULDER, pose.arms[1]);
    const h = pose.hair;
    hair.setAttribute("d", "M0.2,-15.4 Q" + (h[0] * 0.5).toFixed(2) + "," + (-15.8 + (h[1] + 15) * 0.2).toFixed(2) + " " + h[0].toFixed(2) + "," + h[1].toFixed(2));
  };

  const drawTramp = (tr) => {
    tramp.style.display = tr.scale > 0.01 && tr.alpha > 0.01 ? "" : "none";
    tramp.setAttribute("transform", "translate(" + tr.x + "," + tr.y + ") scale(" + tr.scale.toFixed(3) + ")");
    tramp.style.opacity = tr.alpha.toFixed(3);
    line(trampLegL, [-7.5, 0], [-6.5, -5]);
    line(trampLegR, [7.5, 0], [6.5, -5]);
    trampBed.setAttribute("d", "M-9,-5 Q0," + (-5 + tr.dip * 6).toFixed(2) + " 9,-5");
  };

  // ----- the story -----------------------------------------------------------
  let seq = [];
  let total = 0;
  let geo = null;

  const build = () => {
    const fr = frame.getBoundingClientRect();
    const hero = (frame.closest(".hero") || frame.parentElement).getBoundingClientRect();
    const W = fr.width;
    const H = fr.height;
    const offL = fr.left - hero.left;
    svg.setAttribute("width", hero.width);
    svg.setAttribute("height", H + 2 * OVER);
    svg.style.left = -offL + "px";
    svg.style.top = -OVER + "px";
    world.setAttribute("transform", "translate(" + offL + "," + OVER + ")");

    const lineY = H / 2 - LINE_HALF;
    const bedY = lineY - 5;
    const TX = -30;
    const startX = -offL - 15;
    const endX = hero.width - offL + 15;
    seq = [];
    let at = 0;
    const marks = {};
    const mark = (name) => { marks[name] = at; };
    const add = (d, f) => { seq.push({ d, f }); at += d; };
    const lerp = (a, b, k) => a + (b - a) * k;
    // A ballistic hop from (x0,y0) up to apexY and down to (x1,y1).
    const hop = (x0, y0, x1, y1, apexY, poseFn) => {
      const v0 = Math.sqrt(2 * G * (y0 - apexY));
      const tu = v0 / G;
      const T = tu + Math.sqrt(2 * G * (y1 - apexY)) / G;
      add(T, (s, t) => {
        s.x = lerp(x0, x1, t / T);
        s.y = y0 - v0 * t + (G * t * t) / 2;
        poseFn(s, -v0 + G * t, t);
      });
    };
    const air = (s, vy) => { s.pose = "air"; s.p = vy; };

    // 1. run in from off-screen left
    add((-36 - startX) / 75, (s, t, k) => { s.tr.scale = 0; s.tr.alpha = 1; s.x = lerp(startX, -36, k); s.y = lineY; s.face = 1; s.pose = "run"; s.p = s.clock * 15; });
    // 2. try to jump the photo... bonk
    add(0.42, (s, t, k) => { s.x = lerp(-36, -4, k); s.y = lineY - 30 * (1 - (1 - k) * (1 - k)); s.pose = "air"; s.p = -1; });
    add(0.32, (s, t, k) => { s.x = lerp(-4, -8, k); s.y = lineY - 30 + 30 * k * k; s.pose = "flail"; s.p = s.clock * 30; });
    add(0.18, (s) => { s.x = -8; s.y = lineY; s.pose = "tuck"; });
    // back off and think about it
    add(1.1, (s, t, k) => { s.face = -1; s.x = lerp(-8, -46, k); s.pose = "walk"; s.p = s.clock * 11; });
    mark("left");
    add(1.1, (s) => { s.x = -46; s.y = lineY; s.face = 1; s.pose = "scratch"; s.p = s.clock * 18; s.tr.scale = 0; });
    // 3. produce a trampoline
    add(0.6, (s, t, k) => {
      s.pose = "pull";
      const e = Math.min(1, k * 1.4);
      s.tr.x = TX; s.tr.y = lineY; s.tr.dip = 0;
      s.tr.scale = e < 1 ? e * (1.25 - 0.25 * e) : 1;
    });
    add(0.35, (s) => { s.pose = "stand"; s.tr.scale = 1; });
    // 4. hop on, then bounce a bit higher each time
    hop(-46, lineY, TX, bedY, bedY - 12, air);
    const dip = (d) => add(d, (s, t, k) => { s.x = TX; s.y = bedY + Math.sin(Math.PI * k) * 3; s.tr.dip = Math.sin(Math.PI * k); s.pose = "tuck"; });
    [18, 36, 60].forEach((h) => {
      dip(0.16);
      hop(TX, bedY, TX, bedY, bedY - h, (s, vy) => { s.tr.dip = 0; air(s, vy); });
    });
    dip(0.2);
    // ...and over, onto the top of the photo
    hop(TX, bedY, 18, 0, -24, (s, vy) => { s.tr.dip = 0; air(s, vy); });
    add(0.16, (s) => { s.x = 18; s.y = 0; s.pose = "tuck"; });
    // 5. hooray (the trampoline is put away meanwhile)
    const cheerHop = () => hop(18, 0, 18, 0, -9, (s, vy, t) => { s.pose = "cheer"; s.p = s.clock * 20; });
    mark("top");
    cheerHop();
    cheerHop();
    add(0.9, (s, t, k) => { s.y = 0; s.pose = "cheer"; s.p = s.clock * 16; s.tr.alpha = 1 - k; });
    // 6. walk to the far edge and peer over
    add((W - 5 - 18) / 42, (s, t, k) => { s.tr.alpha = 0; s.x = lerp(18, W - 5, k); s.y = 0; s.pose = "walk"; s.p = s.clock * 11; });
    add(1.5, (s) => { s.pose = "look"; s.p = s.clock * 6; });
    add(0.3, (s) => { s.pose = "tuck"; });
    // 7. jump... and it hurts
    hop(W - 5, 0, W + 14, lineY, -10, (s, vy) => { if (vy < 2) { air(s, vy); } else { s.pose = "flail"; s.p = s.clock * 30; } });
    add(0.14, (s) => { s.x = W + 14; s.y = lineY; s.pose = "tuck"; });
    add(1.4, (s) => { s.pose = "lie"; s.p = s.clock * 10; });
    add(0.55, (s, t, k) => { s.pose = "getup"; s.p = k; });
    mark("right");
    add(1.1, (s) => { s.x = W + 14; s.y = lineY; s.face = 1; s.pose = "brush"; s.p = s.clock * 16; });
    // 8. limp off to the right, then a pause off-screen before it all repeats
    add((endX - (W + 14)) / 40, (s, t, k) => { s.x = lerp(W + 14, endX, k); s.y = lineY; s.pose = "limp"; s.p = s.clock * 7; });
    add(2, (s) => { s.x = endX + 40; s.pose = "stand"; });

    total = at;
    // Where she picks the story back up after being knocked onto a level
    // the story isn't on right now.
    geo = { W, lineY, checkpoints: { left: { x: -46, at: marks.left }, top: { x: 18, at: marks.top }, right: { x: W + 14, at: marks.right } } };
  };

  // The story's own state at time `time`, played from the start so fields
  // a segment doesn't set (it inherits them from earlier ones) are right.
  const storyAt = (time, into) => {
    let t = time;
    for (let i = 0; i < seq.length; i++) {
      if (t < seq[i].d || i === seq.length - 1) {
        seq[i].f(into, t, Math.min(1, t / seq[i].d));
        return into;
      }
      seq[i].f(into, seq[i].d, 1);
      t -= seq[i].d;
    }
    return into;
  };

  const state = { x: 0, y: 0, face: 1, pose: "stand", p: 0, clock: 0, tr: { x: -30, y: 0, scale: 0, alpha: 1, dip: 0 } };
  let elapsed = 0;
  let last = null;

  // ----- getting hit by the cursor ------------------------------------------
  let mouseX = -1e4;
  let mouseY = -1e4;
  document.addEventListener("mousemove", (e) => { mouseX = e.clientX; mouseY = e.clientY; });
  const HIT_RADIUS = 9;
  const DEBRIS_R = 4.5;
  let hop = null;  // { t, T, h } while hopping over debris

  // Debris (main.js's particles, page coordinates) vs the runner.
  const checkDebris = () => {
    const list = window.siteDebris;
    if (!list || !list.length) return;
    const fr = frame.getBoundingClientRect();
    const ox = fr.left + window.scrollX;
    const oy = fr.top + window.scrollY;
    const moving = state.pose === "run" || state.pose === "walk" || state.pose === "limp";
    let obstacleTop = Infinity;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const fx = p.x - ox;
      const fy = p.y - oy;
      const speed = Math.hypot(p.vx, p.vy);
      // A flying piece hits her (not mid-hop, not right after a hit).
      if (!hit && !hop && !cooldown && !p.settled && speed > 1.5) {
        const dx = fx - state.x;
        const dy = fy - (state.y - 8);
        if (Math.hypot(dx, dy) < DEBRIS_R + 6) {
          if (p.vy > 0 && fy < state.y - 11) {
            hit = { phase: "squish", t: 0 };
            p.vy = -Math.abs(p.vy) * 0.5;
            p.vx += (Math.random() - 0.5) * 3;
          } else {
            startHit(fx, Math.min(1.3, 0.6 + speed / 12));
            p.vx = -p.vx * 0.5;
            p.vy = -Math.abs(p.vy) * 0.4 - 1;
          }
          return;
        }
      }
      // Resting debris just ahead on her level: remember how high it's piled.
      if (moving && !hop && (p.settled || speed < 1)) {
        const ahead = (fx - state.x) * state.face;
        if (ahead > 2 && ahead < 16 && fy < state.y + 1 && fy > state.y - 30) {
          obstacleTop = Math.min(obstacleTop, fy - DEBRIS_R);
        }
      }
    }
    if (obstacleTop < Infinity) {
      const h = state.y - obstacleTop + 5;
      hop = { t: 0, T: Math.max(0.35, 2 * Math.sqrt((2 * h) / G)), h };
    }
  };
  let hit = null;       // null while the story plays
  let cooldown = 0;

  const startHit = (fromX, strength = 1) => {
    const dir = state.x >= fromX ? 1 : -1;
    hop = null;
    hit = {
      phase: "fly", t: 0,
      vx: dir * (70 + Math.random() * 40) * strength, vy: (-150 - Math.random() * 60) * strength,
    };
    state.face = -dir;  // knocked backwards, facing the cursor
    state.pose = "flail";
  };

  const stepHit = (dt) => {
    const h = hit;
    h.t += dt;
    const { W, lineY } = geo;
    if (h.phase === "fly") {
      const prevY = state.y;
      h.vy += G * dt;
      state.x += h.vx * dt;
      state.y += h.vy * dt;
      state.pose = "flail";
      state.p = state.clock * 30;
      const overPhoto = state.x > -3 && state.x < W + 3;
      if (overPhoto && h.vy > 0 && prevY <= 0.5 && state.y > 0) {
        // Came down onto the top of the photo.
        state.y = 0;
        h.phase = "land"; h.t = 0;
      } else if (overPhoto && state.y > 0.5) {
        // Never inside the photo: bounce off whichever side is nearer.
        state.x = state.x < W / 2 ? -3 : W + 3;
        h.vx *= -0.3;
      } else if (h.vy > 0 && state.y >= lineY) {
        state.y = lineY;
        h.phase = "land"; h.t = 0;
      }
    } else if (h.phase === "land") {
      state.pose = "tuck";
      if (h.t > 0.12) { h.phase = "lie"; h.t = 0; }
    } else if (h.phase === "lie") {
      state.pose = "lie"; state.p = state.clock * 10;
      if (h.t > 0.9) { h.phase = "getup"; h.t = 0; }
    } else if (h.phase === "squish") {
      state.pose = "flat";
      if (h.t > 0.55) { h.phase = "shakeOnly"; h.t = 0; }
    } else if (h.phase === "shakeOnly") {
      // Squished in place: shake it off and carry straight on.
      state.pose = "shake"; state.p = state.clock * 40;
      if (h.t > 0.7) { hit = null; cooldown = 0.8; return; }
    } else if (h.phase === "getup") {
      state.pose = "getup"; state.p = Math.min(1, h.t / 0.5);
      if (h.t > 0.5) { h.phase = "shake"; h.t = 0; }
    } else if (h.phase === "shake") {
      state.pose = "shake"; state.p = state.clock * 40;
      if (h.t > 0.6) {
        // Head back to the story: same level -> walk to where it is now;
        // different level -> the checkpoint for the level she's on.
        const target = storyAt(elapsed, { ...state, tr: { ...state.tr } });
        const onTopNow = state.y <= 0.5;
        const storyOnSameLevel = Math.abs(target.y - state.y) < 1 && target.pose !== "air" && target.pose !== "flail";
        if (storyOnSameLevel) {
          h.toX = target.x; h.resumeAt = elapsed;
        } else {
          const cp = geo.checkpoints[onTopNow ? "top" : state.x < W / 2 ? "left" : "right"];
          h.toX = cp.x; h.resumeAt = cp.at;
        }
        h.phase = "walk"; h.t = 0;
      }
    } else if (h.phase === "walk") {
      const dx = h.toX - state.x;
      if (Math.abs(dx) < 1) {
        state.x = h.toX;
        elapsed = h.resumeAt;
        hit = null;
        cooldown = 0.8;
        return;
      }
      state.face = dx > 0 ? 1 : -1;
      state.x += Math.sign(dx) * Math.min(Math.abs(dx), 45 * dt);
      state.pose = "walk"; state.p = state.clock * 11;
    }
  };

  const frameTick = (now) => {
    if (last === null) last = now;
    // Clamp the step so returning to a background tab doesn't skip ahead.
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.clock += dt;
    if (hit) {
      stepHit(dt);
    } else {
      elapsed = (elapsed + dt) % total;
      let t = elapsed;
      for (let i = 0; i < seq.length; i++) {
        if (t < seq[i].d || i === seq.length - 1) {
          seq[i].f(state, t, Math.min(1, t / seq[i].d));
          break;
        }
        t -= seq[i].d;
      }
      cooldown = Math.max(0, cooldown - dt);
      if (!cooldown) {
        const fr = frame.getBoundingClientRect();
        if (Math.hypot(mouseX - fr.left - state.x, mouseY - fr.top - (state.y - 8)) < HIT_RADIUS) startHit(mouseX - fr.left);
      }
    }
    if (!hit || hit.phase === "walk") checkDebris();
    if (hop) {
      // Hopping over debris: an arc layered on top of wherever the story
      // (or the walk back) puts her.
      hop.t += dt;
      if (hop.t >= hop.T) hop = null;
    }
    if (hop) {
      const k = hop.t / hop.T;
      draw({ ...state, y: state.y - 4 * hop.h * k * (1 - k), pose: "air", p: k < 0.5 ? -1 : 1 });
    } else {
      draw(state);
    }
    drawTramp(state.tr);
    requestAnimationFrame(frameTick);
  };

  const start = () => {
    build();
    requestAnimationFrame(frameTick);
  };
  // Measure once the photo has its size.
  const img = frame.querySelector("img");
  if (img && !img.complete) img.addEventListener("load", start, { once: true });
  else start();

  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { build(); elapsed = 0; hit = null; hop = null; }, 200);
  });
})();
