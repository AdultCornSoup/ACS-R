#!/usr/bin/env python3
"""Synthesises assets/sounds/enma_shatter.wav: space shattering, for 次元斬絕.

Original sound, made from noise and sine waves only. It plays from the moment the picture
breaks, on top of the slash and explosion sounds the attack already has. Layers:
  glass  pieces that ring on (short dull ticks sound like plastic), nearly all of it at 4-10 kHz
  rise   stacked harmonics sliding upwards: the energy climbing out of the break
  air    a clean hiss that gets thinner and higher, the long tail
  floor  a steady 40-80 Hz hum below the first part, no thump
Loudest in the first half second, a quick fall after it, then the bright tail.
"""
from pathlib import Path
import wave
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

RATE, LENGTH = 44100, 2.8
OUT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02/assets/sounds/enma_shatter.wav"
rng = np.random.default_rng(1199)
n = int(RATE * LENGTH)
now = np.arange(n) / RATE


def band(x, low, high, order=3):
    return sosfiltfilt(butter(order, [low, high], "bandpass", fs=RATE, output="sos"), x)


def add(mix, at, x):
    i = int(at * RATE)
    x = x[:max(0, n - i)]
    mix[i:i + len(x)] += x


def even(x):
    """Same loudness over the first 0.3 s for every layer, so that the levels below mean something."""
    return x / np.sqrt((x[:int(.3 * RATE)] ** 2).mean())


def shard(pitch, ring):
    """A piece of glass: hardly any click, high modes that do not fit together and ring on."""
    t = np.arange(int(RATE * min(ring * 6, 1.2))) / RATE
    out = np.zeros(len(t))
    for ratio, level in ((1, 1), (rng.uniform(1.17, 1.33), .7), (rng.uniform(1.5, 1.75), .55), (rng.uniform(1.95, 2.3), .3)):
        f = pitch * ratio
        if f < 11500:
            out += level * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / (ring / ratio))
    return out * np.minimum(1, t / .0004)


glass = np.zeros(n)
for _ in range(2000):                                        # the pane going: a dense spray
    at = rng.exponential(.22)
    if at < 1.2:
        add(glass, at, shard(2 ** rng.uniform(np.log2(4300), np.log2(9300)), rng.uniform(.008, .045)) * min(4, rng.pareto(2.3) + .12) * np.exp(-at / .9))
for _ in range(110):                                         # single pieces, ever higher and fewer
    at = rng.uniform(.05, 1) ** 1.6 * 2
    add(glass, at, shard(rng.uniform(5000, 7200) + 1500 * at, rng.uniform(.05, .16)) * rng.uniform(.5, 1.8) * np.exp(-at / .9))
snap = band(rng.normal(size=n), 3500, 10500) * np.exp(-now / .018)
glass = even(glass) + even(snap) * .55

# from 620 Hz up to about 2 kHz; its harmonics reach 10 kHz, the lower ones fade first
rise = np.zeros(n)
for voice in (.994, 1, 1.0065):
    f0 = 620 * voice * 2 ** (1.7 * (1 - np.exp(-now / .75)) / (1 - np.exp(-2 / .75)))
    phase = 2 * np.pi * np.cumsum(f0) / RATE
    for k in range(1, 15):
        f = f0 * k
        inside = np.clip((10500 - f) / 1500, 0, 1)
        rise += np.sin(phase * k + rng.uniform(0, 6.28)) * inside * np.minimum(1, f / 5200) * np.exp(-now / (.42 + .03 * k))
rise = even(rise * np.minimum(1, now / .03))

# hiss whose lower edge climbs
hiss = rng.normal(size=n)
climb = np.clip(now / 1.6, 0, 1)
air = band(hiss, 4200, 9800) * (1 - climb) + band(hiss, 7000, 10800) * climb
air = even(air * (np.exp(-now / .28) + .3 * np.exp(-now / .85)) * np.minimum(1, now / .002))

floor = np.sin(2 * np.pi * 52 * now) + .6 * np.sin(2 * np.pi * 71 * now + 1) + .5 * even(band(hiss, 40, 80, 2))
floor = even(floor * np.minimum(1, now / .025) * np.exp(-now / .36))
# a little of the middle, so that it is clear but not thin
body = even(band(rng.normal(size=n), 260, 2600, 2) * np.exp(-now / .16))

mix = glass + .3 * rise + .42 * air + .62 * floor + .27 * body

# a clear, bright space around it
t = now[:int(.9 * RATE)]
space = band(rng.normal(size=len(t)) * np.exp(-t / .2), 5000, 10000)
wet = fftconvolve(mix, space)[:n]
mix += wet / np.abs(wet).max() * np.abs(mix).max() * .13

mix = sosfilt(butter(1, 7800, "lowpass", fs=RATE, output="sos"), mix)      # takes the edge off the top
mix = sosfilt(butter(2, 10800, "lowpass", fs=RATE, output="sos"), mix)
mix *= np.minimum(1, now / .0006) * np.clip((LENGTH - now) / .5, 0, 1)
mix = np.tanh(mix / np.abs(mix).max() * 1.25)                # only the highest peaks are touched
pcm = (mix / np.abs(mix).max() * .97 * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(RATE)
    f.writeframes(pcm.tobytes())
print(OUT.name, LENGTH, "s", OUT.stat().st_size, "bytes")
