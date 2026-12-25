#!/usr/bin/env python3
"""Synthesises assets/sounds/enma_shatter.wav: the screen shattering, for 次元斬絕.

Original sound, made from noise and sine waves only. It plays from the moment the picture
breaks, on top of the slash and explosion sounds the attack already has:
  one hard blow with a lot of weight below it, a dense wash of fine glass right after it
  (no single chimes), and one long fall-off with a few late pieces.
SHAPE says how loud each band is over time; the texture inside the bands is glass.
"""
from pathlib import Path
import wave
import numpy as np
from scipy.signal import butter, sosfiltfilt

RATE, LENGTH = 44100, 2.4
OUT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02/assets/sounds/enma_shatter.wav"
rng = np.random.default_rng(1199)
n = int(RATE * LENGTH)
now = np.arange(n) / RATE

# dB of each band at these moments (seconds)
WHEN = (0, .035, .08, .2, .35, .6, .8, 1.05, 1.4, 1.9, 2.4)
SHAPE = {
    (40, 90): (-10, -6, -8, -8, -10, -14, -18, -25, -34, -48, -70),
    (90, 180): (-9, -10, -10, -9, -12, -20, -25, -32, -43, -57, -75),
    (180, 355): (-8, -11, -15, -15, -19, -24, -30, -35, -46, -62, -80),
    (355, 710): (-6, -9, -11, -12, -16, -21, -25, -31, -43, -60, -80),
    (710, 1400): (-6, -12, -15, -15, -17, -20, -24, -29, -37, -53, -75),
    (1400, 2800): (-9, -14, -13, -13, -16, -18, -21, -25, -32, -44, -70),
    (2800, 4500): (-10, -16, -12, -13, -16, -20, -24, -28, -35, -46, -70),
    (4500, 7000): (-11, -15, -6, -9, -12, -18, -23, -28, -34, -42, -70),
    (7000, 10000): (-13, -16, -8, -9, -10, -16, -21, -26, -31, -39, -70),
    (10000, 14000): (-14, -17, -9, -10, -11, -17, -22, -26, -30, -38, -70),
    (14000, 18000): (-16, -19, -13, -15, -16, -20, -24, -28, -33, -40, -70),
}


def band(x, edges):
    return sosfiltfilt(butter(4, edges, "bandpass", fs=RATE, output="sos"), x)


def add(mix, at, x):
    i = int(at * RATE)
    x = x[:max(0, n - i)]
    mix[i:i + len(x)] += x


def shard(pitch, decay):
    """One small piece striking another: a tick and a few modes, gone at once."""
    t = np.arange(int(RATE * decay * 6)) / RATE
    out = rng.normal(size=len(t)) * np.exp(-t / .0012) * 1.2
    for ratio, level in ((1, 1), (rng.uniform(1.4, 1.9), .8), (rng.uniform(2.2, 2.9), .6)):
        if pitch * ratio < 18000:
            out += level * np.sin(2 * np.pi * pitch * ratio * t + rng.uniform(0, 6.28)) * np.exp(-t / (decay / ratio ** .7))
    return out


# glass: thousands of pieces, thick at first and then single ones; hiss fills the gaps
glass = np.zeros(n)
for _ in range(5200):
    at = rng.exponential(.33)
    if at < LENGTH - .1:
        add(glass, at, shard(2 ** rng.uniform(np.log2(1500), np.log2(13000)), rng.uniform(.002, .009)) * min(6, rng.pareto(2.2) + .15))
for _ in range(60):
    add(glass, rng.uniform(.4, 1.9), shard(2 ** rng.uniform(np.log2(3000), np.log2(9000)), rng.uniform(.01, .03)) * rng.uniform(.4, 1.6))
glass += rng.normal(size=n) * .45
# the blow: rough noise that crumbles
crumble = np.zeros(n)
for _ in range(700):
    t = np.arange(int(RATE * .05)) / RATE
    add(crumble, rng.exponential(.35), rng.normal(size=len(t)) * np.exp(-t / rng.uniform(.004, .014)) * rng.uniform(.3, 1.5))
crumble += rng.normal(size=n) * .4

mix = np.zeros(n)
smooth = np.hanning(int(.08 * RATE))
smooth /= smooth.sum()
for edges, levels in SHAPE.items():
    x = band(glass if edges[0] >= 1400 else crumble, edges)
    if edges[0] < 1400:                                                # the blow stays under the glass
        levels = [v - 5 * max(0, 1 - at / .8) for at, v in zip(WHEN, levels)]
    x /= np.sqrt(np.convolve(x ** 2, smooth, "same")) + 1e-9          # even over time, the grain stays
    mix += x * 10 ** (np.interp(now, WHEN, levels) / 20)

# the very first instant: a crack over the whole range and a drop in the deep
mix += rng.normal(size=n) * np.exp(-now / .0035) * .6
mix += np.sin(2 * np.pi * (48 * now + 5 * (1 - np.exp(-now / .035)))) * np.exp(-now / .13) * .16
# one brighter piece late on
t = now[:int(.4 * RATE)]
add(mix, .58, sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((6890, .16, .045), (9420, .08, .03), (4310, .05, .05))))

mix *= np.minimum(1, now / .0008)
mix = np.tanh(mix / np.abs(mix).max() * 1.3)
pcm = (mix / np.abs(mix).max() * .97 * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
    f.writeframes(pcm.tobytes())
print(OUT.name, LENGTH, "s", OUT.stat().st_size, "bytes")
