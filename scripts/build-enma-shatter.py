#!/usr/bin/env python3
"""Synthesises assets/sounds/enma_shatter.wav: space breaking, for 次元斬絕.

Original sound, made from noise and sine waves only. Its moments follow the
picture (standalone-enma-fx.js, zetsuOverlay), which starts it with the first crack:
  0      cracks run over the screen, faster and faster
  BREAK  the screen shatters: a crack, a deep thump, glass, the rift humming behind it
  FALL   the pieces come loose and fall
"""
from pathlib import Path
import wave
import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt

RATE, OUT_RATE = 44100, 22050
BREAK, FALL, LENGTH = .2475, .2475 + .65, 2.3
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


# cracks running out, closer together and louder towards the break
for k in np.linspace(0, 1, 13):
    at = BREAK * (1 - (1 - k) ** 1.7) * .93
    add(at, crack(rng.uniform(.004, .009), rng.uniform(900, 2200), rng.uniform(5000, 9500)), .16 + .3 * k)
    add(at, shard(rng.uniform(2600, 5200), .02), .03 + .05 * k)

# the break
add(BREAK, crack(.02, 500, 9500), 1.0)
add(BREAK + .017, crack(.045, 900, 7000), .5)
t = times(.7)
add(BREAK, np.sin(2 * np.pi * (42 * t + 95 * .05 * (1 - np.exp(-t / .05)))) * np.exp(-t / .16) * np.minimum(1, t / .002), .75)
for _ in range(110):
    d = rng.exponential(.17)
    if d < .6:
        add(BREAK + d, shard(rng.uniform(1500, 6500), rng.uniform(.025, .09)), .34 * np.exp(-d / .4) * rng.uniform(.4, 1))

# the rift: a sinking, beating hum and air drawn into the gaps
t = times(1.35)
phase = 2 * np.pi * np.cumsum(105 + 330 * np.exp(-t / .22)) / RATE
hum = (np.sin(phase) + .6 * np.sin(phase * 1.503) + .4 * np.sin(phase * 2.02)) * (.6 + .4 * np.sin(2 * np.pi * 13 * t))
add(BREAK, hum * np.minimum(1, t / .03) * np.exp(-t / .5), .34)
air = band(rng.normal(size=len(t)), 300, 1700)
add(BREAK, air / np.abs(air).max() * np.sin(np.pi * np.clip(t / 1.3, 0, 1)) ** 1.5, .2)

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
quiet = np.arange(len(mix)) / RATE < BREAK
mix *= np.where(quiet, 1, np.minimum((top / level) ** .32, 2.4))
mix = np.tanh(mix / np.abs(mix).max() * 2.6)
mix *= np.minimum(1, (LENGTH - np.arange(len(mix)) / RATE) / .35)
low = sosfilt(butter(8, 10200, "lowpass", fs=RATE, output="sos"), mix)[::RATE // OUT_RATE]
pcm = (low / np.abs(low).max() * .92 * 32767).astype("<i2")
with wave.open(str(OUT), "wb") as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(OUT_RATE)
    f.writeframes(pcm.tobytes())
print(OUT.name, len(pcm) / OUT_RATE, "s", OUT.stat().st_size, "bytes")
