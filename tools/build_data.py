"""Builds the files in data/ from public sources. Usage: python3 tools/build_data.py <folder with raw files> <stars.json>
Raw files: Natural Earth (public domain) ne_50m_land, ne_50m_coastline, ne_50m_admin_0_boundary_lines_land, places (ne_10m_populated_places), countries (ne_50m_admin_0_countries), all .geojson;
d3-celestial (BSD-3) conlines.json (constellations.lines.json) and cons.json (constellations.json)."""
import json, sys, struct, pathlib
raw, stars = pathlib.Path(sys.argv[1]), sys.argv[2]; out = pathlib.Path(__file__).parent.parent / "data"
load = lambda n: json.load(open(raw / n))["features"]
# stars: fewer digits, same meaning
S = json.load(open(stars)); json.dump([[round(s[0], 5), round(s[1], 5), s[2], s[3], s[4], s[5], s[6]] for s in S], open(out / "stars.json", "w"), ensure_ascii=False, separators=(",", ":"))
# constellation figures
N = {}
for c in load("cons.json"): N.setdefault(c["id"], [c["properties"]["name"], c["properties"]["ru"].replace("\u2005", " ")])
F = {}
for c in load("conlines.json"):
    F.setdefault(c["id"], {"n": N[c["id"]], "l": []})["l"] += [[[round(x % 360, 2), round(y, 2)] for x, y in l] for l in c["geometry"]["coordinates"]]
json.dump(F, open(out / "figures.json", "w"), ensure_ascii=False, separators=(",", ":"))
# map: int16 stream of [kind, number of points, lon, lat, lon, lat, ...]; 1 land, 2 coast, 3 border, 4 disputed border
b = []
def add(kind, line):
    q = []
    for p in line:
        p = (round(p[0] / 180 * 32767), round(p[1] / 180 * 32767))
        if not q or q[-1] != p: q.append(p)
    if len(q) > 1: b.extend([kind, len(q)]); [b.extend(p) for p in q]
def lines(g): return g["coordinates"] if g["type"].startswith("Multi") else [g["coordinates"]]
for f in load("ne_50m_land.geojson"):
    for poly in lines(f["geometry"]):
        for ring in poly:                                       # int16 counts: long rings are cut nowhere, the longest has fewer than 32767 points
            assert len(ring) < 32767; add(1, ring)
for f in load("ne_50m_coastline.geojson"): [add(2, l) for l in lines(f["geometry"])]
for f in load("ne_50m_admin_0_boundary_lines_land.geojson"):
    p = f["properties"]; k = 3 if "International" in p.get("FEATURECLA", p.get("featurecla")) else 4; [add(k, l) for l in lines(f["geometry"])]
(out / "map.bin").write_bytes(struct.pack("<%dh" % len(b), *b))
# towns. In disputed places only the town is named, not the country
C = {c["properties"]["ADM0_A3"]: [c["properties"]["NAME_EN"], c["properties"]["NAME_RU"]] for c in load("countries.geojson")}
skip = {"Crimea", "Sevastopol"}; idx, T = {}, []
for f in load("places.geojson"):
    p = f["properties"]; a = p["ADM0_A3"]; x, y = f["geometry"]["coordinates"][:2]
    if a not in idx: idx[a] = [len(idx), C.get(a, [p["ADM0NAME"], ""])]
    bad = p.get("ADM1NAME") in skip or "isputed" in (p.get("NOTE") or "") or a not in C and a in ("KAS", "SOL", "CYN")
    T.append([p["NAME"], p["NAME_RU"] or "", -1 if bad else idx[a][0], round(y, 3), round(x, 3), p["SCALERANK"]])
json.dump({"countries": [v[1] for v in idx.values()], "towns": T}, open(out / "towns.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("stars", len(S), "figures", len(F), "map", len(b), "towns", len(T), "without Russian country name:", [v[1][0] for v in idx.values() if not v[1][1]])
