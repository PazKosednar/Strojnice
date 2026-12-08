"""Rebuild GLB models from the packed LINEAR mesh data (transferred as gzip+base64).

Packed layout per material: int16 positions (0.1 mm, mesh axes x right, y up, z front),
int8 normals (x127), uint16 triangle indices. Output GLB: metres, Y up, +Z front,
origin on the tank axis / footprint centre with the bottom at y = 0.
Also writes <name>.ports.json with the manufacturer connectors in app coordinates
(mm, x right seen from the front, +y back, z up).
"""
import base64, gzip, json, struct, sys, os
import numpy as np

HEADERS = {
    "Vitocell-100-V-CVWB-300L": {"mats": [[0.839216] * 3], "counts": [[1260, 3612]]},
    "Vitocell-100-E-SVWA-200L": {"mats": [[0.839216] * 3], "counts": [[1228, 4140]]},
    "Vitocell-100-E-SVPA-46L": {"mats": [[0.839216] * 3, [0.2] * 3], "counts": [[388, 1824], [24, 36]]},
    "Vitocell-100-W-CVWA-390L": {"mats": [[0.839216] * 3, [1, 1, 1]], "counts": [[708, 1980], [664, 1956]]},
    "Vitocell-100-W-CVWA-500L": {"mats": [[0.839216] * 3, [1, 1, 1], [0.2] * 3], "counts": [[712, 1992], [664, 1956], [48, 72]]},
}

# Connectors exactly as in the LINEAR JSON (label, flow type, DN, diameter, origin X/Y/Z mm, X axis, Y axis).
CONNECTORS = {
    "Vitocell-100-V-CVWB-300L": [
        ("H_AB", "RL", 25, 33.7, (0, 355, 1607), (-1, 0, 0), (0, 0, 1)),
        ("H_EZ", "VL", 20, 26.9, (0, 355, 1143), (-1, 0, 0), (0, 0, 1)),
        ("H_VWE", "VL", 32, 42.4, (0, 355, 974), (-1, 0, 0), (0, 0, 1)),
        ("H_RWE", "RL", 32, 42.4, (0, 355, 266), (-1, 0, 0), (0, 0, 1)),
        ("H_EK", "VL", 25, 33.7, (0, 355, 83), (-1, 0, 0), (0, 0, 1)),
    ],
    "Vitocell-100-E-SVWA-200L": [
        ("H_VWE", "VL", 32, 33.7, (0, 317, 1078), (-1, 0, 0), (0, 0, 1)),
        ("H_VWE", "VL", 32, 33.7, (0, 317, 978), (-1, 0, 0), (0, 0, 1)),
        ("H_RWE", "RL", 32, 33.7, (0, 317, 359), (-1, 0, 0), (0, 0, 1)),
        ("H_RWE", "RL", 32, 33.7, (0, 317, 259), (-1, 0, 0), (0, 0, 1)),
        ("H_EL", "UDF", 20, 26.9, (0, 317, 77), (-1, 0, 0), (0, 0, 1)),
        ("H_E", "UDF", 20, 26.9, (0, 317, 1260), (-1, 0, 0), (0, 0, 1)),
    ],
    "Vitocell-100-E-SVPA-46L": [
        ("H_RWE", "RL", 32, 42.4, (-70, 0, -44), (0, 1, 0), (1, 0, 0)),
        ("H_VWE", "VL", 32, 42.4, (70, 0, -44), (0, 1, 0), (1, 0, 0)),
    ],
    "Vitocell-100-W-CVWA-390L": [
        ("H_AB", "RL", 32, 42.4, (0, 455, 1439), (-1, 0, 0), (0, 0, 1)),
        ("H_EZ", "VL", 20, 26.9, (0, 455, 1070), (-1, 0, 0), (0, 0, 1)),
        ("H_VWE", "VL", 32, 42.4, (0, 455, 950), (-1, 0, 0), (0, 0, 1)),
        ("H_RWE", "RL", 32, 42.4, (0, 455, 330), (-1, 0, 0), (0, 0, 1)),
        ("H_EK", "VL", 32, 42.4, (0, 455, 88), (-1, 0, 0), (0, 0, 1)),
        ("H_AB", "RL", 32, 42.4, (0, 455, 572), (-1, 0, 0), (0, 0, 1)),
    ],
    "Vitocell-100-W-CVWA-500L": [
        ("H_AB", "RL", 32, 42.4, (0, 455, 1765.3), (-1, 0, 0), (0, 0, 1)),
        ("H_EZ", "VL", 20, 26.9, (0, 455, 1370), (-1, 0, 0), (0, 0, 1)),
        ("H_VWE", "VL", 32, 42.4, (0, 455, 1250), (-1, 0, 0), (0, 0, 1)),
        ("H_RWE", "RL", 32, 42.4, (0, 455, 330), (-1, 0, 0), (0, 0, 1)),
        ("H_EK", "VL", 32, 42.4, (0, 455, 88), (-1, 0, 0), (0, 0, 1)),
        ("H_AB", "RL", 32, 42.4, (0, 455, 572), (-1, 0, 0), (0, 0, 1)),
    ],
}

AXIS_NAMES = {(1, 0, 0): "+x", (-1, 0, 0): "-x", (0, 1, 0): "+y", (0, -1, 0): "-y", (0, 0, 1): "+z", (0, 0, -1): "-z"}


def unpack(name, raw):
    h = HEADERS[name]
    o, parts = 0, []
    for (n, cnt), col in zip(h["counts"], h["mats"]):
        p = np.frombuffer(raw[o:o + n * 6], dtype="<i2").reshape(-1, 3).astype(np.float64) / 10.0; o += n * 6
        nn = np.frombuffer(raw[o:o + n * 3], dtype="i1").reshape(-1, 3).astype(np.float64) / 127.0; o += n * 3
        idx = np.frombuffer(raw[o:o + cnt * 2], dtype="<u2").copy(); o += cnt * 2
        parts.append((p, nn, idx, col))
    assert o == len(raw), (name, o, len(raw))
    return parts


def write_glb(path, parts, y_shift_mm):
    bin_chunks, views, accs, prims, mats = [], [], [], [], []
    off = 0

    def add(arr, target):
        nonlocal off
        b = arr.tobytes()
        pad = (-len(b)) % 4
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(b), "target": target})
        bin_chunks.append(b + b"\0" * pad)
        off += len(b) + pad
        return len(views) - 1

    for p, nn, idx, col in parts:
        pos = ((p + [0, y_shift_mm, 0]) / 1000.0).astype("<f4")
        nrm = nn / np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
        nrm = nrm.astype("<f4")
        pv, nv, iv = add(pos, 34962), add(nrm, 34962), add(idx.astype("<u2"), 34963)
        accs.append({"bufferView": pv, "componentType": 5126, "count": len(pos), "type": "VEC3",
                     "min": pos.min(0).tolist(), "max": pos.max(0).tolist()})
        accs.append({"bufferView": nv, "componentType": 5126, "count": len(nrm), "type": "VEC3"})
        accs.append({"bufferView": iv, "componentType": 5123, "count": len(idx), "type": "SCALAR"})
        mats.append({"pbrMetallicRoughness": {"baseColorFactor": [*col, 1], "metallicFactor": 0.1, "roughnessFactor": 0.6},
                     "doubleSided": True})
        prims.append({"attributes": {"POSITION": len(accs) - 3, "NORMAL": len(accs) - 2}, "indices": len(accs) - 1,
                      "material": len(mats) - 1})
    binb = b"".join(bin_chunks)
    gltf = {"asset": {"version": "2.0", "generator": "Strojnice: Viessmann/LINEAR CAD portal mesh"},
            "scene": 0, "scenes": [{"nodes": [0]}], "nodes": [{"mesh": 0, "name": os.path.basename(path)}],
            "meshes": [{"primitives": prims}], "materials": mats, "accessors": accs, "bufferViews": views,
            "buffers": [{"byteLength": len(binb)}]}
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binb)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(binb), 0x004E4942)); f.write(binb)


def cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def main(indir, outdir):
    os.makedirs(outdir, exist_ok=True)
    report = {}
    for name in HEADERS:
        raw = gzip.decompress(base64.b64decode(open(os.path.join(indir, name + ".b64")).read().strip()))
        parts = unpack(name, raw)
        allp = np.vstack([p for p, *_ in parts])
        ymin = allp[:, 1].min()
        shift = -ymin  # bottom of the model at y = 0
        write_glb(os.path.join(outdir, name + ".glb"), parts, shift)
        mn, mx = allp.min(0) + [0, shift, 0], allp.max(0) + [0, shift, 0]
        ports = []
        for lab, typ, dn, dia, o, xa, ya in CONNECTORS[name]:
            d = tuple(int(round(v)) for v in cross(xa, ya))
            ports.append({"label": lab, "flow": typ, "DN": dn, "diameter": dia,
                          "x": round(o[0]), "y": round(o[1]), "z": round(o[2] + shift),
                          "direction": AXIS_NAMES[d]})
        info = {"bounds_mm": {"min": [round(v) for v in mn], "max": [round(v) for v in mx]},
                "size_mm_w_d_h": [round(mx[0] - mn[0]), round(mx[2] - mn[2]), round(mx[1] - mn[1])],
                "triangles": int(sum(len(i) for *_, i, _c in parts) // 3), "ports": ports}
        json.dump(info, open(os.path.join(outdir, name + ".ports.json"), "w"), indent=2)
        report[name] = info
    print(json.dumps({k: {"size": v["size_mm_w_d_h"], "tris": v["triangles"], "bounds": v["bounds_mm"]} for k, v in report.items()}, indent=1))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
