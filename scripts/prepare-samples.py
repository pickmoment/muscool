"""Optional asset refresh. Requires FFmpeg on PATH, no Python packages."""
import array
import concurrent.futures
import math
import pathlib
import subprocess
import urllib.parse
import urllib.request

REV = '440300901dfe9275fd84e0b7763af1f8443ae62e'
ROOT = pathlib.Path(__file__).resolve().parents[1] / 'public' / 'samples'
SOURCES = {
    'harp': ('Strings/Harp/KSHarp_{}_mf.wav', 'A2 C3 E3 G3 B3 D4 F4 A4 C5'),
    'flute': ('Woodwinds/Flute/susNV/LDFlute_susNV_{}_v1_1.wav', 'C3 E3 A3 C4 E4 A4 C5'),
    'violin': ('Strings/Violin Section/susVib/VlnEns_susVib_{}_v2.wav', 'G2 B2 D3 A3 C4 E4 G4 B4'),
    'cello': ('Strings/Cello Section/susvib/susvib_{}_v3_1.wav', 'C1 G1 B1 D2 F2 A2 C3 E3 G3 B3'),
    'clarinet': ('Woodwinds/Clarinet/susLong/DCClar_susLong_{}_v2_rr1_sum.wav','D2 F2 A#2 D3 F3 A#3 D4 F4 A#4'),
    'trumpet': ('Brass/Trumpet/sus/Sum_SHTrumpet_sus_{}_v1_rr1.wav','F2 A2 C3 G3 A#3 D4 F4 A4'),
    'upright': ('Keys/Upright Piano/Player_dyn2_rr1_{}.wav', '010 012 014 016 018 020 022 024 026 028 030 032'),
}

def convert(data, *args):
    return subprocess.run(['ffmpeg','-v','error','-i','pipe:0',*args,'pipe:1'],
                          input=data, stdout=subprocess.PIPE,check=True).stdout

def render(job):
    instrument, source, key = job
    url = f'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/{REV}/' + urllib.parse.quote(source)
    with urllib.request.urlopen(url,timeout=50) as response:
        raw = response.read()
    pcm = array.array('h',convert(raw,'-ac','1','-ar','12000','-t','0.7','-f','s16le'))
    # Report pitch for review. The source uses C3 for MIDI 60.
    target = 21+int(key)*2 if instrument=='upright' else 24+int(key[-1])*12+'C D EF G A B'.index(key[0])+int('#' in key)
    if instrument == 'harp':
        target -= 12
    def power(n):
        w=2*math.pi*440*2**((n-69)/12)/12000
        c=2*math.cos(w)
        a=b=0
        for value in pcm[800:]:
            a,b=c*a-b+value,a
        return a*a+b*b-c*a*b
    peak = max(range(32,96), key=power)
    print(instrument,key,target,peak,flush=True)
    wav = convert(raw,'-ac','1','-ar','32000','-t','4','-af','afade=t=out:st=3.75:d=0.24','-b:a','96k','-f','mp3')
    (ROOT / f'{instrument}-{key.replace("#","s")}.mp3').write_bytes(wav)

if __name__=='__main__':
    ROOT.mkdir(parents=True,exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        list(pool.map(render, [(name, pattern.format(key), key)
            for name,(pattern, keys) in SOURCES.items() for key in keys.split()]))
