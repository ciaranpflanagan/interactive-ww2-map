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
- [x] Then and now (finished under M7, #162): a swipe comparison of historical aerial photography against the modern map. The basemap selector offers IGN 1950–65, 1965–80 and 1980–95 aerial mosaics (#39); the swipe followed in #162
- [x] Clustering and declutter at low zoom; panel must not cover the selected marker (#76)
- [x] Accessibility pass (keyboard, screen reader labels, contrast) (#93); dark-mode map style done (#24, #28)
- [x] Code-split MapLibre (bundle > 500 kB; initial JS 374 → 80 kB gzipped, #92)
- [x] Let `modern` entries carry cited `facts` (e.g. the Normandy American Cemetery's burials and Wall of the Missing). Schema #90, first data #96
- [x] Upgrade GitHub Actions off Node 20 (#89) (`actions/checkout`, `actions/setup-node`, `azure/login`, `actions/upload-artifact`); GitHub warns they are deprecated

## M5 The whole war, as a skeleton
The full 1939–45 timeline, quickly: coarse events from Wikidata, honestly labelled `unreviewed`, which later milestones deepen.
Chosen by the maintainer (option 5 of the M5 brainstorm, before option 1 = M6).
- [x] App spans the whole war (#103, #123, #137): a 1939–45 timeline that can zoom between years, months and days; a theatre picker (Western Europe, Eastern Front, Mediterranean and North Africa, Pacific, others as the data needs) in the URL; a theatre-aware scope label and default view instead of "Normandy, 1944"
- [x] Data scales (#123): events split or loaded per theatre so the first load stays small with thousands of records
- [x] Generalise the Wikidata importer to the whole war: WW2 battles and operations with coordinates and dates, a theatre for each, `unreviewed`, never overwriting curated records; dry-run report before writing
- [x] Import the skeleton theatre by theatre. Checks are mechanical at this scale: every imported value re-queried from Wikidata, plus a manual spot check; records stay `unreviewed`
  - [x] Western Europe (#128)
  - [x] Eastern Front (#133)
  - [x] Mediterranean and North Africa (#145, #148)
  - [x] Pacific (#146, #155)
  - [x] Atlantic and other theatres (#161)
- [ ] Imagery beyond France: a satellite or aerial source for areas IGN doesn't cover. Licence decision for the maintainer (#106)

## M6 Western Front, continued (in depth, like Normandy)
In chronological order; each campaign gets the Normandy treatment (sourced records, shapes, images, present-day places).
- [x] Operation Dragoon, southern France (Aug 1944): still in France, so IGN imagery applies
- [x] Brittany and the Channel ports (Brest, Le Havre, Boulogne, Calais; Aug–Sep 1944) (#120, #119)
- [x] Liberation of Paris (Aug 1944): in depth (#118)
- [ ] Operation Market Garden (Sep 1944): main records, key actions, museums and the Eindhoven, Best and Veghel actions done (#126, #138, #149); drop and landing zones as areas still open (only if a cited map places them)
- [x] Battle of the Bulge (Dec 1944–Jan 1945) (#144, #157): includes Nordwind, Bodenplatte and present-day places
- [x] Rhine crossings and the advance into Germany (1945) (#150, #156): Rhine crossings, Ruhr Pocket, Elbe link-up, camp liberations and German surrenders in the west

## M7 North Africa and Italy (in depth), plus "Then and now"
Chosen by the maintainer: option 3 of the M5 brainstorm (a second theatre in depth), with the M4 swipe finished alongside.
Builds on the Mediterranean skeleton (#145). In chronological order, each campaign gets the Normandy treatment.
Preferred sources: the UK Official History (*The Mediterranean and Middle East*), the US Army CMH Mediterranean Theater
volumes, the official histories of Australia, New Zealand, Canada and South Africa; named historians by page.
- [x] Then and now (#162): a side-by-side swipe of historical aerial imagery against the modern map (finishes M4; France only until #106 is decided)
- [x] Western Desert, 1940–41: Operation Compass, the siege of Tobruk, Operation Crusader (#166)
- [x] Gazala and the First Battle of El Alamein (1942) (#168)
- [x] Second Battle of El Alamein (Oct–Nov 1942) (#171)
- [x] Operation Torch and the Tunisian campaign, including Kasserine Pass (Nov 1942–May 1943) (#172)
- [x] Sicily: Operation Husky (Jul–Aug 1943) (#175)
- [x] Mainland Italy: Salerno (Avalanche) and the Volturno line (Sep–Oct 1943) (#176)
- [x] Anzio and Monte Cassino (Jan–May 1944) (#182)
- [x] Rome to the Gothic Line, and the final offensive in Italy (1944–45) (#180, #188)
- [x] Civilian toll and atrocities in the theatre, with the same care as battles (e.g. bombing of Naples, Marzabotto) (#181)

## M8 The Battle of the Atlantic (and the war at sea), made visual
Chosen by the maintainer. The sea war is the longest campaign of the war, but on a map it is "dots on blue". The goal is
to make it readable *as a map*: movement over time, the areas that mattered, and the scale of losses, all cited.

### Map features (build first; data slices use them)
- [x] **Timed tracks** (#197): a route whose vertices carry times (a convoy's passage, the Bismarck chase, a raider's cruise), drawn
  progressively as the timeline moves, with the current position marked. Schema change (`schema/` is protected: the maintainer merged it)
- [x] **Areas that change over time** (#205): e.g. the mid-Atlantic "air gap" shrinking as long-range aircraft and escort carriers arrive,
  or the U-boat operating areas by phase. Polygons with cited validity dates, shown only while valid
- [ ] **Losses over time** (chart built, #194; data partly done): a small chart beside the timeline (Allied merchant tonnage sunk and U-boats lost per month, from the
  official histories), so the reader sees the Happy Times, Drumbeat and Black May as shapes, not just text.
  Done: the chart and monthly Allied merchant tonnage sunk, Jan 1942–May 1943 (Roskill vol. II, Appendix O). Still open: tonnage before 1942 and after May 1943 (#195; the vol. I appendix on HyperWar is an empty stub), and U-boats lost per month (no cited series yet)
- [x] **A sea-friendly basemap option** (#198): a GEBCO ocean basemap, the default for the Atlantic theatre, so the Atlantic is not a blank page

### Data, in chronological order
- [ ] 1939–41: Graf Spee and the River Plate with her cruise track (#204), the Bismarck chase records (#208) and the first "Happy Time" (#227) are done. Still open: the Bismarck shown as a track for the whole chase, 18–27 May, with the pursuers (#233); it is only a short route to the Denmark Strait today
- [x] 1942: Operation Drumbeat off the US coast, the Channel Dash, the St Nazaire raid, Arctic convoy PQ 17 (#207)
- [ ] 1943: the convoy battles that turned the campaign (HX 229 / SC 122, ONS 5), "Black May" and the air gap as cited records are done (#206). Still open: the air gap and Allied air cover drawn as areas that change over time (#232)
- [ ] 1943–45: Operation Source and the Battle of the North Cape (#218) and Operation Catechism (#226) done. Still open: Tungsten and the other Lancaster attacks on Tirpitz, and the last U-boat offensive (no fetched source yet)
- [x] Present-day places (#219): U-boat pens (Lorient, St Nazaire, Brest, La Rochelle), Western Approaches HQ in Liverpool, notable wrecks and memorials (Lorient, Saint-Nazaire, La Pallice, Western Approaches HQ, Graf Spee and Hood wrecks done; Brest pens and memorials still open)
- [ ] Movement on the map: timed tracks for the convoy battles (SC 7, HX 79, HX 229 / SC 122, ONS 5) and North Cape, where a source gives positions or a citable route (#233)
- [ ] Images: the Atlantic has none yet. Commons photographs for every major event and present-day place (#230, #231)
- [ ] Deepen the imported Atlantic skeleton (#161) rather than duplicating it (#223)

Preferred sources: Roskill, *The War at Sea* (UK official history); Morison, *History of United States Naval Operations
in World War II*; Hinsley for intelligence (Ultra); named historians by page (e.g. Blair, Hitler's U-boat War). Use
HyperWar (www.ibiblio.org) copies where they exist; Wikidata for wreck positions only as `unreviewed` leads.

## M9 The Pacific War (in depth)
Chosen by the maintainer (#229). The Pacific has ~227 events, all unreviewed Wikidata imports, and some of the best-known
battles (Pearl Harbor, Iwo Jima) have no record at all. Each campaign gets the Normandy treatment, in chronological order,
and reuses M8's sea features (tracks, timed areas, the ocean basemap) for the carrier battles and the island campaigns.
Deepen the imported records rather than duplicating them.

### Map features
- [x] **The Pacific as a map** (#249, done in #255): the ocean basemap as the Pacific theatre's default, a starting view that frames it, and tracks and areas
  that draw correctly across the 180° meridian (Midway, the approach to Pearl Harbor, the Aleutians)

### Data, in chronological order
Source gaps (positions, figures and pages no fetchable source gives) are tracked in #262, and images wait on #268 (Wikimedia rate-limits downloads here).
- [x] December 1941: Pearl Harbor (new record, with part of the carrier force's approach as a track), Wake Island, Hong Kong, the Doolittle Raid, and a Pacific War parent event (#250: #256, #261)
- [x] The Japanese offensive, Dec 1941–May 1942: Malaya and Singapore (Jitra, Slim River, Gemas, Muar), the Philippines (Bataan, Corregidor, Legaspi), the Java Sea (#251: #258, #265)
- [x] Coral Sea and Midway (May–Jun 1942), with the US carriers at both and the Japanese force at Midway as tracks (#252: #257, #259, #264)
- [x] Guadalcanal (Aug 1942–Feb 1943): the land battles, the naval battles, Henderson Field, Koli Point and the evacuation (#253: #260, #263)
- [x] Papua and New Guinea (1942–44): Kokoda (the Australian counter-offensive as a track), Milne Bay, Buna–Gona, Wau, Salamaua–Lae, Finschhafen, Cartwheel and Rabaul (#266: #270, #272, #274)
- [x] The Central Pacific (1943–44): Tarawa, Makin, Kwajalein, Saipan, Guam (new record), Tinian, the Philippine Sea, Peleliu (#267: #269, #271, #273, #277, #279). No Philippine Sea carrier tracks: no fetched source gives the forces' daily positions
- [x] The return to the Philippines (1944–45): Leyte, Leyte Gulf (Center and Southern Force tracks), Luzon, and Manila, including the destruction of the city and its civilian toll (#275: #278, #281, #284, #290, #291)
- [ ] 1945: Iwo Jima (new record), Okinawa, the Tokyo fire raid, Hiroshima and Nagasaki, and the surrender are done (#280, #282, #285). Still open (#276): the Manhattan Engineer District report, Okinawan civilian deaths, and the Iwo Jima garrison and loss figures
- [x] Burma and China (CBI): the campaign, Sittang Bridge, Toungoo, Imphal, Kohima, Myitkyina, Meiktila–Mandalay and Dracula (#286: #288, #292). The other 1942 and 1944–45 battles have no fetchable source yet (#262)
- [ ] Civilian toll, prisoners and atrocities, with the same care as battles: the Bataan Death March, the Burma Railway, Sook Ching, Parit Sulong, Sandakan (#283). Manila is done under #275
- [x] Present-day places: memorials and cemeteries (the USS Arizona Memorial, Hiroshima and Nagasaki, Kranji, Manila, Bomana and the Burma Railway cemeteries) (#287: #289)

Preferred sources: the US Army "Green Books" (Pacific and CBI volumes) and the US Marine Corps operational histories and
monographs (public domain; HyperWar copies on www.ibiblio.org where they exist); Morison, *History of United States Naval
Operations in World War II*; the UK official history (Kirby, *The War Against Japan*); the Australian official history
(*Australia in the War of 1939–1945*, AWM); the US Strategic Bombing Survey; named historians by page. Japanese-side
figures disagree with Allied ones more often than not: record ranges and set `disputed`.

## M10 The Eastern Front (in depth)
Chosen by the maintainer (#295). The Eastern Front started with 241 events, all unreviewed Wikidata imports, and no
records for some of its largest operations (Barbarossa, Bagration). Each campaign gets the Normandy treatment, in
chronological order, deepening the imported records rather than duplicating them. The clean-up slice goes first, because
the 1941–45 slices build on its ids and parent events; Finland can run alongside it.

### Data, in chronological order
- [x] Clean up the skeleton: the suspected duplicates were different events and now carry their year, ids that lost Polish letters were fixed, and an Eastern Front parent event was added (#296: #302; importer fix #305: #309)
- [x] Poland 1939: the German and Soviet invasions (Westerplatte, the Bzura, Warsaw), with a parent event (#310: #315). Unsourced casualty figures are in #316
- [x] Finland: the Winter War (1939–40) and the Continuation War (1941–44), with a parent for each (#297: #304). Corroboration from official sources is in #303
- [x] 1941: Operation Barbarossa (new record), from the frontier battles and Brest through Smolensk, Uman and Kiev to Moscow (#298: #314)
- [x] 1942: Second Kharkov, the Crimea and Sevastopol, Case Blue, Stalingrad and Operation Uranus, plus Mars and Little Saturn (#299: #306). Leftovers are in #307
- [x] 1943: Third Kharkov, Kursk and Prokhorovka, the Leningrad corridor, and the Dnieper (#300: #308)
- [ ] 1944: Korsun–Cherkassy, Operation Bagration (new record) and its offensives, Lvov–Sandomierz, Jassy–Kishinev, the Tallinn and Riga offensives, and the Warsaw Uprising are done (#311: #318). Still open (#317): the relief of Leningrad, and the Minsk, Polotsk and Lublin–Brest offensives. The 1944 Narva and Memel records are still bare imports
- [x] 1945: Vistula–Oder, East Prussia and Königsberg, Budapest, the Seelow Heights and Berlin (#312: #319). Leftovers are in #320
- [x] Civilian toll, prisoners and atrocities, recorded with the same care as battles: the Leningrad siege deaths, Babi Yar, Katyn, the Warsaw Uprising's civilians, the liberation of Auschwitz, and Soviet prisoners of war (#313: #321). Museum sources are blocked here, so these rest mainly on Wikipedia
- [x] Present-day places: memorials and cemeteries (e.g. the Mamayev Kurgan, the Piskaryovskoye Cemetery, the Brest Fortress) (#322: #324)

Preferred sources: the US Army Center of Military History studies, which are public domain (Ziemke, *Stalingrad to
Berlin*; Ziemke & Bauer, *Moscow to Stalingrad*; the DA Pamphlet 20-series German-report studies). history.army.mil is
blocked here, so look for copies on allowed hosts. Also: named historians cited by page (Glantz & House, *When Titans
Clashed*; Krivosheev, *Soviet Casualties and Combat Losses*; the MGFA *Germany and the Second World War*). Soviet and
German figures almost always disagree: record ranges and set `disputed`.
