"""Original Hollow Oath field scores. Run with Python 3 to write editable MIDI.
Each line contains eight bars. Pitches are absolute, durations in eighth notes.
A dash is a rest. Lowercase m marks minor.
"""
from pathlib import Path
import math
import random
import struct
import sys
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'release/Combat'
OUT.mkdir(exist_ok=True, parents=True)
PPQ = 960
# Title, bar length in eighths, microseconds per quarter, key signature.
PIECES = [
    ('Beneath the Briars', 8, 416667, -1),
    ('The Glass Procession', 6, 500000, -3),
    ('A Hunt in Seven Shadows', 7, 461538, 1),
    ('No Crown Endures', 8, 384615, -1),
]
# The upper line is written independently for each landscape. In the first
# statement the rhythm section trades space with it rather than doubling it.
SCORES = [
[
('Dm Bb F C Gm Dm Bb A',
 'D5:2 A4 C5 D5:3 F5 | E5 D5 Bb4:2 F4:3 A4 | C5:3 A4 F4 G4 A4:2 | G4:4 - E4 G4 C5 | Bb4:2 G4 D4 G4:2 A4 Bb4 | A4:3 F4 D4:2 F4 A4 | D5:2 C5 Bb4 F5:2 E5 D5 | C#5:3 A4 E4:2 - A4'),
('Dm F Bb C Gm Eb A A',
 'F5:3 E5 D5:2 C5 A4 | C5:2 A4 C5 F5:2 G5 A5 | F5:2 D5:3 C5 Bb4 A4 | G4:3 C5 E5:2 - C5 | D5:2 Bb4 G4 D5:2 F5 G5 | G5:3 F5 Eb5:2 Bb4 G4 | A4:3 C#5 E5:2 D5 C#5 | E5:4 - A4 C#5 E5'),
('F C Dm Am Bb F Gm A',
 'A4:4 C5:2 F5:2 | E5:3 D5 C5:2 G4:2 | A4:2 D5:3 C5 A4 F4 | E4:4 A4:2 - C5 | D5:3 F5 A5:2 G5 F5 | E5 F5 C5:3 A4 F4:2 | Bb4:2 D5:2 G5:2 F5 D5 | E5:3 D5 C#5:3 -'),
('Gm Dm Eb Bb Cm Gm Ed A',
 'G4:2 - D5 Bb4:2 A4 G4 | F4:2 A4 D5 E5:2 F5:2 | G5:3 Bb5 G5:2 Eb5 D5 | F5:4 D5:2 - Bb4 | C5 Eb5 G5:2 F5:2 Eb5 C5 | Bb4:2 D5:2 G4:2 A4 Bb4 | E4 G4 Bb4 D5 G5:2 F5 E5 | C#5:2 D5 E5 A4:2 - A4'),
('Bb C Dm F Bb Gm Eb A',
 'A5:3 G5 F5:2 D5:2 | E5:2 G5:2 C5:2 D5 E5 | F5:2 A5:3 G5 F5 E5 | C5:4 A4:3 C5 | D5:3 C5 Bb4:2 D5 F5 | G5:3 D5 Bb4 G4 Bb4 D5 | Eb5:2 D5 Bb4 G4:2 Bb4 Eb5 | E5:2 C#5:2 A4:3 -')
],[
('Cm Ab Eb Bb Fm Cm G G',
 'G4:2 C5 Eb5:2 D5 | C5:3 - G4 Ab4 | Bb4:2 G4 Eb4 G4 Bb4 | D5:3 F5:2 D5 | C5:2 Ab4 F4:2 G4 | Eb4:2 G4 C5:2 Bb4 | B4:2 D5 G5:2 F5 | D5:3 - G4 B4'),
('Cm Bb Ab G Ab Eb Fm G',
 'C5:3 G5:2 Eb5 | D5 F5 D5 Bb4:2 F4 | Ab4:2 C5 Eb5:2 C5 | B4:4 - D5 | Eb5:2 C5 Ab4:2 G4 | G4:2 Bb4 Eb5 G5 F5 | Ab5:2 G5 F5:2 Eb5 | D5:3 B4:2 G4'),
('Eb Bb Cm Gm Ab Eb Db G',
 'G5:4 F5 Eb5 | D5:2 Bb4 F5:2 D5 | Eb5:3 G4:2 C5 | Bb4:2 G4 D4:2 - | C5:2 Bb4 Ab4:2 C5 | Bb4:2 Eb5 G5:2 Bb5 | Ab5:2 F5 Db5:2 C5 | B4:4 D5:2'),
('Fm Db Ab Eb Fm Cm Dd G',
 'F4 Ab4 C5 F5:2 C5 | Db5:2 F5 Ab5:2 F5 | Eb5:2 C5 Ab4 C5 Eb5 | G5:4 - G5 | Ab5:2 G5 F5:2 Eb5 | G5:2 Eb5 C5:2 - | D5:2 Ab4 F4 Ab4 C5 | B4:2 G4 D5:3'),
('Ab Bb Cm Eb Fm Ab Dd G',
 'Eb5:3 Ab5:2 G5 | F5:2 D5 Bb4:2 F5 | G5:2 C6 Bb5:2 G5 | Eb5:3 Bb4:2 G4 | C5:2 F5 Ab5:2 G5 | Eb5:2 C5 Ab4:3 | F4 Ab4 D5 F5:2 D5 | G5:2 D5 B4:2 -')
],[
('Em D C B Em G Am B',
 'E5:2 B4 D5 E5 G5:2 | F#5:2 D5 A4:2 D5:2 | E5 G5 E5 C5:2 B4 G4 | F#4:2 B4 D#5:2 - B4 | E5:3 G5 F#5 E5 B4 | D5:2 B4 G4:2 D4 G4 | A4 C5 E5 G5:2 E5 C5 | D#5:3 B4:2 - F#4'),
('Em C Am B G D C B',
 'G4 B4 E5 B4:2 G4 E4 | C5:2 E5 G5:2 E5 D5 | C5:2 B4 A4 C5 E5:2 | F#5:3 D#5:2 B4:2 | B4:2 D5 G5:3 F#5 | A5:2 F#5 D5:2 A4:2 | C5:2 G4 E4 G4 B4 C5 | B4:3 D#5:2 F#5:2'),
('G D Em Bm C G Am B',
 'D5:3 G5:3 B5 | A5:3 F#5:2 D5:2 | G5:2 F#5 E5:3 B4 | D5:4 F#4:2 - | G4:2 C5 E5:2 D5 C5 | B4:3 D5:2 G5:2 | E5 C5 A4 C5:2 E5 G5 | F#5:3 D#5:3 -'),
('Am Em F C Dm Am F#d B',
 'A4:2 E5 C5 A4 E4:2 | G4:3 B4:2 E5:2 | F5 A5 G5 F5:2 C5 A4 | G4:2 C5 E5:4 | D5:2 F5 A5:2 G5 F5 | E5:3 C5:2 A4:2 | F#4 A4 C5 E5:2 C5 A4 | B4:2 D#5 F#5:2 - B4'),
('C D Em G C Am F B',
 'G5:2 D5 E5:2 C5:2 | F#5:2 E5 D5:2 A4 D5 | B4:2 E5 G5:2 B5:2 | A5 G5 D5 B4:2 D5:2 | E5:2 G5 C5:2 B4 G4 | A4 C5 E5 A5:2 G5 E5 | F5:3 C5:2 A4 F4 | D#4:2 F#4 B4:2 D#5:2')
],[
('Dm Eb Dm C Bb Gm Ed A',
 'A4:2 D5:3 C5 A4:2 | Bb4 G4 Eb4:2 G4:2 Bb4 D5 | F5:2 E5 D5 A4:2 - F4 | G4:3 C5 E5:2 G5:2 | F5:3 D5 Bb4:2 A4 F4 | G4 Bb4 D5:2 G5:2 F5 D5 | E5:2 Bb4 G4 E4 G4 Bb4 D5 | C#5:4 A4:2 - A4'),
('Dm Bb Gm A Dm F Eb A',
 'D5:3 F5 A5:2 G5 F5 | D5:2 C5 Bb4 F4:3 D4 | G4:2 D5:2 Bb4:2 G4:2 | E4 A4 C#5 E5 A5:3 - | F5 E5 D5:2 C5:2 A4 D5 | C5:2 F5:2 A5:2 C6:2 | Bb5:3 G5 Eb5:2 D5 Bb4 | A4:2 C#5 E5 C#5:3 -'),
('Bb F C Dm Gm Bb A A',
 'D5:4 F5:2 A5:2 | G5:2 F5:3 E5 C5:2 | E5:3 G5 C6:2 B5 G5 | A5:5 - A4 D5 | G5:2 F5 D5 Bb4:3 D5 | F5:3 D5 C5:2 Bb4:2 | A4:3 E5 D5:2 C#5:2 | E5:6 - A4'),
('Gm F Eb D Cm Gm Eb A',
 'G4:2 D5 G5 F5:2 D5:2 | C5 A4 F4:2 A4:2 C5:2 | Bb4 Eb5 G5:2 Bb5:2 G5 Eb5 | F#5:4 D5:2 - G4 | C5:3 Eb5 G5:2 F5 Eb5 | Bb4:2 D5:2 G4:2 Bb4:2 | G4 Eb4 Bb4 Eb5 G5:2 Bb5:2 | A5:2 E5 C#5 A4:2 G4 E4'),
('Dm Bb F C Gm Dm Eb A',
 'D5:2 A4 C5 D5:3 F5 | E5 D5 Bb4:2 F4:3 A4 | C5:3 A4 F4 G4 A4:2 | G4:4 - E4 G4 C5 | Bb4:2 G4 D4 G4:2 A4 Bb4 | A4:3 F4 D4:2 F4 A4 | Eb5:2 D5 Bb4 G5:2 F5 Eb5 | E5:2 D5 C#5 A4:2 - A4')
]]

# (MIDI program, volume, pan, space, part). MIDI channel 10 uses the orchestral kit.
PARTS = [
    (48,103,43,38,'First violins'), (60,88,76,40,'Horns'), (73,91,69,41,'Flute'),
    (69,111,58,42,'English horn'), (42,87,72,26,'Cellos'), (43,98,61,24,'Basses'),
    (49,83,56,41,'Divisi strings'), (45,84,86,32,'Pizzicato'), (46,72,82,43,'Harp'),
    (48,76,63,38,'Orchestral kit'), (47,73,69,37,'Timpani'), (0,92,47,37,'Piano'),
    (8,84,83,52,'Celesta'), (52,86,63,56,'Voices'), (71,100,44,33,'Clarinet'),
    (14,83,75,60,'Abbey bell')]
# Each episode specifies subject, soloist, density, and accompaniment variation.
FORMS = [
 [(0,1,2,0),(1,0,3,1),(2,3,1,2),(2,2,2,0),(0,0,3,1),(3,14,2,3),(3,1,3,0),(4,0,4,1),
  (2,11,0,2),(1,3,1,3),(3,2,2,1),(4,1,3,3),(0,0,4,0),(1,1,4,1),(4,0,3,0),(3,3,2,3)],
 [(0,11,2,1),(1,3,2,0),(0,0,3,2),(2,2,2,0),(3,14,1,3),(3,0,3,1),(4,1,3,2),(1,2,2,3),
  (2,11,0,0),(0,14,1,3),(4,3,2,1),(3,2,3,0),(2,0,4,1),(4,0,4,2),(1,1,3,0),(3,11,2,3)],
 [(0,14,2,0),(0,0,3,1),(1,1,3,2),(2,2,1,3),(2,0,2,1),(3,3,2,0),(1,14,3,1),(4,0,4,2),
  (3,11,1,3),(4,2,2,0),(2,1,3,2),(1,0,3,1),(3,14,2,0),(0,1,4,1),(4,0,4,0),(1,2,2,3)],
 [(0,1,3,0),(1,0,3,2),(3,1,4,1),(2,3,1,3),(2,0,3,0),(1,2,2,1),(0,11,2,3),(3,0,4,2),
  (4,3,1,3),(4,1,3,2),(2,2,2,0),(3,14,3,1),(0,0,4,2),(1,1,4,0),(2,0,4,1),(3,1,3,3)]]
# The first field theme steps forward in pairs, the procession rocks in two,
# the hunt accents 3+2+2, and the final march pits 3+3+2 against a square bass.
ACCENTS = [[0,2,4,6],[0,3],[0,3,5],[0,3,6]]
ROOTS = {'C':0,'D':2,'E':4,'F':5,'G':7,'A':9,'B':11}
def midi_note(s):
    return ROOTS[s[0]] + 12*(1+int(s[-1])) + (s[1:-1]=='#') - (s[1:-1]=='b')

def chord(s):
    root=s.rstrip('md')
    bass=midi_note(root+'2')
    if bass>42:bass-=12
    third=3 if s[-1] in 'md' else 4
    fifth=6 if s.endswith('d') else 7
    return bass, [bass+x for x in (12,12+fifth,24,24+third,24+fifth,36,36+third,36+fifth)]

def parse(score,length):
    bars=[]
    for progression,melody in score:
        harmony=progression.split()
        assert len(harmony)==len(melody.split('|'))==8
        phrase=[]
        for symbol,row in zip(harmony,melody.split('|')):
            pos=0
            notes=[]
            for token in row.split():
                key,_,dur=token.partition(':')
                n=int(dur or 1)
                if key!='-':notes.append((pos,n,midi_note(key)))
                pos+=n
            assert pos==length,(symbol,row,pos)
            phrase.append((*chord(symbol),notes))
        bars.append(phrase)
    return bars

def vlq(n):
    assert n>=0
    data=[n&127];n>>=7
    while n:data.insert(0,(n&127)|128);n>>=7
    return bytes(data)
def chunk(tag,b):return tag+struct.pack('>I',len(b))+b
def marker(text,kind=3):
    return bytes([255,kind])+vlq(len(text))+text.encode('ascii')
def track(events,end):
    out=bytearray();last=0
    for tick,order,msg in sorted(events):
        out.extend(vlq(tick-last)+msg);last=tick
    out.extend(vlq(end-last)+b'\xff\x2f\x00')
    return chunk(b'MTrk',bytes(out))

def arrange(i):
    title,L,tempo,key=PIECES[i]
    accents=ACCENTS[i]
    parts=defaultdict(list)
    expression=defaultdict(dict)
    rng=random.Random(2741+i)
    phrases=parse(SCORES[i],L)
    total=L*128
    def add(c,at,dur,n,v):
        # Millisecond offsets are part of the score and repeat exactly at the loop.
        when=at+rng.uniform(-.017,.017)
        vel=max(1,min(123,v+rng.randint(-3,3)))
        start=max(0,round(when*PPQ/2))
        end=min(total*PPQ//2,round((when+dur)*PPQ/2))
        assert end>start and 20<=n<=100
        parts[c].append([start,end,n,vel])

    prev=[53,60,67]
    for section,(theme,lead,density,variant) in enumerate(FORMS[i]):
        for j,(bass,a,tune) in enumerate(phrases[theme]):
            bar=section*8+j
            t=bar*L
            lift=2*density
            # Close-position inversions, with common tones held across the bar.
            choices=sorted({n+shift for n in a[2:5] for shift in (-12,0,12) if 49<=n+shift<=74})
            options=[choices[k:k+3] for k in range(len(choices)-2)]
            tones=min(options,key=lambda o:sum(abs(u-v) for u,v in zip(o,prev))+abs(o[1]-61))
            prev=tones
            for c in [0,1,2,3,4,5,6,13,14]:
                for k in range(10):
                    f=j+k/10
                    amp=75+(14 if c==lead else 0)+lift+round(10*math.sin(math.pi*f/4-.4)+5*math.sin(math.pi*f))
                    if c==6:amp-=10
                    if j==7 and k>5:amp-=3*(k-5)
                    expression[c][round((t+L*k/10)*PPQ/2)]=amp

            # Longer recurrences are passed between two desks; the second half
            # is sometimes answered in a different octave instead of doubled.
            solo=lead
            if j>=4 and section in (2,5,9,11,15):
                solo={0:1,1:0,2:3,3:2,11:14,14:0}[lead]
            for k,(off,dur,n) in enumerate(tune):
                shift=-12 if solo in [1,14] else 0
                if solo==2 and max(x[2] for x in tune)<76:shift=12
                if solo==3 and n>=81:shift=-12
                v=70+lift+(5 if off in accents else -2)
                if solo==11:v+=8
                if variant==1 and k==0 and dur>=3 and j%2==0:
                    add(solo,t+.025,.38,n+shift+2 if n%12 in [0,2,5,7] else n+shift-2,v-14)
                    off+=.43;dur-=.43
                add(solo,t+off+.035,dur*(.9 if dur<=1 else .955),n+shift,v)
                if density==4 and (dur>=2 or j in (0,3,6)):
                    second=1 if solo==0 else 0
                    add(second,t+off+.065,dur*.88,n-12 if second==1 else n,68)
                if i==1 and (dur>=3 or (j%2==1 and k==0)):
                    add(12,t+off+.085,1.36,n+12,49+lift)
            # Independent response over long melody notes and rests.
            if (density in [1,2,3] and j%4 in [1,2,3]) or density==4:
                answer=2 if solo not in [2,0] else 3
                if density==4:answer=2
                pattern=[[4,3,2],[3,4,5],[5,4,3],[2,3,4]][(j+variant)%4]
                for k,idx in enumerate(pattern):
                    high=12 if answer==2 and a[idx]<70 else 0
                    add(answer,t+L-3+k+.1,.82,a[idx]+high,47+lift)
            # The last region remembers the opening piano call A-D-C-A.
            if i==3 and theme==0 and j==0:
                for off,n,dur in [(0,69,1.9),(2,74,2.9),(5,72,.89),(6,69,1.83)]:
                    if solo!=11:add(11,t+off+.08,dur,n,76)
            if density>=1 or j>2:
                for n in tones:add(6,t+.06,L-.1,n,43+lift)
            if density==0 or (variant==3 and j in [3,7]):
                add(4,t+.02,L*.8,a[0],48+lift)
            else:
                figures=[
                 [[0,1,2,1,0,1,3,1],[0,2,1,2,0,3,1,2],[0,None,1,2,3,1,2,1],[0,1,None,2,1,None,3,2]],
                 [[0,1,2,3,2,1],[0,None,1,2,3,1],[0,2,3,1,2,4],[0,1,None,2,1,None]],
                 [[0,1,0,2,1,3,1],[0,2,1,0,1,2,1],[0,1,2,3,1,2,4],[0,None,1,2,None,3,1]],
                 [[0,0,1,2,1,0,3,1],[0,1,0,2,2,1,3,1],[0,2,1,0,1,2,3,2],[0,None,1,2,None,1,2,None]]
                ][i][variant]
                for off,idx in enumerate(figures):
                    if idx is None or (density==1 and off not in accents):continue
                    active=off in accents
                    add(4,t+off,.76 if active else .57,a[idx],51+lift+(11 if active else 0))
            if density>=1:
                add(5,t,L*.68 if density>1 else L*.94,bass,55+lift)
                if density>1:add(5,t+L-2,1.62,bass+(12 if j%2 else a[1]-a[0]),51+lift)
            # Briars: upbeat pizzicato and an open, martial response.
            if i==0:
                if density>=2:
                    for off in ([1,3,5,7] if variant!=3 else [1,4,7]):
                        for n in tones[1:]:add(7,t+off,.66,n,52+lift)
                if solo!=11 and j%2==0:
                    for off,idx in [(0,0),(3,2),(4,3),(7,4)]:add(11,t+off,1.22,a[idx],55+lift)
            # Glass: cross-rhythm between 6/8 harp and three piano chords.
            if i==1:
                for off,idx in enumerate(([0,1,3,5,4,3] if j%2==0 else [1,2,4,6,5,3])):
                    add(8,t+off,1.52,a[idx],64+lift-3*(off%3))
                if solo!=11:
                    for off in ([0,2,4] if variant in [1,2] else [0,3]):
                        for n in tones[:2]:add(11,t+off,.94,n,52+lift)
            # Hunt: antiphonal plucked strings, dry piano and two drum colours.
            if i==2:
                for k,off in enumerate([0,2,3,5,6]):
                    idx=[2,4,3,2,1][k] if j%2 else [0,2,1,4,3][k]
                    add(7,t+off,.65,a[idx],74+lift)
                if solo!=11:
                    for k,off in enumerate([0,3,5]):add(11,t+off,.86,a[[0,2,1][k]],61+lift)
                if variant in [1,3]:
                    for off,idx in enumerate([2,4,3,5]):add(8,t+3+off,1.1,a[idx]+12,48+lift)
            if i==3:
                for off in ([0,3,6] if variant!=3 else [0,4]):
                    for n in tones[:2]:add(7,t+off,.75,n,65+lift)
                if density>=3:
                    for n in tones[1:]:add(13,t+.1,L-.22,n,56+lift)
                if j in [0,4]:add(15,t+.03,3.8,a[2],54+lift)
            if density<=1 or (i==0 and variant==3):
                if i not in (1,2):
                    for off,idx in enumerate([0,1,2,3,4,5,4,3]):add(8,t+off,1.3,a[idx],60+lift)
                if density==0:continue
            if density>=2:
                for off in [[0,4,5],[0,3],[0,3,5],[0,3,6]][i]:
                    add(9,t+off,.47,36,61+lift-(8 if off==5 else 0))
                for off in [[2,6],[3],[2,4,6],[2,5,7]][i]:
                    add(9,t+off+.05,.42,38 if i in (0,3) else 45,42+lift)
                if j==0 and density>=3:add(9,t+.06,3,49,32+lift)
                if density>=3:
                    for off in range(L):
                        if (j+off)%4:add(9,t+off,.29,42,19+lift+4*(off%2))
            if density>=3 or j%4==0:
                n=bass+(12 if bass<36 else 0)
                add(10,t+.03,1.35,n,56+lift)
                if j in (3,7) and density>=2:
                    for k in range(4):add(10,t+L-2+k*.5,.39,n,40+k*6)
            if j==7 and density>=2:
                for k,n in enumerate([48,47,43,41]):add(9,t+L-2+k*.5,.29,n,43+4*k)

    for ch,part in parts.items():
        prev={}
        for e in sorted(part):
            if e[2] in prev:
                last=prev[e[2]]
                last[1]=min(last[1],e[0]-8)
                assert last[1]>last[0],(i,ch,last,e)
            prev[e[2]]=e
    return parts,expression

def score(i,parts,expression,cycles=1,channels=None):
    title,L,tempo,key=PIECES[i]
    period=L*128*PPQ//2
    sig=(4,2,24,8) if L==8 else (L,3,36 if L==6 else 24,8)
    meta=[(0,0,marker(title)),(0,1,b'\xff\x51\x03'+tempo.to_bytes(3,'big')),
          (0,1,b'\xff\x58\x04'+bytes(sig)),(0,1,b'\xff\x59\x02'+bytes([key%256,1]))]
    for j,(theme,lead,_,_) in enumerate(FORMS[i]):
        meta.append((j*period//16,2,marker('ABCDE'[theme]+' - '+PARTS[lead][4],6)))
    tracks=[track(meta,period*cycles)]
    for ch in sorted(parts):
        if channels is not None and ch not in channels:continue
        pc,vol,pan,send,part=PARTS[ch]
        def cc(k,v):return bytes([176+ch,k,v])
        events=[(0,0,marker(part)),(0,1,bytes([192+ch,pc])),(0,2,cc(7,vol)),(0,2,cc(10,pan)),(0,2,cc(91,send)),(0,2,cc(93,0))]
        for cycle in range(cycles):
            offset=period*cycle
            for pos,v in expression[ch].items():events.append((pos+offset,3,cc(11,v)))
            for start,end,p,v in parts[ch]:
                events.extend([(start+offset,5,bytes([144+ch,p,v])),(end+offset,4,bytes([128+ch,p,0]))])
        tracks.append(track(events,period*cycles))
    return b'MThd'+struct.pack('>IHHH',6,1,len(tracks),PPQ)+b''.join(tracks)

if __name__=='__main__':
    for i,(title,L,tempo,key) in enumerate(PIECES):
        parts,expression=arrange(i)
        print(title, len(parts),sum(map(len,parts.values())),L*64*tempo/1e6)
        (ROOT/'music'/(title.lower().replace(' ','-')+'.mid')).write_bytes(score(i,parts,expression))
