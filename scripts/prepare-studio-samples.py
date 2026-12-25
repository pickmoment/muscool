"""Build the three studio banks. Python 3.12+, FFmpeg/libmp3lame and bsdtar.

Run python scripts/prepare-studio-samples.py [--cache PATH] from the repository.
The first run downloads ~850 MiB. No Python packages or build-time network needed.
Sources, authors and licenses are recorded in public/samples/CREDITS.txt.
"""
import argparse
import array
import concurrent.futures
import contextlib
import hashlib
import json
import math
import pathlib
import shutil
import subprocess
import tempfile
import urllib.parse
import urllib.request

OUTPUT = pathlib.Path(__file__).resolve().parents[1] / 'public' / 'samples'
FREEPATS = 'https://freepats.zenvoid.org/'
VSCO = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/'
ARCHIVES = {
    'piano': (
        'Piano/SalamanderGrandPiano/SalamanderGrandPiano-SFZ+FLAC-V3+20200602.tar.gz',
        'b7760e168494cf095344e217b0af013fc449ad033abbbdf1c65211cf11dc038b',
        ['*/samples/*v5.flac', '*/samples/*v12.flac'],
    ),
    'guitar': (
        'Guitar/SpanishClassicalGuitar/SpanishClassicalGuitar-SFZ+FLAC-20190618.7z',
        '903916921a21662d2237ade7f0e98e55de93cb7b86da219e4e10f4ad385b8f5e',
        ['*/samples/*.flac'],
    ),
}
# Measured sharpness in cents after the initial pluck. Preserve the natural
# attack and drift, but bring the sustained part back in tune with the piano.
GUITAR = {
    40: 1, 43: 9, 45: 1, 47: 7, 48: 1, 50: 5, 52: 4, 55: 2, 57: 9, 59: 12,
    60: 9, 62: 7, 64: 0, 67: 3, 69: 3, 72: 10, 76: 5, 79: -2, 81: 8, 84: 6,
}
# Where sections share a concert pitch, mix their independent performances.
SECTIONS = [
    ('Cello Section/susvib/susvib_{}_v{}_1.wav', 3, [36, 40, 43, 47, 50, 53, 57]),
    ('Viola Section/susvib/ViolaEns_susvib_{}_v{}_1.wav', 2, [50, 55, 59, 62, 69, 72, 76, 79]),
    ('Violin Section/susVib/VlnEns_susVib_{}_v{}.wav', 2, [55, 57, 59, 62, 66, 69, 72, 76, 79, 83, 86]),
]


def fetch(url, path):
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        temp = path.with_suffix('.part')
        with urllib.request.urlopen(url, timeout=90) as response, temp.open('wb') as out:
            shutil.copyfileobj(response, out)
        temp.replace(path)


def unpack(cache, name):
    source, digest, members = ARCHIVES[name]
    archive = cache / ('muscool-piano.tar.gz' if name == 'piano' else 'muscool-guitar.7z')
    fetch(FREEPATS + source, archive)
    with archive.open('rb') as f:
        if hashlib.file_digest(f, 'sha256').hexdigest() != digest:
            raise ValueError(f'Unexpected archive contents: {archive}')
    target = cache / f'muscool-{name}'
    target.mkdir(exist_ok=True)
    subprocess.run([shutil.which('bsdtar') or 'tar', '-xf', archive, '-C', target,
                    '--strip-components', '2', *members], check=True)
    return target


def note(midi):
    names = 'C C# D D# E F F# G G# A A# B'.split()
    return names[midi % 12] + str(midi // 12 - 1)


def sources(cache):
    piano = unpack(cache, 'piano')
    for midi in range(30, 97, 3):
        # Reduce the stretch in the top octave when played with other banks.
        cents = {84: 8, 87: 8, 90: 12, 93: 12, 96: 20}.get(midi, 0)
        for suffix, velocity in [('', 12), ('-soft', 5)]:
            yield f'studioPiano-{midi}{suffix}', [piano / f'{note(midi)}v{velocity}.flac'], cents
    guitar = unpack(cache, 'guitar')
    for midi, cents in GUITAR.items():
        yield f'studioGuitar-{midi}', [guitar / f'{note(midi)}.flac'], cents
    for midi in sorted({key for _, _, keys in SECTIONS for key in keys}):
        for suffix in ['', '-soft']:
            paths = []
            for pattern, loud, keys in SECTIONS:
                if midi in keys:
                    # VSCO labels middle C as C3, unlike the FreePats banks.
                    source = 'Strings/' + pattern.format(note(midi - 12), 1 if suffix else loud)
                    path = cache / 'muscool-vsco' / source
                    fetch(VSCO + urllib.parse.quote(source), path)
                    paths.append(path)
            yield f'studioStrings-{midi}{suffix}', paths, 0


def levels(path, bowed):
    # 5 ms stereo windows. Preserve the transient, but align bow attacks before
    # combining sections so a very quiet take doesn't come in half a beat late.
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-t', '7.5',
                                    '-ar', '44000', '-ac', '2', '-f', 'f32le', 'pipe:1'])
    pcm = array.array('f', data)
    peak = max(map(abs, pcm))
    frames = [pcm[i:i+440] for i in range(0, len(pcm)-439, 440)]
    rms = [math.sqrt(math.sumprod(f, f) / len(f)) for f in frames]
    threshold = peak * (0.09 if bowed else 0.04)
    start = max(0, next(i for i, v in enumerate(rms) if v > threshold) - 1)
    body = rms[start:start+200]
    # The stereo meter attenuates mono by 3 dB. Leave additional headroom
    # for resampling and MP3 reconstruction, especially on guitar plucks.
    gain = min(0.58 / peak, 0.125 / math.sqrt(math.sumprod(body, body) / len(body)))
    return start * 0.005, gain, (len(frames) - start) * 0.005


def render(job):
    key, paths, cents = job
    bowed = key.startswith('studioStrings')
    guitar = key.startswith('studioGuitar')
    length = 6.0 if bowed else 7.0
    command = ['ffmpeg', '-y', '-v', 'error']
    filters = []
    for i, path in enumerate(paths):
        start, gain, available = levels(path, bowed)
        length = min(length, available)
        command.extend(['-i', path])
        rate = round(44100 * 2 ** (-cents / 1200))
        filters.append(f'[{i}:a]atrim=start={start},asetpts=PTS-STARTPTS,volume={gain},'
                       f'aresample=44100,asetrate={rate},aresample=44100[t{i}]')
    fade = 0.1 if guitar else 0.45
    mix = ''.join(f'[t{i}]' for i in range(len(paths)))
    if len(paths) > 1:
        mix += f'amix=inputs={len(paths)}:normalize=1,'
    filters.append(f'{mix}atrim=end={length},afade=t=in:d=0.002,'
                   f'afade=t=out:st={length-fade}:d={fade}')
    # Write to a seekable file for gapless MP3 encoder delay metadata.
    subprocess.run([*command, '-filter_complex', ';'.join(filters), '-map_metadata', '-1',
                    '-c:a', 'libmp3lame', '-b:a', '160k' if guitar else '192k',
                    OUTPUT / (key + '.mp3')], check=True)
    print(key, f'{length:.2f}s', flush=True)


def verify(path):
    """Check the delivered MP3s offline, including both velocity layers."""
    info = subprocess.check_output(['ffprobe', '-v', 'error', '-show_streams', '-of', 'json', path])
    stream = json.loads(info)['streams'][0]
    channels = 1 if path.stem.startswith('studioGuitar') else 2
    if stream['channels'] != channels or stream['sample_rate'] != '44100':
        raise ValueError(f'Unexpected format: {path}')
    data = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', 'pipe:1'])
    pcm = array.array('f', data)
    peak = max(map(abs, pcm))
    if not 0.05 < peak < 1 or (channels == 2 and pcm[::2] == pcm[1::2]):
        raise ValueError(f'Silent, clipped or duplicated channel: {path}')

    # Check periodicity near the expected pitch over 200 ms of sustain.
    # Compare several cycles in the treble for sub-semitone resolution.
    midi = int(path.stem.split('-')[1])
    period = 44100 / (440 * 2 ** ((midi - 69) / 12))
    target = period * max(1, round(400 / period))
    radius = min(period * 0.3, target * 0.06)
    start = round(0.38 * 44100)
    duration = round(0.2 * 44100)
    end = start + duration + math.ceil(target + radius) + 1
    signal = pcm[start * channels:end * channels:channels].tolist()
    if channels == 2:
        signal = [l + r for l, r in zip(signal, pcm[start * 2 + 1:end * 2:2])]
    ref = signal[:duration]

    def correlation(lag):
        delayed = signal[lag:lag + len(ref)]
        energy = math.sumprod(ref, ref) * math.sumprod(delayed, delayed)
        return math.sumprod(ref, delayed) / math.sqrt(energy)

    lag = max(range(math.floor(target - radius), math.ceil(target + radius) + 1), key=correlation)
    x, y, z = (correlation(i) for i in (lag - 1, lag, lag + 1))
    if y <= max(x, z) or y < 0.45:
        raise ValueError(f'Unclear root: {path}')
    cents = 1200 * math.log2(target / (lag + 0.5 * (x - z) / (x + z - 2 * y)))
    if abs(cents) > 25:
        raise ValueError(f'Out of tune: {path} ({cents:+.1f} cents)')
    print(path.name, f'peak {peak:.3f}, tuning {cents:+.1f} cents')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--cache', type=pathlib.Path, help='Reuse downloaded originals here')
    parser.add_argument('--verify', action='store_true', help='Check existing MP3s offline')
    args = parser.parse_args()
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        if args.verify:
            files = sorted(OUTPUT.glob('studio*.mp3'))
            if len(files) != 100:
                raise ValueError(f'Expected 100 studio samples, found {len(files)}')
            list(pool.map(verify, files))
        else:
            OUTPUT.mkdir(parents=True, exist_ok=True)
            cache = contextlib.nullcontext(args.cache) if args.cache else tempfile.TemporaryDirectory()
            with cache as tmp:
                list(pool.map(render, sources(pathlib.Path(tmp))))
