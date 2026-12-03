# Roadmap

The foreman turns the first unfinished milestone into issues. Tick items off as their PRs merge.
The maintainer edits this file to steer the factory.

## M1 Foundation ✅
- [x] Data schema with mandatory citations, source register, validator
- [x] Wikidata importer: 41 coarse Overlord/Neptune events, all `unreviewed`
- [x] Map, timeline scrubber, event panel with numbered sources, "Sources & method" dialog
- [x] CI, data gate, automerge, Azure Static Web Apps via Bicep, agent roles

## M2 D-Day beaches in depth ✅
- [x] Fix the five beach records: real summaries, `parent` → a new "D-Day landings (Neptune assault phase)" event, `kind: landing`
- [x] Omaha Beach in depth (#52): polygon for the beach, sector events (Charlie, Dog Green/White/Red, Easy Green/Red, Fox Green/Red) at zoom ≥ 12, landing times, assaulting units, casualty ranges, modern places (Normandy American Cemetery, Overlord Museum, Les Braves memorial, surviving WN strongpoints)
- [x] Pointe du Hoc (2nd and 5th Ranger Battalions)
- [x] Utah Beach in depth (same depth as Omaha)
- [x] Gold, Juno and Sword: beach polygons, sectors, assaulting divisions, casualties (Canadian and UK official histories)
- [x] Airborne: Operation Tonga (Pegasus Bridge, Merville Battery), US 82nd and 101st drop zones, Sainte-Mère-Église
- [x] Verify or replace the US Army CMH source URLs (the site blocks automated fetching): closed in #3: links dead, other sources used

## M3 Campaign accuracy ✅
- [x] Fix known Wikidata import errors (#61, #70): Operation Totalize placed at Caen centre; Normandy landings end date 29 Aug; Battle of Graignes date; Operation Atlantic date
- [x] Battle for Cherbourg, Carentan, Caen operations (Epsom, Charnwood, Goodwood, Totalize, Tractable), Operation Cobra (missing from Wikidata import), Falaise Pocket: curated with official histories
- [x] Representative points → approximate areas or axes of advance where sources allow (#81, #87, #94; the rest stay points where no source supports a shape, see #95)
- [x] Civilian toll in Normandy (#72) (e.g. bombing of Caen, Saint-Lô), with equal care
- Issues for the items above: #45 Battle of Cherbourg in depth; #46 Battle for Caen part 1 (Perch, Martlet, Epsom, Windsor, Jupiter); #47 Battle for Caen part 2 (Charnwood, Goodwood, Atlantic, Spring); #48 Operation Cobra and Operation Bluecoat; #49 Falaise Pocket (Totalize, Tractable, Corridor of Death)

## M4 Experience
- [x] Deep links (#69): `?event=omaha-beach&date=1944-06-06&z=12` (shareable URLs)
- [x] Search and filters (#86) (kind, side, review status)
- [x] Selecting an event moves the timeline into its date range; keyboard navigation on the timeline (#74)
- [ ] Then and now: a swipe comparison of historical aerial photography against the modern map. Partly done: the basemap selector offers IGN 1950–65, 1965–80 and 1980–95 aerial mosaics (#39); the side-by-side swipe is still open
- [x] Clustering and declutter at low zoom; panel must not cover the selected marker (#76)
- [ ] Accessibility pass (keyboard, screen reader labels, contrast) (PR #93 awaiting the maintainer's merge); dark-mode map style done (#24, #28)
- [x] Code-split MapLibre (bundle > 500 kB; initial JS 374 → 80 kB gzipped, #92)
- [x] Let `modern` entries carry cited `facts` (e.g. the Normandy American Cemetery's burials and Wall of the Missing). Schema #90, first data #96
- [x] Upgrade GitHub Actions off Node 20 (#89) (`actions/checkout`, `actions/setup-node`, `azure/login`, `actions/upload-artifact`); GitHub warns they are deprecated

## M5 The whole war, as a skeleton
The full 1939–45 timeline, quickly: coarse events from Wikidata, honestly labelled `unreviewed`, which later milestones deepen.
Chosen by the maintainer (option 5 of the M5 brainstorm, before option 1 = M6).
- [ ] App spans the whole war: a 1939–45 timeline that can zoom between years, months and days; a theatre picker (Western Europe, Eastern Front, Mediterranean and North Africa, Pacific, others as the data needs) in the URL; a theatre-aware scope label and default view instead of "Normandy, 1944"
- [ ] Data scales: events split or loaded per theatre so the first load stays small with thousands of records
- [ ] Generalise the Wikidata importer to the whole war: WW2 battles and operations with coordinates and dates, a theatre for each, `unreviewed`, never overwriting curated records; dry-run report before writing
- [ ] Import the skeleton theatre by theatre. Checks are mechanical at this scale: every imported value re-queried from Wikidata, plus a manual spot check; records stay `unreviewed`
- [ ] Imagery beyond France: a satellite or aerial source for areas IGN doesn't cover. Licence decision for the maintainer

## M6 Western Front, continued (in depth, like Normandy)
In chronological order; each campaign gets the Normandy treatment (sourced records, shapes, images, present-day places).
- [ ] Operation Dragoon, southern France (Aug 1944): still in France, so IGN imagery applies
- [ ] Brittany and the Channel ports (Brest, Le Havre, Boulogne, Calais; Aug–Sep 1944)
- [ ] Liberation of Paris (Aug 1944): in depth (currently a single imported point)
- [ ] Operation Market Garden (Sep 1944)
- [ ] Battle of the Bulge (Dec 1944–Jan 1945)
- [ ] Rhine crossings and the advance into Germany (1945)
