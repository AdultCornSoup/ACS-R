#!/usr/bin/env python3
"""Make the 神秘挑戰 music (minigames/mystery-challenge/audio) loop without a seam.

Usage: python3 scripts/build-stair-bgm.py assets-src/mystery-challenge/bgm.mp3

The source is 16 beats at 120 BPM: a loop of exactly 8 s. Its file is 8.112 s:
silence at both ends, and the attack of the first beat is missing. This takes
the music between the silences, fills the missing 43 ms with the same beat from
elsewhere in the song, and closes the ring at exactly 8 s.

The MP3 is written with MARGIN seconds of the same ring before and after it.
MP3 decoders add or trim a few ms at the ends; the game loops between
LOOP_START and LOOP_START + 8 s, inside the margins, so that never shows.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "ro-survivors-frontend-2026-12-02" / "minigames" / "mystery-challenge" / "audio" / "bgm-loop.mp3"
SR, BEAT, LOOP, MARGIN = 48000, 24000, 8 * 48000, 12000
FADE = 384  # 8 ms


def main():
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    x = np.frombuffer(raw, "<f4").reshape(-1, 2).astype(float)
    loud = np.nonzero(np.abs(x).max(1) > .02)[0]
    first, last = loud[0] + 8, loud[-1] - 8          # the music without its silent ends
    # Fill [last - FADE, first + LOOP + FADE] with the same beat, `lag` later in
    # the song: the one whose sound runs on most like the music on both sides.
    a, b = last - FADE, first + LOOP + FADE
    best = None
    for beat in range(1, 15):
        for shift in range(-48, 49):
            src = a - LOOP + beat * BEAT + shift
            if src < first or src + (b - a) > last:
                continue
            after = np.s_[src + (b - a) - FADE:src + (b - a) + 2400]
            before = np.s_[src - 1200:src + FADE]
            if after.stop > last or before.start < first:
                continue
            near = np.concatenate([x[a - 1200:a + FADE], x[first:first + FADE + 2400]])
            cand = np.concatenate([x[before], x[after]])
            score = (near * cand).sum() / np.sqrt((near ** 2).sum() * (cand ** 2).sum())
            if best is None or score > best[0]:
                best = (score, beat, shift, src)
    score, beat, shift, src = best
    print(f"music {first / SR:.3f}-{last / SR:.3f} s; gap {(first + LOOP - last) / SR * 1000:.0f} ms filled from beat {beat} ({shift:+d} samples, match {score:.2f})")
    patch = x[src:src + (b - a)]
    k = np.linspace(0, 1, FADE)[:, None]
    up, down = np.sin(k * np.pi / 2) ** 2, np.cos(k * np.pi / 2) ** 2
    ring = np.zeros((LOOP, 2))                        # ring[0] is the first sample of the source's music
    ring[:last - first] = x[first:last]
    n = a - first
    ring[n:n + FADE] = x[a:a + FADE] * down + patch[:FADE] * up
    ring[n + FADE:] = patch[FADE:len(patch) - FADE]
    ring[:FADE] = patch[-FADE:] * down + x[first:first + FADE] * up
    ring = np.roll(ring, first - round(.070 * SR), axis=0)  # start just before the first beat
    out = np.concatenate([ring[-MARGIN:], ring, ring[:MARGIN]])
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
                    "-c:a", "libmp3lame", "-b:a", "320k", "-map_metadata", "-1", str(OUT)],
                   check=True, input=out.astype("<f4").tobytes())


if __name__ == "__main__":
    main()
