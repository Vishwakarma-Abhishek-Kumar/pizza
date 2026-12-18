/* PIZZA FLY-THROUGH (Plan C). Built on the skill's fly_through example: one camera move handed to the next with smooth tracks.
   0-4.6 s   slow half-orbit, high to lower, while the toppings land one after another: sauce, mozzarella, salami, basil
   4.2-5.5 s the orbit eases out and the far slice lifts like a drawbridge, hinged at its crust
   4.6-7 s   the camera pushes over the pizza and dives slowly through the open gap
   7-8 s     under the pizza it turns up and settles: the raised slice, dark against the light
   The pizza is built giant (12.3 m across) so the camera fits through the gap; it still reads as an ordinary pizza because nothing else gives scale.
   The raised slice leaves the frame for a moment during the dive: CHECK reports it, and it is planned. */
const { sin, cos, hypot, atan2, sqrt, floor, min, abs } = Math;
const Hp = 7;                                                                        // height of the pizza on its wire stand
const S = new Scene("pizza_fly_through", { total: 8, sky: "#F2DDBE", fog: [45, 160], sun: [25, 0, 0], lens: 32,
  fill: [[[60, 0, 90], .35, "#FFF1DC"]] });                                         // sun from behind the far slice, fill from the side: the raised slice stays dark
const rn = new Random(7);
const COL = { dough: "#E8C48A", bottom: "#A8723A", crust: "#C98A45", sauce: "#C8321E", mozz: "#FBF3DC", salami: "#8A1E35", basil: "#2F9A3E", rack: "#2B2D33", floor: "#5E6470" };

// ---- world: a slate floor (a grid, so the fog stays right) and a stand with one post and open spokes, none under the lifting slice
field(S, "floor", 160, 80, () => 0, COL.floor, { solid: false });
S.cyl(1.6, .2, [0, 0, .1], COL.rack); S.cyl(.3, Hp - .3, [0, 0, (Hp - .3) / 2], COL.rack);
for (const a of [-150, -30, 30, 90, 150]) S.box([5.4, .12, .1], [2.7 * cos(rad(a)), 2.7 * sin(rad(a)), Hp - .27], COL.rack, { rot: [0, 0, rad(a)] });

// ---- the pizza: 8 slices. Each slice turns on a hinge under the outer edge of its crust. Slice 0 (towards -Y) is the one that lifts
const N = 8, W = rad(45), GAP = rad(.35), LIFT = 0, HX = 6.15, HZ = -.2;
const sweep = (key, prof, n, col, o) => {                                            // a 2D profile [r, z] swept around one slice
  const a0 = -W / 2 + GAP, a1 = W / 2 - GAP, P = prof.length, vs = [], fs = [];
  for (let k = 0; k <= n; k++) { const a = lerp(a0, a1, k / n); for (const [r, z] of prof) vs.push([r * cos(a), r * sin(a), z]); }
  for (let k = 0; k < n; k++) for (let i = 0; i < P; i++) fs.push([k * P + i, k * P + (i + 1) % P, (k + 1) * P + (i + 1) % P, (k + 1) * P + i]);
  fs.push(range(P), range(n * P, n * P + P).reverse()); return S.mesh(key, vs, fs, col, o);
};
const rim = range(12).map(i => [5.6 + .55 * cos(TAU * i / 12), .18 + .38 * sin(TAU * i / 12)]);
const slices = range(N).map(k => {
  const ang = rad(-90 + 45 * k), E = S.empty("slice" + k, [0, 0, Hp], null, [0, 0, ang]), H = S.empty("hinge" + k, [HX, 0, HZ], E), o = { parent: H, loc: [-HX, 0, -HZ] };
  sweep("dough", [[0, -.15], [5.45, -.15], [5.45, .15], [0, .15]], 12, COL.dough, o);
  sweep("bottom", [[0, -.165], [5.45, -.165], [5.45, -.145], [0, -.145]], 12, COL.bottom, { ...o, solid: false });   // baked underside, darker
  sweep("crust", rim, 16, COL.crust, { ...o, soft: true });
  const sauce = sweep("sauce", [[0, .14], [5.15, .14], [5.15, .2], [0, .2]], 12, COL.sauce, { ...o, solid: false });
  return { E, H, ang, sauce };
});
const hero = S.empty("hero", [3.6 - HX, 0, .3 - HZ], slices[LIFT].H);                // middle of the lifting slice: the subject

// ---- toppings: scattered, but never across the two cuts of the lifting slice, so nothing is left floating over the gap
const cuts = [rad(-112.5), rad(-67.5)];
const toCut = (x, y) => Math.min(...cuts.map(c => { const dx = cos(c), dy = sin(c); return x * dx + y * dy > 0 ? abs(dx * y - dy * x) : hypot(x, y); }));
const scatter = (n, rMax, rho, gap) => {
  const out = [];
  for (let i = 0; out.length < n && i < 20000; i++) {
    const r = rMax * sqrt(rn.random()), a = rn.uniform(-PI, PI), x = r * cos(a), y = r * sin(a);
    if (toCut(x, y) > rho + .12 && out.every(p => hypot(p[0] - x, p[1] - y) > gap)) out.push([x, y]);
  }
  return out;
};
const onSlice = ([x, y], z) => {                                                     // world spot on the pizza -> its slice, and the spot in that slice's hinge frame
  const a = atan2(y, x), k = ((floor((a - cuts[0]) / W) % N) + N) % N, s = slices[k], r = hypot(x, y), b = a - s.ang;
  return { s, p: [r * cos(b) - HX, r * sin(b), z - HZ], yaw: rn.uniform(0, TAU), ph: rn.uniform(0, TAU) };
};
const timed = (list, t0, span, make) => list.map((q, i) => { const o = onSlice(q, 0); o.t0 = t0 + span * i / Math.max(1, list.length - 1); o.ob = make(o.s.H); return o; });
const blobs = timed(scatter(14, 4.4, 1.1, 1.7), 1.05, .85, H => S.ball(1, [0, 0, 0], COL.mozz, { parent: H, solid: false }));
const salami = timed(scatter(11, 4.5, .62, 1.45), 2.0, .85, H => S.cyl(.62, .1, [0, 0, 0], COL.salami, { parent: H, solid: false, seg: 20 }));
const basil = timed(scatter(7, 4.2, .85, 1.6), 3.0, .45, H => S.ball(1, [0, 0, 0], COL.basil, { parent: H, solid: false, scale: [.8, .36, .06] }));

// ---- camera: one orbit that keeps going as a straight push across the centre and down through the gap.
// a = angle around the pizza (0 = +Y side), r = distance from the centre axis (negative = past the centre), h = height over the pizza
const camA = Track([0, -150], [4.6, 0], { hold: true });
const camR = Track([0, 12], [4.6, 9], [6.0, -2.6], [6.8, -3.6], [7.6, -2.9], { hold: true });   // keys end at 7.6 s: the last beat is a settled picture
const camH = Track([0, 15], [4.6, 9], [6.0, 2.9], [6.8, -.3], [7.6, -2.8], { hold: true });
const look = Track([4.0, [0, -1, Hp]], [5.4, [0, -5, Hp + 2]], [6.4, [0, -7.5, 5.6]], [7.7, [0, -6.6, 9.6]], { hold: true });
const lens = Track([0, 32], [4.6, 28], [6.0, 20], [7.0, 17], [7.6, 15], { hold: true }), roll = Track([0, 0], [4.6, -.02], [6.4, .04], [7.6, 0], { hold: true });

function update(s, t) {
  const k = ramp(s, .15, 1.35); for (const sl of slices) place(sl.sauce, null, null, [k, k, 1]);                         // sauce spreads from the centre
  for (const b of blobs) {                                                                                               // mozzarella drops, then melts flat
    const u = (s - b.t0) / .35, q = ramp(s, b.t0 + .33, b.t0 + .7), sxy = lerp(.7, 1.12, q), sz = lerp(.6, .16, q); b.ob.visible = u > 0;
    place(b.ob, add(b.p, [0, 0, .2 + (sz - .16) + 5.5 * (1 - clamp(u) ** 2)]), [0, 0, b.yaw], [sxy, sxy, sz]);
  }
  for (const m of salami) { const u = clamp((s - m.t0) / .38); m.ob.visible = s > m.t0; place(m.ob, add(m.p, [0, 0, .36 + 5 * (1 - u * u)]), [2.6 * (1 - u), 0, m.yaw]); }
  for (const l of basil) {                                                                                               // basil flutters down like a leaf
    const u = clamp((s - l.t0) / .8), e = 1 - u; l.ob.visible = s > l.t0;
    place(l.ob, add(l.p, [.7 * sin(u * 8 + l.ph) * e, .4 * cos(u * 7 + l.ph) * e, .43 + 4.5 * (1 - smooth(u))]), [.6 * sin(u * 10 + l.ph) * e, .4 * cos(u * 9) * e, l.yaw + 1.2 * e]);
  }
  place(slices[LIFT].H, null, [0, rad(100) * ramp(s, 4.2, 5.5), 0]);                                                    // the drawbridge
  const a = rad(camA(t)), r = camR(t), pos = [r * sin(a), r * cos(a), Hp + camH(t)];
  return [pos, mix([0, 0, Hp], look(t), ramp(t, 3.6, 4.8)), roll(t), lens(t)];
}
S.bake(update, { smooth: .3 });
S.finish({ subject: hero });
