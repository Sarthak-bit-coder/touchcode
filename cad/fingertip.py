# The robot fingertip on the page, made with build123d. Sizes in mm, chosen by us. Not a copy of any real hand.
# Tip at z = 0, pointing down, front facing -Y. Run `python fingertip.py OUT_FOLDER` to write one STL per part.
import sys
from pathlib import Path

from build123d import *

R = 8  # drawn 56 px wide on the page, so 7 px per mm


def rest(r):
    """Same outline as restOn() in src/canvas.ts, so the drawn finger touches the surface where the model does."""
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

if __name__ == "__main__":
    out = Path(sys.argv[1])
    for name, part in PARTS.items():
        assert part.volume > 0, name
        export_stl(part, str(out / f"{name}.stl"), tolerance=0.01, angular_tolerance=0.08)
        print(name, round(part.volume, 1))
