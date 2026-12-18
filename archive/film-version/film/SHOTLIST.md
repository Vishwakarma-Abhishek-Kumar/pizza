# Forno Felice — film shot list for Google Veo (Flow)

The website plays this film frame by frame as the visitor scrolls. Everything on screen
(headline, nav, stage bar) is laid over the footage by the site, so **the footage itself
must contain no text, logos or UI**.

The page copies the reference video's format and look: white seamless studio, clay
stop-motion chefs, near-photoreal food, one giant pizza built in front of a locked camera,
a dark fire-ring bake, a pizza-box finale. The brand, the three chefs and every line of
copy are our own. Do not prompt for "Pizzetti" or for the chefs from the reference video.

---

## 1. Rules that keep the film seamless

1. **One camera, never moving.** Every shot is a locked-off tripod shot from the same
   slightly elevated three-quarter angle. Scrubbing then flows from shot to shot with no cut.
2. **Chain the shots.** Start each shot from the last frame of the previous one
   (in Flow: *Frames to Video* with the previous clip's last frame as the first frame,
   or *Extend*). Shot 01 starts from the hero still you make in step 3.
3. **Same three chefs every time.** Add the character sheet (step 3) as an *Ingredient*
   to every generation, and paste the style block (section 2) into every prompt.
4. **Leave the upper-left quarter of the frame empty white.** The headline sits there.
5. **Keep the main action near the centre.** Phones show a tall crop from the middle of
   the frame (about 45 % of its width).
6. **16:9, 1080p if available, no camera shake, no cuts inside a shot.**
7. Audio is ignored; the site plays silently.

## 2. Style block (paste into every prompt)

> Stop-motion claymation, handcrafted plasticine figures with visible fingerprint texture,
> soft studio lighting, pure white seamless background, shallow depth of field,
> near-photoreal food, warm natural colours, static locked-off camera, slightly elevated
> three-quarter view, 16:9, no text, no logos.

## 3. Before the shots: the cast

Generate these as **images** first (in Flow, or any image model), pick the best, and reuse
them as Ingredients for every video.

**Character sheet prompt**

> Character turnaround sheet of three tiny claymation pizza chefs standing side by side on
> a pure white background, front view, full body, even lighting.
> (1) NONNA PINA: a small, round grandmother chef, grey hair in a bun under a short white
> chef cap, round red-framed glasses, rosy cheeks, flour-dusted red-and-white striped apron
> over chef whites, holding a wooden spoon.
> (2) TITO: a lanky teenage apprentice, ginger curly hair, freckles, an oversized white toque
> that slips over his eyebrows, green neckerchief, sleeves rolled up, white sneakers.
> (3) BRUNO: a big broad-shouldered pizzaiolo, bald head, short black beard, red bandana
> tied on his head instead of a toque, short-sleeved chef whites, small tomato tattoo on his
> forearm.
> Stop-motion claymation, plasticine texture, no text.

**Hero still prompt** (becomes the first frame of shot 01)

> Nonna Pina, Tito and Bruno from the reference sheet stand in a row on the right half of
> the frame on a pure white seamless studio floor, posing proudly, Bruno with arms crossed,
> Tito leaning on a giant wooden pizza peel, Nonna pointing her wooden spoon at the camera.
> The left half of the frame is empty white space. [style block]

**Box still prompt** (optional end frame for shot 13)

> A giant kraft-paper pizza box, lid closed, centred on a white studio floor; Nonna Pina
> sits on the lid waving, Tito and Bruno lean against it. Plain lid, no printing. [style block]

## 4. The shots

Each Veo clip is 8 seconds. The site uses the best 4–6 seconds of each (you set the in and
out points in `film/shots.json`). Save each clip with the file name shown.

| # | File | Stage bar | Headline on screen |
|---|------|-----------|--------------------|
| 01 | `01-hero.mp4` | — | Good times. / *Great pizza.* |
| 02 | `02-experience.mp4` | — | Not just pizza. / *It's an experience.* |
| 03 | `03-dough.mp4` | Dough | First, the / *dough.* |
| 04 | `04-stretch.mp4` | Dough | Stretch it / *by hand.* |
| 05 | `05-no-pin.mp4` | Dough | Rolling pin? / *Not here.* |
| 06 | `06-sauce.mp4` | Sauce | Then the / *sauce.* |
| 07 | `07-cheese.mp4` | Cheese | Cheese, / *generously.* |
| 08 | `08-toppings.mp4` | Pepperoni | Now the / *good stuff.* |
| 09 | `09-oven.mp4` | Bake | Into the / *fire.* |
| 10 | `10-bake.mp4` | Bake | Ninety / *seconds.* |
| 11 | `11-basil.mp4` | Basil | Basil, / *then bliss.* |
| 12 | `12-slice.mp4` | Basil | Go on. / *Take a slice.* |
| 13 | `13-box.mp4` | Box | Craving something / *delicious?* |

### 01 — Hero (first frame: hero still)
> The three chefs stand on the right half of the frame. Bruno uncrosses his arms and cracks
> his knuckles, Tito's oversized toque slides over his eyes and he pushes it back up, Nonna
> taps her wooden spoon on her palm and looks up toward the top of the frame. Left half stays
> empty white. [style block]

### 02 — The dough arrives
> A giant, soft, raw pizza dough ball drops from above into the centre of the frame and lands
> with a squashy bounce; flour puffs up. The three chefs jump back in surprise, then walk
> toward it, Nonna leading. Upper-left quarter stays empty. [style block]

### 03 — Kneading
> Bruno climbs onto the giant dough ball and kneads it with his whole body, pressing and
> folding; the dough squashes and rebounds. Tito bounces off its side and lands on his back;
> Nonna dusts flour over everything with her spoon. Dough stays centred. [style block]

### 04 — Stretching
> The three chefs grab the edge of the dough at three points and walk backwards, stretching
> it from a ball into a wide, flat round pizza base with a puffy rim. The base ends up filling
> the lower-middle of the frame. Upper-left quarter empty. [style block]

### 05 — No rolling pin
> Tito proudly wheels in a huge wooden rolling pin toward the dough. Nonna steps in front of
> him, wags her finger, and confiscates the rolling pin by hooking it with her wooden spoon;
> Tito sulks. Bruno laughs in the background. [style block]

### 06 — Sauce
> Bruno tips a giant metal ladle and pours rich red tomato sauce onto the centre of the base;
> Nonna spreads it in a spiral with the back of a ladle; Tito slips on the sauce and slides.
> The base ends evenly covered with sauce, leaving a clean rim. [style block]

### 07 — Cheese
> The chefs carry big torn pieces of fresh white mozzarella like pillows and drop them across
> the sauce; one lands on Tito's head and he wears it like a hat. Even spacing of cheese
> by the end. [style block]

### 08 — Pepperoni
> Tito rolls giant pepperoni slices across the pizza like wheels; Bruno flips them into place
> like frisbees; Nonna straightens each one with her spoon. Pizza ends covered in evenly spaced
> pepperoni. [style block]

### 09 — Into the fire
> The studio lights dim to darkness; a warm orange glow rises around the pizza. The three
> chefs duck behind the raised crust and peek over it. Background fades from white to deep
> charcoal brown by the end. [style block, but: dark background]

### 10 — Bake (dark)
> On a near-black background, a ring of real flames flickers around the giant pizza; the
> crust puffs and gets leopard-spotted char, the mozzarella melts and bubbles, the pepperoni
> curls into crispy cups. The chefs are not visible. End on the glowing baked pizza.
> Stop-motion claymation figures absent, photoreal fire and food, static camera, 16:9, no text.

### 11 — Basil
> The lights come back up to a pure white studio. The pizza is golden and bubbling. Nonna,
> slightly singed but proud, places one large fresh basil leaf in the centre with both hands;
> Tito and Bruno scatter more leaves. [style block]

### 12 — Take a slice
> Bruno and Tito grab one slice and pull it outward; a long stretchy string of melted mozzarella
> forms; Tito ends up dangling from the cheese string while Bruno holds the slice. Nonna shakes
> her head. [style block]

### 13 — The box (optional end frame: box still)
> A giant kraft pizza box slides in from the right; the chefs push the pizza inside and close
> the lid; Nonna climbs onto the lid and waves at the camera. End on the closed plain box
> centred. Upper-left quarter empty. [style block]

## 5. Menu images (five stills, 1:1)

One per pizza, same studio and style. Save as `film/menu/<id>.png`.

| Id | Prompt |
|----|--------|
| `margherita` | A whole Neapolitan margherita pizza, puffy leopard-spotted crust, San Marzano tomato, torn fior di latte, fresh basil, three-quarter top view on a pure white seamless background; Nonna Pina stands beside it holding a basil leaf. [style block, 1:1] |
| `pepperoni` | A whole Neapolitan pepperoni pizza with crispy curled pepperoni cups and melted mozzarella; Bruno stands beside it arms crossed. [style block, 1:1] |
| `four-cheese` | A whole white four-cheese pizza: mozzarella, gorgonzola, fontina and parmigiano melting together, no tomato sauce; Tito peeks over the crust. [style block, 1:1] |
| `veggie` | A whole veggie supreme pizza with roasted peppers, red onion, mushrooms, black olives and cherry tomatoes; Nonna and Tito carrying a mushroom. [style block, 1:1] |
| `spicy` | A whole spicy Italian pizza with 'nduja, salami, Calabrian chillies and a honey drizzle; Bruno fanning his mouth. [style block, 1:1] |

## 6. Hand-off and build

1. Put the clips in `film/clips/` and the menu stills in `film/menu/`, named as above.
2. Open `film/shots.json` and set `in` and `out` (seconds) for each clip to the part you
   want. Optional `phoneX` (0–1) moves the phone crop left or right for that shot.
3. Run `npm run film`. It cuts every clip into WebP frames for desktop (1280×720) and phones
   (576×720), converts the menu stills, and writes `src/film/manifest.json`.
4. Reload the site. Captions, the stage bar and the scroll length follow the new footage.
