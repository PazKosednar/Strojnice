"""Simplified GLB models of the Samsung Wind-Free Comfort 3.5 kW split air conditioner.

Same conventions and helpers as generic_models.py (mm, app axes x right seen from the
front, y back, z up; GLB in metres, Y up, +Z front, origin on the footprint centre, bottom at 0).

Source of the casing dimensions and pipe sizes: Samsung service manual AR09TXFCAWKNEU
(also AR12TXFCAWK/EU), 2-2 Product Specifications, AR12TXFCAWK/EU row:
  indoor unit net size 820 x 299 x 215 mm (W x H x D), 8.9 kg;
  outdoor unit net size 660 x 475 x 242 mm (W x H x D), 23 kg;
  liquid / gas SVC valve 6.35 / 9.52 mm.
Connection POSITIONS are not in that document: they are ESTIMATES for the picture and for
routing (indoor: pipes leave the back on the right, liquid above gas, straight into the wall; drain hose down at
the bottom right; outdoor: service valves on the right side, low, at the back, liquid above gas). Check
them on the installation manual and correct them.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from generic_models import box, cyl, write_glb  # noqa: E402

WHITE, GREY, DARK, COPPER = (0.95, 0.95, 0.94), (0.72, 0.73, 0.74), (0.25, 0.26, 0.28), (0.72, 0.45, 0.2)

IDU_W, IDU_H, IDU_D = 820, 299, 215
ODU_W, ODU_H, ODU_D = 660, 475, 242

MODELS = {}

# Indoor unit: casing, air outlet strip on the front bottom, pipe sockets on the back (into the wall).
MODELS["Samsung-Wind-Free-Comfort-AR12TXFCAWKNEU"] = dict(
    parts=[
        box((0, 0, IDU_H / 2), (IDU_W, IDU_D, IDU_H), WHITE),
        box((0, -IDU_D / 2 + 30, 25), (IDU_W - 120, 60, 10), DARK),
        cyl('y', (330, IDU_D / 2 - 10, 105), 6.35 / 2 + 2, 20, COPPER),
        cyl('y', (330, IDU_D / 2 - 10, 45), 9.52 / 2 + 2, 20, COPPER),
        cyl('z', (IDU_W / 2 - 30, 50, 10), 10, 20, GREY),
    ],
    ports=[
        ("liquid", "kapljevinski vod (1/4\")", 330, IDU_D / 2, 105, "+y"),
        ("gas", "plinski vod (3/8\")", 330, IDU_D / 2, 45, "+y"),
        ("drain", "odvod kondenza", IDU_W / 2 - 30, 50, 0, "-z"),
    ],
    source="Samsung service manual AR09TXFCAWKNEU (AR12TXFCAWK/EU): 820 x 299 x 215 mm; connection positions estimated",
)

# Outdoor unit: casing, fan grille on the front (left part), service valves on the right side at the back.
MODELS["Samsung-Wind-Free-Comfort-AR12TXFCAWKXEU"] = dict(
    parts=[
        box((0, 0, ODU_H / 2), (ODU_W, ODU_D, ODU_H), WHITE),
        cyl('y', (-70, -ODU_D / 2 + 1, ODU_H / 2), 180, 2, DARK),
        box((ODU_W / 2 - 15, ODU_D / 2 - 60, 90), (30, 60, 120), GREY),
    ],
    ports=[
        ("liquid", "kapljevinski ventil (1/4\")", ODU_W / 2, ODU_D / 2 - 60, 120, "+x"),
        ("gas", "plinski ventil (3/8\")", ODU_W / 2, ODU_D / 2 - 60, 60, "+x"),
    ],
    source="Samsung service manual AR09TXFCAWKNEU (AR12TXFCAWK/EU): 660 x 475 x 242 mm; valve positions estimated",
)


def main(outdir):
    os.makedirs(outdir, exist_ok=True)
    for name, m in MODELS.items():
        shift, mn, mx = write_glb(os.path.join(outdir, name + ".glb"), [tuple(p) for p in m["parts"]])
        ports = [{"id": pid, "name": nm, "x": round(x + shift[0]), "y": round(y + shift[1]), "z": round(z + shift[2]), "direction": d}
                 for pid, nm, x, y, z, d in m["ports"]]
        info = {"generic": True, "source": m["source"],
                "size_mm_w_d_h": [round(v) for v in (mx - mn)], "ports": ports}
        json.dump(info, open(os.path.join(outdir, name + ".ports.json"), "w", encoding="utf8"), indent=2, ensure_ascii=False)
        print(name, info["size_mm_w_d_h"], [(p["id"], p["x"], p["y"], p["z"]) for p in ports])


if __name__ == "__main__":
    main(sys.argv[1])
