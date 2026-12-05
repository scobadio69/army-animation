// Regenerates the generic starter library (studio/library/assets/**). All assets are original code (procedural or the
// repo's own toon renderer), generic and non-identifying: no real people, no real insignia, no real maps; weapons only as
// generic silhouettes at rest (never a real make/model, never aimed or firing).
// Run: node studio/library/seed-library.mjs   (overwrites only the files it creates)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "assets");
const INK = "#241726";
const created = "2026-12-05";
const base = (assetId, assetType, displayName, extra) => ({
  kind: "asset", schemaVersion: "1.0", assetId, assetType, displayName, version: 1, status: "approved",
  provenance: { origin: "original_code", licence: "Repository code (same licence as this repo)", createdAt: created, credit: "India Defence Stories studio (procedural)" },
  ...extra,
});
const chr = (id, name, service, era, outfit, tags, extra = {}, o = outfit) => base(id, "character", name, {
  tags, realness: "generic", era, service, role: name, ageRange: "25-45",
  renderer: { type: "toon-card", params: { outfit: { boots: INK, rifle: false, ...outfit }, heightM: 1.75, expr: "neutral" } },
  allowedContexts: ["background", "group", "illustrative reconstruction"], disallowedContexts: ["as a likeness of a named real person"],
  accuracy: { confidence: "illustrative", notes: service === "civilian" ? "Generic everyday clothing, drawn respectfully; not a likeness of any real person." : o.rifle ? "Generic combat dress; carries a GENERIC rifle silhouette at rest (not any real make/model; never aimed or firing). No rank insignia or unit badges. Colours/camouflage approximate." : "Generic service dress; no rank insignia or unit badges; ribbons are generic colours, not real awards. Colours approximate.", simplifiedDetails: ["insignia", "medals", "regimental distinctions"], reconstructionLabelRequired: true },
  ...extra,
});
const env = (id, name, kind, tags, note) => base(id, "environment", name, {
  tags, renderer: { type: "proc-environment", params: { kind, seed: 7 } },
  accuracy: { confidence: "illustrative", notes: note ?? "Generic procedural terrain; not a likeness of a specific real place.", reconstructionLabelRequired: true },
});
const veh = (id, name, type, service, tags, colors) => base(id, "vehicle", name, {
  tags, service, renderer: { type: "proc-vehicle", params: { type, colors } },
  accuracy: { confidence: "illustrative", notes: "Detailed generic model from primitives (glazing, gear, rotors/propellers, national roundel); deliberately not a replica of a specific type. Any deck gun is generic and at rest.", simplifiedDetails: ["type-specific shape", "unit markings and serials", "sensors and armament detail"], reconstructionLabelRequired: true },
});
const prp = (id, name, type, tags, extra = {}, acc) => base(id, "prop", name, {
  tags, renderer: { type: "proc-prop", params: { type, ...extra } },
  accuracy: acc ?? { confidence: "illustrative", notes: "Generic prop.", reconstructionLabelRequired: false },
});

const assets = [
  chr("chr_army_officer_generic", "Army officer (generic, peaked cap)", "army", "generic-modern", { jacket: "#5f6b45", pants: "#55603e", hat: "peakcap", hatBand: "#7a2430", buttons: "#e0c060", waistBelt: "#6b4f3a", pockets: true, epaulettes: "#4f5a3a", ribbons: ["#b3261e", "#f2c14e", "#2f5f8f"], build: "stout", moustache: "#3a2a20" }, ["army", "officer", "uniform", "peaked cap"]),
  chr("chr_army_soldier_helmet", "Army soldier (generic, helmet)", "army", "generic-modern", { jacket: "#5b6a43", pants: "#4d5a39", hat: "helmet", belt: "#5b5a3e", waistBelt: "#4a4a32", pockets: true, camo: ["#4b5a36", "#6d7650", "#3a4330", "#7d7a58"], rifle: true }, ["army", "soldier", "helmet", "jawan"]),
  chr("chr_army_soldier_fieldcap", "Army soldier (generic, field cap)", "army", "generic-modern", { jacket: "#64714a", pants: "#525e3e", hat: "fieldcap", waistBelt: "#4a4a32", pockets: true, epaulettes: "#55603e", skin: "#c99067" }, ["army", "soldier", "cap", "jawan"]),
  chr("chr_army_soldier_beret", "Army soldier (generic, beret)", "army", "generic-modern", { jacket: "#5b6a43", pants: "#4d5a39", hat: "beret", hatColor: "#5b2a3a", belt: "#5b5a3e", waistBelt: "#4a4a32", pockets: true, camo: ["#4b5a36", "#6d7650", "#3a4330", "#7d7a58"], rifle: true, skin: "#f5c9a0" }, ["army", "soldier", "beret"]),
  chr("chr_army_soldier_patka", "Army soldier (generic, patka)", "army", "generic-modern", { jacket: "#5b6a43", pants: "#4d5a39", hat: "patka", hatColor: "#55623f", waistBelt: "#4a4a32", pockets: true, camo: ["#4b5a36", "#6d7650", "#3a4330", "#7d7a58"], skin: "#ecd0b6", moustache: "#2a201a" }, ["army", "soldier", "patka", "sikh"]),
  chr("chr_navy_officer_generic", "Navy officer (generic, whites)", "navy", "generic-modern", { jacket: "#f1f1ec", pants: "#ecebe4", boots: "#f4f4f0", hat: "peakcap", hatColor: "#f4f4f0", hatBand: "#1d2a4a", buttons: "#e0c060", pockets: true, epaulettes: "#1d2a4a", ribbons: ["#2f5f8f", "#f2c14e"] }, ["navy", "officer", "whites"]),
  chr("chr_navy_sailor_generic", "Sailor (generic)", "navy", "generic-modern", { jacket: "#eef0ee", pants: "#1d2a4a", hat: "sailor", skin: "#c99067" }, ["navy", "sailor"]),
  chr("chr_iaf_pilot_generic", "Air force pilot (generic flight suit)", "air_force", "generic-modern", { jacket: "#6f7d63", pants: "#66745b", hat: "flight_helmet", pockets: true, collar: "#5f6c55", waistBelt: "#4b5242" }, ["air force", "iaf", "pilot", "flight suit"]),
  chr("chr_iaf_officer_generic", "Air force officer (generic, blue-grey)", "air_force", "generic-modern", { jacket: "#5a7090", pants: "#4f6584", hat: "peakcap", hatColor: "#4f6688", hatBand: "#1d2a4a", buttons: "#e0c060", pockets: true, epaulettes: "#3f5472", ribbons: ["#2f5f8f", "#b3261e"], skin: "#f5c9a0" }, ["air force", "iaf", "officer"]),
  chr("chr_civilian_man", "Civilian man (generic)", "civilian", "generic", { jacket: "#c98a4a", pants: "#e8dcc4", boots: "#5a3b2a", hat: "hair", hair: "#2a201a", skin: "#c99067" }, ["civilian", "villager", "man"]),
  chr("chr_civilian_woman", "Civilian woman (generic)", "civilian", "generic", { jacket: "#b8475a", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#1e1714", dress: "#d9a441", skin: "#ecd0b6" }, ["civilian", "villager", "woman"]),
  chr("chr_civilian_man_kurta_topi", "Civilian man (kurta-pajama, topi, beard)", "civilian", "generic", { jacket: "#f1eee4", tunic: "#f1eee4", pants: "#e9e4d6", boots: "#5a3b2a", hat: "topi", beard: "#2a201a", skin: "#c99067" }, ["civilian", "man", "kurta", "topi", "muslim", "religious-dress"]),
  chr("chr_civilian_woman_hijab", "Civilian woman (salwar-kameez, hijab)", "civilian", "generic", { jacket: "#4f7a6a", dress: "#4f7a6a", pants: "#3b3f52", boots: "#5a3b2a", hat: "hijab", hatColor: "#2f4f6f", skin: "#ecd0b6" }, ["civilian", "woman", "hijab", "salwar kameez", "muslim", "religious-dress"]),
  chr("chr_civilian_woman_burqa", "Civilian woman (black burqa)", "civilian", "generic", { jacket: "#1d1d22", robe: "#1d1d22", pants: "#1d1d22", boots: "#2a2526", hat: "hijab", hatColor: "#151518", skin: "#e6c3a4" }, ["civilian", "woman", "burqa", "abaya", "muslim", "religious-dress"]),
  chr("chr_civilian_woman_burqa_niqab", "Civilian woman (black burqa with niqab)", "civilian", "generic", { jacket: "#1d1d22", robe: "#1d1d22", pants: "#1d1d22", boots: "#2a2526", hat: "hijab", hatColor: "#151518", niqab: "#151518", skin: "#d9ad85" }, ["civilian", "woman", "burqa", "niqab", "abaya", "muslim", "religious-dress"]),
  chr("chr_civilian_man_kurta","Civilian man (kurta-pajama)", "civilian", "generic", { jacket: "#d8c9a3", tunic: "#d8c9a3", pants: "#efe9da", boots: "#5a3b2a", hat: "hair", hair: "#1e1714", moustache: "#1e1714", skin: "#f5c9a0" }, ["civilian", "man", "kurta"]),
  chr("chr_civilian_woman_dupatta", "Civilian woman (salwar-kameez, dupatta)", "civilian", "generic", { jacket: "#c25a7a", dress: "#c25a7a", pants: "#3b3f52", boots: "#5a3b2a", hat: "dupatta", hatColor: "#e0b84a", skin: "#c99067" }, ["civilian", "woman", "dupatta", "salwar kameez"]),
  chr("chr_civilian_woman_saree", "Civilian woman (saree)", "civilian", "generic", { jacket: "#d9a441", dress: "#d9a441", scarf: "#b3261e", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#1e1714", skin: "#ecd0b6" }, ["civilian", "woman", "saree"]),
  chr("chr_civilian_elder_man", "Elderly civilian man", "civilian", "generic", { jacket: "#efe9da", tunic: "#efe9da", pants: "#e2dccb", boots: "#5a3b2a", hat: "hair", hair: "#cfc9bf", beard: "#d6d1c8", skin: "#c99067" }, ["civilian", "man", "elder", "villager"], { ageRange: "60-80" }),
  chr("chr_civilian_man_turban", "Civilian man (turban, beard)", "civilian", "generic", { jacket: "#3f6fb5", tunic: "#3f6fb5", pants: "#efe9da", boots: "#5a3b2a", hat: "turban", hatColor: "#c9822f", beard: "#1e1714", skin: "#f5c9a0" }, ["civilian", "man", "turban", "sikh", "religious-dress"]),
  chr("chr_civilian_boy", "Civilian boy", "civilian", "generic", { jacket: "#3f8fb5", pants: "#3b3f52", boots: "#5a3b2a", hat: "hair", hair: "#1e1714", build: "kid", skin: "#c99067" }, ["civilian", "child", "boy"], { ageRange: "8-12" }),
  env("env_himalaya_snow", "High-altitude snow (generic)", "himalaya_snow", ["mountain", "snow", "himalaya", "high altitude", "glacier"]),
  env("env_desert", "Desert (generic)", "desert", ["desert", "sand", "rajasthan", "dunes"]),
  env("env_coast", "Coast and sea (generic)", "coast", ["coast", "sea", "beach", "navy", "island"]),
  env("env_airfield", "Airfield (generic)", "airfield", ["airfield", "airbase", "runway", "air force"]),
  env("env_city", "City street (generic)", "city", ["city", "urban", "street"]),
  env("env_village", "Village (generic)", "village", ["village", "rural", "fields"]),
  env("env_forest", "Forest (generic)", "forest", ["forest", "jungle", "north east"]),
  env("env_command_room", "Command room (generic interior)", "command_room", ["interior", "office", "control room", "headquarters"], "Generic interior with blank status screens; no maps, no real systems, no readable data."),
  env("env_memorial", "Memorial plaza (generic)", "memorial", ["memorial", "tribute", "reveal backdrop"], "Generic memorial column; not a likeness of any specific real memorial."),
  env("env_parade_ground", "Parade ground (generic)", "parade_ground", ["parade", "ceremony", "award"]),
  env("env_tent_camp", "Tent camp (generic)", "tent_camp", ["camp", "tents", "field camp", "base camp", "exterior"], "Generic canvas tents along a lane; hero tent door at (0, -2.5) facing +z. Not a likeness of any real camp or unit."),
  env("env_tent_camp_snow", "Tent camp in snow (generic)", "tent_camp_snow", ["camp", "tents", "snow", "high altitude", "base camp", "exterior"], "Generic snow camp; hero tent door at (0, -2.5) facing +z. Not a likeness of any real camp or unit."),
  env("env_tent_interior", "Inside the tent (generic interior)", "tent_interior", ["interior", "tent", "camp", "inside"], "Inside of the SAME hero tent as env_tent_camp (doorway at (0, 3.5)): cots, folding table, a blank generic radio box, lantern. No maps, no readable data."),
  veh("veh_transport_aircraft", "Transport aircraft (generic)", "transport_aircraft", "air_force", ["aircraft", "transport", "airlift", "evacuation"], { body: "#8c949a" }),
  veh("veh_fighter_jet", "Jet aircraft (generic)", "fighter_jet", "air_force", ["aircraft", "jet", "fighter"], { body: "#7f8a93" }),
  veh("veh_helicopter", "Helicopter (generic)", "helicopter", "multi", ["helicopter", "rescue", "airlift"], { body: "#5f6b4e" }),
  veh("veh_patrol_ship", "Ship (generic)", "patrol_ship", "navy", ["ship", "navy", "sea", "rescue"], { body: "#8d969c" }),
  veh("veh_truck", "Army truck (generic)", "truck", "army", ["truck", "convoy", "transport"], { body: "#5c6a45" }),
  veh("veh_jeep", "Utility vehicle (generic)", "jeep", "army", ["jeep", "vehicle"], { body: "#5c6a45" }),
  prp("prp_flag_india", "National Flag of India on a pole", "flag_india", ["flag", "tiranga", "india"], { poleHeight: 5 }, { confidence: "high", notes: "Drawn from flagGeometry(): 2:3, equal saffron/white/green bands, navy 24-spoke chakra 3/4 of the white band height (unit-tested). Show respectfully: never on the ground, never torn, saffron on top.", reconstructionLabelRequired: false }),
  prp("prp_field_gun_display", "Field gun on display plinth (generic)", "field_gun_display", ["gun", "artillery", "memorial", "museum", "display"], {}, { confidence: "illustrative", notes: "Generic towed-gun silhouette on a plinth, barrel at rest. Museum/memorial/parade display context only; not a specific model; never shown firing.", reconstructionLabelRequired: false }),
  prp("prp_tent", "Ridge tent (generic)", "tent", ["tent", "camp", "ridge tent"]),
  prp("prp_bell_tent", "Bell tent (generic, small)", "bell_tent", ["tent", "camp", "bell tent"]),
  prp("prp_crates", "Supply crates", "crates", ["crates", "supplies", "relief"]),
  prp("prp_wreath", "Wreath", "wreath", ["wreath", "tribute", "memorial"]),
  prp("prp_signpost", "Blank signpost", "signpost", ["sign", "signpost"]),
  prp("prp_campfire", "Campfire", "campfire", ["fire", "camp", "night"]),
  prp("prp_memorial_stone", "Memorial stone (blank)", "memorial_stone", ["memorial", "stone", "tribute"]),
  prp("prp_bench", "Bench", "bench", ["bench", "seat"]),
];

const dir = { character: "character", environment: "environment", vehicle: "vehicle", prop: "prop" };
for (const a of assets) {
  const f = path.join(OUT, dir[a.assetType], `${a.assetId}.json`);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(a, null, 2) + "\n");
}
console.log(`wrote ${assets.length} assets to ${OUT}`);
