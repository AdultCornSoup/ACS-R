#!/usr/bin/env python3
"""Synthesises assets/sounds/enma_shatter.wav: space breaking, for 次元斬絕.

Original sound, made from noise and sine waves only. It starts with the cut-in and its
moments follow the picture (standalone-enma-fx.js, zetsuOverlay):
  0      a flurry of blade cuts, faster and faster
  HUSH   everything stops
  CLICK  the sword goes home in its sheath
  BREAK  the screen shatters: a crack, a deep thump, glass, the rift humming behind it,
         and the last cuts of the storm ringing through it
  FALL   the pieces come loose and fall
"""
from pathlib import Path
import wave
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE, OUT_RATE = 44100, 22050
HUSH, CLICK, BREAK, FALL, LENGTH = .385, .44, .55, 1.2, 2.6   # BREAK: ENMA.delay, FALL: half of ENMA.storm.seconds later
OUT = Path(__file__).resolve().parent.parent / "ro-survivors-frontend-2026-12-02/assets/sounds/enma_shatter.wav"
rng = np.random.default_rng(1199)
mix = np.zeros(int(RATE * LENGTH))


def band(x, low, high):
    return sosfilt(butter(2, [low, high], "bandpass", fs=RATE, output="sos"), x)


def add(at, x, gain=1.0):
    i = int(at * RATE)
    x = x[:max(0, len(mix) - i)]
    mix[i:i + len(x)] += x * gain


def times(seconds):
    return np.arange(int(RATE * seconds)) / RATE


def shard(pitch, decay):
    """One piece of glass: a click and a few partials that do not fit together."""
    t = times(decay * 5)
    out = sum(a * np.sin(2 * np.pi * pitch * k * rng.uniform(.985, 1.015) * t + rng.uniform(0, 6.28)) * np.exp(-t / (decay / k ** .7))
              for k, a in ((1, 1), (1.58, .7), (2.31, .5), (3.17, .3)) if pitch * k < 10500)
    return out * np.minimum(1, t / .0006) + rng.normal(size=len(t)) * np.exp(-t / .0015) * .8


def crack(decay, low, high):
    t = times(decay * 6)
    x = band(rng.normal(size=len(t)) * np.exp(-t / decay), low, high)
    return x / np.abs(x).max()


def cut(pitch, ring, rush=.07):
    """One blade cut: air torn from low to high, then the steel ringing."""
    t = times(ring * 5)
    k = np.clip(t / rush, 0, 1)
    noise = rng.normal(size=len(t))
    low, high = band(noise, 700, 2600), band(noise, 3500, 9500)
    tear = (low / low.std() * (1 - k) + high / high.std() * k) * np.sin(np.pi * np.clip(t / (rush * 1.5), 0, 1)) ** 2 * .3
    steel = np.zeros(len(t))
    for ratio, level in ((1, .8), (1.34, .6), (1.79, .7), (2.41, .5), (2.93, .35)):
        f = pitch * ratio * rng.uniform(.99, 1.01)
        if f < 10200:   # two strings a few Hz apart: the ring shimmers
            steel += level * (np.sin(2 * np.pi * f * t) + np.sin(2 * np.pi * (f + rng.uniform(5, 14)) * t)) / 2 * np.exp(-t / (ring / ratio ** .5))
    return tear + steel * np.clip((t - rush * .35) / .012, 0, 1) * .34


# the flurry
for i, at in enumerate((0, .085, .155, .21, .255, .29, .32, .345)):
    add(at, cut(rng.uniform(2300, 3900), .1 + .05 * (i % 2), .05), .5 + .05 * i)
# a little room, then the hush: the ringing is choked, not faded
t = times(.25)
room = band(rng.normal(size=len(t)) * np.exp(-t / .06), 500, 8000)
wet = fftconvolve(mix, room)[:len(mix)]
mix += wet / np.abs(wet).max() * np.abs(mix).max() * .25
mix = np.tanh(mix / np.abs(mix).max() * 2.2) * .8
t = np.arange(len(mix)) / RATE
mix *= np.clip((HUSH + .02 - t) / .02, 0, 1)

# the sheath: a short slide of steel on wood, then the guard meets its mouth
t = times(.05)
slide = band(rng.normal(size=len(t)), 2500, 8000)
add(CLICK - .05, slide / np.abs(slide).max() * (t / .05) ** 2, .16)
for at, gain in ((CLICK, .95), (CLICK + .011, .55)):
    t = times(.09)
    add(at, sum(a * np.sin(2 * np.pi * f * t) * np.exp(-t / d) for f, a, d in ((620, .7, .008), (1450, .8, .01), (3150, .6, .012), (5700, .35, .025))) * np.minimum(1, t / .0004), gain * .5)
    add(at, crack(.0035, 1200, 9000), gain * .6)

before, mix = mix, np.zeros(len(mix))   # kept apart, so that the hush stays a hush

# the break
add(BREAK, crack(.02, 500, 9500), 1.0)
add(BREAK + .017, crack(.045, 900, 7000), .5)
t = times(.7)
add(BREAK, np.sin(2 * np.pi * (42 * t + 95 * .05 * (1 - np.exp(-t / .05)))) * np.exp(-t / .16) * np.minimum(1, t / .002), .75)
for _ in range(110):
    d = rng.exponential(.17)
    if d < .6:
        add(BREAK + d, shard(rng.uniform(1500, 6500), rng.uniform(.025, .09)), .26 * np.exp(-d / .4) * rng.uniform(.4, 1))

# the rift: a sinking, beating hum and air drawn into the gaps
t = times(1.35)
phase = 2 * np.pi * np.cumsum(105 + 330 * np.exp(-t / .22)) / RATE
hum = (np.sin(phase) + .6 * np.sin(phase * 1.503) + .4 * np.sin(phase * 2.02)) * (.6 + .4 * np.sin(2 * np.pi * 13 * t))
add(BREAK, hum * np.minimum(1, t / .03) * np.exp(-t / .5), .34)
air = band(rng.normal(size=len(t)), 300, 1700)
add(BREAK, air / np.abs(air).max() * np.sin(np.pi * np.clip(t / 1.3, 0, 1)) ** 1.5, .2)

# the storm: thinner cuts through the broken picture, every ENMA.storm.interval
for i in range(1, 5):
    add(BREAK + .15 * i - .03, cut(rng.uniform(3000, 4600), .13, .05), 1.1 - .1 * i)

# the pieces fall
add(FALL, crack(.03, 700, 7500), .6)
for _ in range(85):
    d = rng.gamma(2.2, .085)
    if d < .8:
        add(FALL + d, shard(rng.uniform(2000, 7000) * (1 - .3 * d), rng.uniform(.025, .1)), .42 * np.exp(-d / .45) * rng.uniform(.35, 1))

# a wide room around it
t = times(.9)
room = band(rng.normal(size=len(t)) * np.exp(-t / .24), 250, 7000)
wet = fftconvolve(mix, room)[:len(mix)]
mix = mix / np.abs(mix).max() + .3 * wet / np.abs(wet).max()

# evened out, so that the glass and the rift carry through the fight and not only the first crack
level = np.sqrt(np.convolve(mix ** 2, np.hanning(1764) / np.hanning(1764).sum(), "same")) + 1e-4
top = level.max()
mix *= np.minimum((top / level) ** .32, 2.4)
mix = np.tanh(mix / np.abs(mix).max() * 2.6)
mix[:int(BREAK * RATE)] = 0
mix += before
mix *= np.minimum(1, (LENGTH - np.arange(len(mix)) / RATE) / .35)
low = sosfilt(butter(8, 10200, "lowpass", fs=RATE, output="sos"), mix)[::RATE // OUT_RATE]
pcm = (low / np.abs(low).max() * .92 * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(OUT_RATE)
    f.writeframes(pcm.tobytes())
print(OUT.name, len(pcm) / OUT_RATE, "s", OUT.stat().st_size, "bytes")
