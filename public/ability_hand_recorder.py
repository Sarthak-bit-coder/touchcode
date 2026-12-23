"""Record touch from a PSYONIC Ability Hand for TouchCode.

EXPERIMENTAL. This has never been tried on a real hand. Never use it on a hand that someone is wearing.

It only asks the hand for its sensor readings. PSYONIC's manual (section 3.3.2) says this
read-only mode gets data without affecting the hand. No movement command is ever sent.

1. Put this file in an empty folder. PSYONIC's library also saves config.py and ability_hand.log there.
2. Install the library: pip install ability-hand==0.2.2
3. On the hand, turn on byte stuffing (settings We46 and We47 in PSYONIC's documents).
4. Connect the hand by cable, then run: python ability_hand_recorder.py --port COM3
5. Slide a fingertip over a surface at a steady speed you know, then open touch.csv on the TouchCode page.
"""
import argparse
import csv
import statistics
import time

SENSORS = [f"{finger} {site}" for finger in ("index", "middle", "ring", "pinky", "thumb") for site in range(6)]


class Touch:
    """Keeps every touch reading with the time it arrived."""

    def __init__(self):
        self.rows = []

    def update_fsr(self, values):
        self.rows.append((time.perf_counter(), values))

    def ignore(self, _):
        pass

    update_pos = update_vel = update_cur = update_hot_cold = ignore


def record(client, seconds):
    from ah_wrapper.ah_api import create_misc_msg

    touch = Touch()
    client.hand.add_observer(touch)
    ask = create_misc_msg(cmd=0xA0, addr=client.hand.addr)  # 0xA0: read only, with touch
    asked, start = [], time.perf_counter()
    turn = start
    while (now := time.perf_counter()) < start + seconds:
        asked.append(now)
        client.send_command(ask)  # never call this empty: it would send the library's stored position
        # Wait for the next turn instead of a fixed time, so delays do not add up.
        turn = max(turn + 1 / client.rate_hz, now)
        time.sleep(max(0, turn - time.perf_counter()))
    time.sleep(0.2)  # let the last replies arrive
    client.hand.remove_observer(touch)
    if len(asked) == len(touch.rows):
        # Replies reach Python in bursts, so the time of each question is steadier than the time of its answer.
        return [(at, values) for at, (_, values) in zip(asked, touch.rows)]
    print(f"Warning: {len(asked)} requests but {len(touch.rows)} replies. The times in this file are less exact.")
    return touch.rows


def save(rows, path):
    """Save the sensor that changed most. Returns its name and the readings per second."""
    best = max(range(len(SENSORS)), key=lambda i: statistics.pstdev(values[i] for _, values in rows))
    start, last = rows[0][0], -1.0
    with open(path, "w", newline="") as file:
        out = csv.writer(file)
        out.writerow(["time_s", "force"])
        for at, values in rows:
            t = round(at - start, 6)
            if t > last:  # two readings can arrive together
                out.writerow([f"{t:.6f}", f"{values[best]:.6f}"])
                last = t
    return SENSORS[best], (len(rows) - 1) / (rows[-1][0] - start)


def main():
    parser = argparse.ArgumentParser(description="Record touch from a PSYONIC Ability Hand. Experimental.")
    parser.add_argument("--port", required=True, help="the hand's port, such as COM3 or /dev/ttyUSB0")
    parser.add_argument("--seconds", type=float, default=3)
    parser.add_argument("--out", default="touch.csv")
    args = parser.parse_args()
    if input("This is untested on a real hand. Type yes if nobody is wearing it: ").strip().lower() != "yes":
        return
    from ah_wrapper import AHSerialClient

    client = AHSerialClient(port=args.port, write_thread=False)  # no write thread, so nothing is sent on its own
    try:
        rows = record(client, args.seconds)
    finally:
        client.close()
    if len(rows) < 2:
        raise SystemExit("No touch readings arrived. Check the cable, the port and byte stuffing (We46 and We47).")
    sensor, rate = save(rows, args.out)
    print(f"Saved {args.out}: {len(rows)} readings from the {sensor} sensor, about {rate:.0f} a second.")


if __name__ == "__main__":
    main()
