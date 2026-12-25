#!/usr/bin/env python3
"""Synthesises assets/sounds/enma_shatter.wav, the sound of 次元斬絕: 咻咻咻咻, 喀鏘, glass.

Original sound, made from noise and sine waves only. It starts with the cut-in and its
moments follow the picture (standalone-enma-fx.js, zetsuOverlay):
  SWINGS  four swings of the blade, nothing but torn air
  CLICK   "ka": the guard meets the sheath, and "ching": the steel rings on
  BREAK   the screen shatters like a pane of glass
  FALL    the pieces come loose, fall and scatter
"""
from pathlib import Path
import wave
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
SWINGS, CLICK, CHING = (0, .11, .22, .33), .5, .545      # SWINGS: also in zetsuOverlay
BREAK, FALL, LENGTH = .8, 1.45, 2.9                       # ENMA.delay, half of ENMA.storm.seconds later
OUT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02/assets/sounds/enma_shatter.wav"
rng = np.random.default_rng(1199)


def times(seconds):
    return np.arange(int(RATE * seconds)) / RATE


def band(x, low, high):
    return sosfilt(butter(2, [low, high], "bandpass", fs=RATE, output="sos"), x)


def track():
    return np.zeros(int(RATE * LENGTH))


def add(mix, at, x, gain=1.0):
    i = int(at * RATE)
    x = x[:max(0, len(mix) - i)]
    mix[i:i + len(x)] += x * gain


def loud(x, peak, drive):
    """Presses the peaks down and scales to the given peak."""
    x = np.tanh(x / np.abs(x).max() * drive)
    return x / np.abs(x).max() * peak


def room(x, decay, wet):
    t = times(decay * 4)
    y = fftconvolve(x, band(rng.normal(size=len(t)) * np.exp(-t / decay), 600, 12000))[:len(x)]
    return x + y / np.abs(y).max() * np.abs(x).max() * wet


def swing(top):
    """咻: noise whose pitch jumps up and sinks again as the blade goes by."""
    t = times(.13)
    k = t / t[-1]
    centre = np.log2(900) + (np.log2(top) - np.log2(900)) * np.sin(np.pi * k ** .62) ** 1.3
    noise, out = rng.normal(size=len(t)), np.zeros(len(t))
    for c in np.arange(np.log2(700), np.log2(9000), .25):
        x = band(noise, 2 ** (c - .13), 2 ** (c + .13))
        out += x / x.std() * np.exp(-((c - centre) / .33) ** 2)
    return out * np.sin(np.pi * k ** .75) ** 2


def shard(pitch, decay):
    """One piece of glass striking something: a tick and the modes of a small plate."""
    t = times(min(decay * 6, .9))
    out = rng.normal(size=len(t)) * np.exp(-t / .0007) * .9
    for ratio, level in ((1, 1), (rng.uniform(1.5, 1.9), .8), (rng.uniform(2.3, 2.9), .6), (rng.uniform(3.4, 4.2), .4)):
        if pitch * ratio < 17000:
            out += level * np.sin(2 * np.pi * pitch * ratio * t + rng.uniform(0, 6.28)) * np.exp(-t / (decay / ratio ** .8))
    return out


# 咻咻咻咻
air = track()
for at, top in zip(SWINGS, (4300, 5200, 4600, 6200)):
    add(air, at, swing(top))
air = loud(room(air, .05, .12), .62, 1.8)

# 喀鏘
steel = track()
t = times(.06)
add(steel, CLICK, sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((780, .9, .009), (1650, 1, .008), (2900, .5, .006))) * np.minimum(1, t / .0004))
t = times(.02)
add(steel, CLICK, band(rng.normal(size=len(t)) * np.exp(-t / .003), 1200, 9000), 1.2)
t = times(1.0)
ching = sum(a * (np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * (f * 1.0004 + .6) * t)) / 2 * np.exp(-t / d)
            for f, a, d in ((2730, .55, .16), (4180, 1, .24), (5920, .8, .2), (7650, .6, .14), (9870, .4, .09)))
add(steel, CHING, ching * np.minimum(1, t / .0008))
t = times(.03)
add(steel, CHING, band(rng.normal(size=len(t)) * np.exp(-t / .005), 3000, 14000), 1.6)
steel = loud(room(steel, .12, .15), .8, 1.6)
steel[int(BREAK * RATE):] *= .45                           # it rings on under the glass

# the pane breaks: a hard burst, then a dense rain of shards that thins out
glass = track()
t = times(.5)
burst = band(rng.normal(size=len(t)), 2200, 15000)
add(glass, BREAK, burst / burst.std() * (np.exp(-t / .012) + .35 * np.exp(-t / .07)), 1.1)
thud = band(rng.normal(size=len(t)), 180, 900)
add(glass, BREAK, thud / thud.std() * np.exp(-t / .022), .8)
add(glass, BREAK, np.sin(2 * np.pi * (55 * t + 4.5 * (1 - np.exp(-t / .04)))) * np.exp(-t / .09), 1.1)
for _ in range(12):                                         # the big pieces
    add(glass, BREAK + rng.uniform(0, .05), shard(rng.uniform(1300, 2800), rng.uniform(.03, .07)), rng.uniform(.5, 1))
for _ in range(620):
    d = rng.exponential(.18)
    if d < .75:
        add(glass, BREAK + d, shard(2 ** rng.uniform(np.log2(2600), np.log2(9500)), rng.uniform(.004, .022)), min(1.4, .22 * rng.pareto(1.7) + .1) * np.exp(-d / .5))

# the pieces fall: a second, looser crash, and single ones that bounce and tinkle out
t = times(.3)
burst = band(rng.normal(size=len(t)), 2800, 15000)
add(glass, FALL, burst / burst.std() * np.minimum(1, t / .01) * np.exp(-t / .06), .3)
for _ in range(420):
    d = rng.gamma(1.8, .11)
    if d < 1.1:
        add(glass, FALL + d, shard(2 ** rng.uniform(np.log2(2800), np.log2(9500)), rng.uniform(.005, .03)), min(1.2, .2 * rng.pareto(1.7) + .08) * np.exp(-d / .45))
for _ in range(16):
    at, gap, level, pitch = FALL + rng.uniform(.05, .5), rng.uniform(.07, .15), rng.uniform(.35, .7), rng.uniform(3000, 7000)
    while gap > .018 and at < LENGTH - .3:
        add(glass, at, shard(pitch * rng.uniform(.97, 1.03), rng.uniform(.03, .08)), level)
        at, gap, level = at + gap, gap * .68, level * .66
glass = loud(room(glass, .16, .16), .92, 3.4)

mix = air + steel + glass
mix *= np.clip((LENGTH - np.arange(len(mix)) / RATE) / .4, 0, 1)
pcm = (mix / max(1, np.abs(mix).max() / .95) * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
    f.writeframes(pcm.tobytes())
print(OUT.name, round(len(pcm) / RATE, 2), "s", OUT.stat().st_size, "bytes")
