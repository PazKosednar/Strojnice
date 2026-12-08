"""Simplified (generic) GLB models built from datasheet envelope dimensions.

Units in this script: mm, app axes (x right seen from front, y back, z up).
GLB output: metres, Y up, +Z front, origin = footprint centre, bottom at y = 0.
Every model also gets <name>.ports.json with its connection points (app coords, mm).
The geometry is deliberately simple: cylinders and boxes forming the envelope.
"""
import json, math, os, struct, sys
import numpy as np

SEG = 24


def cyl(axis, c, r, length, color):
    """Closed cylinder; axis 'x'|'y'|'z', c = centre (x, y, z), length along axis."""
    a = np.linspace(0, 2 * math.pi, SEG, endpoint=False)
    ring = np.stack([np.cos(a) * r, np.sin(a) * r], 1)
    h = length / 2
    verts, norms, idx = [], [], []

    def put(p, n):
        verts.append(p); norms.append(n); return len(verts) - 1

    def map3(u, v, w):  # u,v radial, w along axis -> xyz
        if axis == 'x': return (w, u, v)
        if axis == 'y': return (u, w, v)
        return (u, v, w)

    for i in range(SEG):
        j = (i + 1) % SEG
        (u0, v0), (u1, v1) = ring[i], ring[j]
        n0 = map3(u0 / r, v0 / r, 0); n1 = map3(u1 / r, v1 / r, 0)
        a0 = put(map3(u0, v0, -h), n0); a1 = put(map3(u1, v1, -h), n1)
        b0 = put(map3(u0, v0, h), n0); b1 = put(map3(u1, v1, h), n1)
        idx += [a0, a1, b1, a0, b1, b0]
        for s in (-1, 1):
            nc = map3(0, 0, s)
            c0 = put(map3(0, 0, s * h), nc); p0 = put(map3(u0, v0, s * h), nc); p1 = put(map3(u1, v1, s * h), nc)
            idx += [c0, p0, p1] if s > 0 else [c0, p1, p0]
    v = np.array(verts) + np.array(c)
    return v, np.array(norms, float), np.array(idx), color


def box(c, size, color):
    sx, sy, sz = (s / 2 for s in size)
    faces = [((1, 0, 0), [(sx, -sy, -sz), (sx, sy, -sz), (sx, sy, sz), (sx, -sy, sz)]),
             ((-1, 0, 0), [(-sx, sy, -sz), (-sx, -sy, -sz), (-sx, -sy, sz), (-sx, sy, sz)]),
             ((0, 1, 0), [(sx, sy, -sz), (-sx, sy, -sz), (-sx, sy, sz), (sx, sy, sz)]),
             ((0, -1, 0), [(-sx, -sy, -sz), (sx, -sy, -sz), (sx, -sy, sz), (-sx, -sy, sz)]),
             ((0, 0, 1), [(-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz)]),
             ((0, 0, -1), [(-sx, sy, -sz), (sx, sy, -sz), (sx, -sy, -sz), (-sx, -sy, -sz)])]
    v, n, i = [], [], []
    for nrm, quad in faces:
        b = len(v)
        v += quad; n += [nrm] * 4
        i += [b, b + 1, b + 2, b, b + 2, b + 3]
    return np.array(v) + np.array(c), np.array(n, float), np.array(i), color


def write_glb(path, parts):
    # app (x, y back, z up) -> glTF (x, y up, z front): (x, z, -y)
    allv = np.vstack([p[0] for p in parts])
    cx, cy = (allv[:, 0].min() + allv[:, 0].max()) / 2, (allv[:, 1].min() + allv[:, 1].max()) / 2
    zmin = allv[:, 2].min()
    shift = np.array([-cx, -cy, -zmin])
    by_col = {}
    for v, n, i, col in parts:
        by_col.setdefault(tuple(col), []).append((v, n, i))
    chunks, views, accs, prims, mats, off = [], [], [], [], [], 0

    def add(arr, target):
        nonlocal off
        b = arr.tobytes(); pad = (-len(b)) % 4
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(b), "target": target})
        chunks.append(b + b"\0" * pad); off += len(b) + pad
        return len(views) - 1

    for col, items in by_col.items():
        V, N, I, base = [], [], [], 0
        for v, n, i in items:
            vv = v + shift
            V.append(np.stack([vv[:, 0], vv[:, 2], -vv[:, 1]], 1) / 1000.0)
            N.append(np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1))
            I.append(i + base); base += len(v)
        V = np.vstack(V).astype("<f4"); N = np.vstack(N).astype("<f4"); I = np.concatenate(I).astype("<u4")
        pv, nv, iv = add(V, 34962), add(N, 34962), add(I, 34963)
        accs += [{"bufferView": pv, "componentType": 5126, "count": len(V), "type": "VEC3", "min": V.min(0).tolist(), "max": V.max(0).tolist()},
                 {"bufferView": nv, "componentType": 5126, "count": len(N), "type": "VEC3"},
                 {"bufferView": iv, "componentType": 5125, "count": len(I), "type": "SCALAR"}]
        mats.append({"pbrMetallicRoughness": {"baseColorFactor": [*col, 1], "metallicFactor": 0.3, "roughnessFactor": 0.5}, "doubleSided": True})
        prims.append({"attributes": {"POSITION": len(accs) - 3, "NORMAL": len(accs) - 2}, "indices": len(accs) - 1, "material": len(mats) - 1})
    binb = b"".join(chunks)
    gltf = {"asset": {"version": "2.0", "generator": "Strojnice generic model"}, "scene": 0, "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0, "name": os.path.basename(path)}], "meshes": [{"primitives": prims}], "materials": mats,
            "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(binb)}]}
    js = json.dumps(gltf, separators=(",", ":")).encode(); js += b" " * ((-len(js)) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(binb)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942)); f.write(binb)
    return shift, allv.min(0) + shift, allv.max(0) + shift


BRASS, BLUE, RED, GREY, GREEN, BLACK = (0.78, 0.62, 0.3), (0.2, 0.4, 0.75), (0.8, 0.2, 0.15), (0.6, 0.6, 0.6), (0.2, 0.6, 0.3), (0.15, 0.15, 0.15)
P34 = 26.9 / 2  # outer radius of a 3/4" thread (ISO 228, 26.9 mm)
P1 = 33.7 / 2   # outer radius of a 1" thread

MODELS = {}

# 1) Pressure reducing valve, Honeywell (Resideo) D06F 3/4" -- sheet EN0H-1002GE23 R0119:
#    L 160, I 90, H 89, h 58, D 54. Interpretation (to verify on the drawing): L = length with unions,
#    I = body length, H = height above pipe axis (bonnet), h = depth below axis, D = bonnet diameter.
ax = 58
MODELS["Generic-Reducirni-ventil-Honeywell-D06F-3-4"] = dict(
    parts=[cyl('x', (0, 0, ax), P34, 160, BRASS), cyl('x', (0, 0, ax), 22, 90, BRASS),
           cyl('z', (0, 0, ax + 89 / 2), 27, 89, BRASS), cyl('z', (0, 0, ax - 58 / 2), 20, 58, BRASS)],
    ports=[("in", "vstop", -80, 0, ax, "-x"), ("out", "izstop", 80, 0, ax, "+x")],
    source="Resideo D06F, Product Specification Sheet EN0H-1002GE23 R0119 (3/4\": L160, I90, H89, h58, D54)")

# 2) Fine filter, Honeywell (Resideo) FF06-3/4AA -- sheet EN0H-1115GE23 R0420: L 158, I 90, h 180.
#    Interpretation: L = length with unions, I = head length, h = depth of the bowl below the pipe axis.
#    Head 60 mm high and bowl diameter 70 mm are NOT in the sheet (estimate for the picture).
ax = 180
MODELS["Generic-Filter-Honeywell-FF06-3-4"] = dict(
    parts=[cyl('x', (0, 0, ax), P34, 158, BRASS), box((0, 0, ax), (90, 60, 60), BRASS),
           cyl('z', (0, 0, ax / 2), 35, ax, (0.85, 0.9, 0.95))],
    ports=[("in", "vstop", -79, 0, ax, "-x"), ("out", "izstop", 79, 0, ax, "+x")],
    source="Resideo FF06, Product Specification Sheet EN0H-1115GE23 R0420 (3/4\": L158, I90, h180); head 60 mm and bowl Ø70 estimated")

# 3) Thermostatic mixing valve, Caleffi series 521 3/4" (521505) -- sheet 01050/26 EN:
#    B 71.5, C 143, D 156.5, E 91, F 65.5. Interpretation: C = hot/cold port-to-port length,
#    D = overall height, E = depth incl. knob. Port layout (hot left, cold right, mix up) assumed.
MODELS["Generic-Mesalni-ventil-Caleffi-521-3-4"] = dict(
    parts=[cyl('x', (0, 0, 40), P34, 143, BRASS), cyl('z', (0, 0, 156.5 / 2), 24, 156.5, BRASS),
           cyl('y', (0, -45.5 / 2 - 22, 100), 20, 45.5, BLUE)],
    ports=[("hot", "topla voda (vstop)", -71.5, 0, 40, "-x"), ("cold", "hladna voda (vstop)", 71.5, 0, 40, "+x"),
           ("mix", "mešana voda (izstop)", 0, 0, 156.5, "+z")],
    source="Caleffi 521, tehnični list 01050/26 EN (3/4\": B71.5, C143, D156.5, E91, F65.5); razlaga črk in razporeditev priključkov nepotrjena")

# 4) Hydraulic safety group, Caleffi series 5261 3/4" (526152) -- sheet 01019/23 EN:
#    C 29, D 38, E 98.5, F 122; inlet 3/4" M, outlet to heater 3/4" F, drain 1" M, set 7 bar.
#    Interpretation: F = overall height, E = width, D = body diameter (verify on drawing).
MODELS["Generic-Varnostna-skupina-Caleffi-5261-3-4"] = dict(
    parts=[cyl('z', (0, 0, 61), 19, 122, BRASS), cyl('x', (0, 0, 61), P34, 98.5, BRASS),
           cyl('z', (0, 0, 15), P1, 30, BRASS), cyl('y', (0, -30, 85), 12, 40, RED)],
    ports=[("in", "hladna voda iz omrežja", -49, 0, 61, "-x"), ("out", "do hranilnika STV", 49, 0, 61, "+x"),
           ("drain", "odtok v lijak (1\")", 0, 0, 0, "-z")],
    source="Caleffi 5261, tehnični list 01019/23 EN (3/4\": C29, D38, E98.5, F122); razlaga črk nepotrjena")

# 5) DHW circulator, Grundfos COMFORT 15-14 BXA PM (99164488): port-to-port 140 mm, G 1.
#    Other drawing values 79.5, 84, 129, 25, 21 are unlabelled in the text; motor box 84 x 79.5 x 104 (estimate).
MODELS["Generic-Cirkulacijska-crpalka-Grundfos-Comfort-15-14"] = dict(
    parts=[cyl('x', (0, 0, 25), P1, 140, BRASS), box((0, 0, 25 + 52), (84, 79.5, 104), GREEN)],
    ports=[("in", "vstop", -70, 0, 25, "-x"), ("out", "izstop", 70, 0, 25, "+x")],
    source="Grundfos COMFORT 15-14 BXA PM GB 99164488, list izdelka (L1 140 mm, G 1); ostale mere ocena iz nenaznačenih vrednosti risbe")


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    for name, m in MODELS.items():
        shift, mn, mx = write_glb(os.path.join(outdir, name + ".glb"), [tuple(p) for p in m["parts"]])
        ports = [{"id": pid, "name": nm, "x": round(x + shift[0]), "y": round(y + shift[1]), "z": round(z + shift[2]), "direction": d}
                 for pid, nm, x, y, z, d in m["ports"]]
        info = {"generic": True, "source": m["source"],
                "size_mm_w_d_h": [round(v) for v in (mx - mn)], "ports": ports}
        json.dump(info, open(os.path.join(outdir, name + ".ports.json"), "w"), indent=2, ensure_ascii=False)
        print(name, info["size_mm_w_d_h"])


if __name__ == "__main__":
    main(sys.argv[1])
