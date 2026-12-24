# The robot fingertip on the page, made with build123d. Sizes in mm, chosen by us. Not a copy of any real hand.
# Tip at z = 0, pointing down, front facing -Y. Run `python fingertip.py OUT_FOLDER` to write one STL
# per part for render.mjs, and public/touchcode-finger.glb, the 3D model that the page turns and visitors can download.
import sys
from pathlib import Path

from build123d import *

R = 8  # drawn 56 px wide on the page, so 7 px per mm


def rest(r):
    """A round pad with a flat middle. src/canvas.ts keeps the point under its center on the surface."""
    return 0.2 * r * r / R + R * (r / R) ** 8


TOP = rest(R)
with BuildPart() as pad:
    with BuildSketch(Plane.XZ):
        with BuildLine():
            Spline([(r, rest(r)) for r in (0, 2, 4, 5, 6, 6.6, 7.1, 7.5, 7.8, R)], tangents=((1, 0), (0, 1)))
            Polyline((R, TOP), (R, TOP + 0.6), (0, TOP + 0.6), (0, 0))
        make_face()
    revolve(axis=Axis.Z)
rubber = pad.part
for z, r in ((2.6, 6.35), (4.2, 7.0), (5.8, 7.42), (7.4, 7.74), (9, 7.95)):  # grip grooves
    rubber -= Pos(0, 0, z) * (Cylinder(R + 1, 0.22) - Cylinder(r - 0.12, 0.22))

LIGHTS = (13, 16.2, 19.4)  # SA1, RA, PC: the page draws the glow and the names on top
housing = Pos(0, 0, 16.2) * Cylinder(R, 10.4)
housing = fillet(housing.edges(), 0.7)
fork = Pos(0, 0, 26.5) * Box(9, 10, 12)
pin = Pos(0, 0, 25.6) * Rot(90, 0, 0) * Cylinder(2.7, 13)
link = Pos(0, 0, 40) * Cylinder(R - 0.6, 19)

PARTS = {
    "rubber": rubber,
    "neck": Pos(0, 0, 10.6) * Cylinder(R - 0.9, 1.2),
    "housing": housing,
    "bezels": Compound([Pos(-3.2, -7.6, z) * Rot(90, 0, 0) * (Cylinder(1.45, 2) - Cylinder(1.15, 3)) for z in LIGHTS]),
    "fork": fillet(fork.edges().filter_by(Axis.Z), 1.6),
    "hub": Pos(0, 0, 25.6) * Rot(90, 0, 0) * Cylinder(4.1, 11.4),
    "pin": chamfer(pin.edges(), 0.4),
    "link": fillet(link.edges(), 0.9),
    "band": Pos(0, 0, 34) * Cylinder(R - 0.45, 1.6),
}

def name(text, z):
    """Raised letters that follow the curve of the housing."""
    letters = extrude(Plane.XZ.offset(4) * Pos(-1.1, z) * Text(text, 2, font="Arial", font_style=FontStyle.BOLD, align=(Align.MIN, Align.CENTER)), 5)
    return letters & Pos(0, 0, z) * Cylinder(R + 0.12, 4)


COLORS = {"rubber": "#ffca1f", "neck": "#0c0e10", "housing": "#2b333c", "bezels": "#aab2ba", "fork": "#59626b", "hub": "#8d969f", "pin": "#dfe4e8", "link": "#2b333c", "band": "#ffca1f"}

if __name__ == "__main__":
    model = dict(PARTS)
    for light, z in zip(("SA1", "RA", "PC"), LIGHTS):
        model[light] = Pos(-3.2, -7.4, z) * Rot(90, 0, 0) * Cylinder(1.15, 1.6)
        model[f"{light} name"] = name(light, z)
    for label, part in model.items():
        assert part.volume > 0, label
        part.label, part.color = label, Color(COLORS.get(label, "#ffffff"))
    # First, because shapes keep the finest mesh made so far and the page needs a small file.
    glb = Path(__file__).parents[1] / "public" / "touchcode-finger.glb"
    export_gltf(Compound(label="TouchCode finger", children=list(model.values())), str(glb), binary=True, linear_deflection=0.05, angular_deflection=0.3)
    print(glb.name, glb.stat().st_size)
    out = Path(sys.argv[1])
    for label, part in PARTS.items():
        export_stl(part, str(out / f"{label}.stl"), tolerance=0.01, angular_tolerance=0.08)
