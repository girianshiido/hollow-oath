"""Five original scene scores for Hollow Oath, in eighth-note units.
Run with Python 3 to write one editable type-1 MIDI file per cue.
"""
from collections import defaultdict
from dataclasses import dataclass
from math import sin, pi
from random import Random
import struct
from compose_battles import ROOT, PPQ, PARTS, chord, midi_note, track, marker

@dataclass
class Scene:
    name: str
    title: str
    meter: tuple
    key: int
    tempo: list
    intro: int | None  # bars before loop, or None for a resolving ending
    tail: float = 0

    @property
    def slug(self):
        return self.title.lower().replace(' ', '-')

    def seconds(self, bars):
        return sum(round(60e6/b) for b in self.tempo[:bars])*self.meter[0]/2e6

SCENES = [
    Scene('chapter', 'The Iron Litany', (8,4,4), -2, [160]*68, 4),
    Scene('final-boss', 'The Last Unbinding', (12,12,8), -1, [216]*76, 4),
    Scene('interlude', 'Ink on Still Water', (6,6,8), -1, [80]*24, 0),
    Scene('defeat', 'A Place by the Embers', (6,3,4), -1, [
        68,68,66,61, 69,70,69,64, 72,74,72,70, 71,69,66,60,
        65,67,65,63, 61,58,54,49], None, 4),
    Scene('ending', 'The Bells of Home', (8,4,4), 2, [
        83,88,89,87, 90,90,88,82, 98,100,100,101, 101,102,100,96,
        105,106,108,106, 109,108,107,103, 96,96,98,97, 98,96,95,88,
        108,110,110,110, 112,114,115,113, 116,116,116,114, 110,106,97,86,
        85,84,82,78, 76,70,62,54], None, 5)
]

# Eight-bar subjects. In the first battle the brass calls in pairs, with
# the offbeat response gradually taking over the downbeat.
IRON = [
('Gm Eb Cm D Gm F Eb D',
 'G4:2 D5:2 - C5 Bb4 A4 | Bb4:3 G4 Eb4:2 - G4 | C5 Eb5 G5:2 Eb5:2 D5 C5 | D5:3 A4 F#4:2 - D4 | G4:2 Bb4 D5 G5:2 F5 D5 | C5:3 A4 F4:2 - A4 | Bb4 G4 Eb4:2 G4 Bb4 D5 Eb5 | D5:2 A4:2 F#4:3 -'),
('Gm Bb F Cm Eb Bb Am D',
 'D5:3 G5 F5 D5 Bb4:2 | F5:2 D5 F5 Bb5:3 A5 | G5 A5 F5:3 C5 A4:2 | G4:4 - C5 D5 Eb5 | G5:3 F5 Eb5:2 Bb4:2 | D5:2 C5 Bb4 F4:2 Bb4 D5 | E5 C5 A4 C5 E5:2 G5 E5 | F#5:4 - D5:2 C5'),
('Cm Ab Eb Bb Fm Cm Ad D',
 'Eb5:3 D5 C5:3 G4 | Ab4:2 Eb5:2 C5:3 - | G4:2 Bb4 Eb5 G5:2 F5 Eb5 | F5:4 D5:2 Bb4:2 | C5:3 F5 Ab5:2 G5 F5 | Eb5 D5 C5:3 G4:2 - | A4:2 C5:2 Eb5 G5 F#5 Eb5 | D5:3 C5 A4:2 F#4:2'),
('Gm F Eb D Cm Gm Ab D',
 'G5:2 D5 G5 Bb5:2 A5 G5 | A5:3 F5 C5:2 D5 F5 | G5:2 Eb5 Bb4 G4 Bb4 Eb5:2 | F#5:4 D5:2 - D5 | Eb5 C5 G4 C5 Eb5:2 G5:2 | Bb5:2 G5 D5 Bb4:3 D5 | C5:2 Eb5 Ab5 G5:2 F5 Eb5 | D5:2 A4 C5 F#4:2 - D4')]
# The final battle has its own compound metre, a tolling fifth, and the
# A-D-C-A oath in the space between the two orchestral surges.
CROWN = [
('Dm Eb Dm Bb Gm Eb Ed A',
 'A4:3 D5:4 C5:2 A4:3 | Bb4:2 G4 Eb4:3 G4 Bb4 D5 Eb5:3 | F5:3 E5 D5:2 A4:4 - A4 | D5 F5 A5 Bb5:3 A5:2 F5 D5:3 | G5:4 F5 D5 Bb4:3 G4:2 A4 | Bb4:3 G4 Bb4 Eb5 G5:3 F5:2 Eb5 | E5:2 D5 Bb4:3 G4 E4 G4 Bb4:2 D5 | C#5:5 A4 E5:3 - C#5 E5'),
('Dm F C Gm Bb Gm C A',
 'F5:5 D5 A4:3 D5 E5 F5 | A5:3 G5:2 F5 C5:4 - A4 | E5:2 G5 C6:3 B5:2 G5 E5:3 | D5:6 - G4 Bb4 D5:2 F5 | Bb5:4 A5 G5 F5:3 D5:2 C5 | D5:3 G5:4 F5 Eb5 D5:3 | C5:2 E5 G5:3 E5:2 C5 G4 C5 E5 | A5:5 G5 E5:2 D5 C#5:3'),
('Gm Eb Bb F Cm Gm Eb A',
 'Bb4:4 A4 G4 D5:5 - | Eb5:3 D5:2 Bb4 G4:3 - G4 A4 | Bb4:3 D5:3 F5:4 D5 C5 | A4:6 - F4 A4 C5:3 | G5:3 Eb5:2 D5 C5:3 G4:3 | Bb4:2 D5 G5:4 F5 D5 Bb4:3 | Eb5:4 D5 Bb4 G4:3 Bb4 Eb5 G5 | A5:4 E5 D5 C#5:5 -'),
('Dm C Bb F Gm Dm Ed A',
 'D5:2 A4 C5:2 D5 F5:3 D5 E5 F5 | G5:3 C5:3 E5:3 G5:2 E5 | D5:2 C5 Bb4:3 F5:2 D5 Bb4:2 D5 | A5:6 - F5 E5 C5:3 | G5:2 D5 G5:2 A5 Bb5:3 A5 G5 D5 | F5:3 E5:2 D5 A4:3 F4 A4 D5 | E5 G5 Bb5 G5:3 E5:2 D5 Bb4:3 | A4:2 C#5 E5:3 A5:3 G5 E5 C#5'),
('Dm Eb F Gm Bb C Eb A',
 'D5:3 A4:2 D5 F5 A5 D6 C6:2 A5 | Bb5:3 G5:2 Eb5 Bb4:3 Eb5 G5 Bb5 | A5:4 G5 F5 C5:3 A4:3 | Bb4 D5 G5 Bb5:3 G5:2 D5 Bb4:3 | F5:3 D5 F5 Bb5 A5:3 F5 D5 Bb4 | E5:2 G5 C6:4 Bb5 G5 E5:3 | Eb5:3 Bb4 G4 Eb4 G4 Bb4 Eb5 G5:3 | A5:3 G5 E5 C#5 A4:3 - A4 C#5')]
INK = [
('F C Dm Am Bb F Gm C',
 'A4:2 C5 F5:2 E5 | D5:2 C5 G4:2 - | F4 A4 D5 E5:2 D5 | C5:4 - A4 | Bb4:3 D5:2 C5 | A4:2 F4 C4:2 F4 | G4:2 Bb4 D5:2 A4 | G4:4 - C5'),
('Dm Bb F C Gm Dm Eb C',
 'D5:3 A4 C5 D5 | F5:3 D5:2 - | C5:2 A4 C5:2 F5 | E5:3 G5:2 E5 | D5:2 Bb4 G4:2 A4 | F4:2 A4 D5:3 | Bb4 G4 Eb4 G4:2 Bb4 | C5:4 - G4'),
('F Am Bb C Dm Am Gm C',
 'A4:2 C5 F5:3 | E5:2 C5 A4:3 | D5 F5 Bb5 A5:2 F5 | G5:4 - E5 | F5:2 E5 D5:2 A4 | C5:3 A4:2 G4 | Bb4:2 A4 G4 D4 F4 | E4:3 - C4 G4')]
EMBER = [
('Dm Bb F C Gm Dm Ed A',
 '- A4 D5:2 C5 A4 | F4:4 - D4 | A4:3 G4 F4 C4 | E4:4 - - | D4:2 G4 Bb4:2 A4 | F4:3 E4:2 D4 | G4:3 F4 E4 D4 | C#4:4 - -'),
('Bb F C Dm Eb Bb Gm A',
 'D5:3 C5:2 Bb4 | A4:2 F4 C5:2 A4 | G4:3 E4 G4 C5 | A4:4 - D4 | G4:2 Bb4 Eb5:2 D5 | Bb4:3 F4:2 - | G4 Bb4 D5 C5:2 Bb4 | A4:3 E4 C#4:2'),
('Dm C Bb F Gm A Dm Dm',
 'A4:2 D5:2 C5 A4 | G4:3 E4:2 - | F4:2 D4 Bb3:2 D4 | C4:4 - - | Bb3:2 D4 G4:2 F4 | E4:3 C#4:2 - | D4:5 - | -:6')]
HOME = [
('D G Bm A D F#m G A',
 'A4:2 D5:3 C#5 A4:2 | G4:3 B4 D5:2 A4 G4 | F#4:2 D4 F#4 B4:3 A4 | E4:5 - E4 A4 | D5:3 C#5 A4:2 F#4:2 | E4:2 F#4 A4 C#5:3 - | B4:3 G4 D4 G4 B4 D5 | E5:4 - A4 B4 C#5'),
('D A Bm F#m G D Em A',
 'D5:3 A4 F#4:2 A4 D5 | E5:4 C#5:2 A4:2 | B4:2 D5 F#5 A5:2 G5 F#5 | E5:4 C#5:2 - A4 | B4:2 D5 G5 F#5:2 D5 B4 | A4:3 F#4 D4:2 F#4 A4 | G4:2 B4 D5 E5:2 F#5 G5 | E5:5 - A4:2'),
('G A D Bm Em D G A',
 'B4:2 D5:2 G5:3 F#5 | E5:2 C#5 A4 E5:2 F#5 G5 | A5:4 F#5:2 E5 D5 | B4:4 - F#4 B4 D5 | E5:3 G5 B5:2 A5 G5 | F#5:2 D5 A4 F#4:3 A4 | B4 D5 G5:2 F#5:2 E5 D5 | C#5:5 - E5:2'),
('Bm F#m G D Em Bm C A',
 'F#5:3 E5 D5:3 B4 | A4:4 - F#4 A4 C#5 | D5:3 G5 F#5:2 E5 D5 | A4:4 F#4:2 - D4 | E4 G4 B4 D5 E5:3 D5 | B4:2 F#4 B4 D5:3 - | C5:2 E5 G5 E5:2 C5 G4 | A4:5 - A4 C#5'),
('D G Bm F#m G D E A',
 'D5:2 A4 D5 F#5:2 E5 D5 | G5:3 F#5 D5 B4 G4 B4 | F#5:2 D5 F#5 B5:2 A5 F#5 | A5:4 C#5:2 - E5 | G5:2 F#5 D5 B4:2 A4 G4 | A4:2 D5:2 F#5:3 E5 | G#5:3 E5 B4:2 E5 G#5 | A5:5 - A4 C#5'),
('D A Bm G D Em A D',
 'A4:2 D5:3 C#5 A4:2 | E5:3 F#5 A5:2 G5 E5 | F#5:2 B5 A5 F#5:2 E5 D5 | G5:4 D5:2 - B4 | A4 D5 F#5 A5 D6:3 A5 | B5:3 G5 E5:2 D5 B4 | A4:2 E5 D5 C#5:3 E5 | D5:6 - -'),
('G D Em A D G D D',
 'B4:2 G4 D4 G4:2 B4 D5 | A4:4 F#4:3 - | E4:2 G4 B4 E5:2 D5 B4 | A4:4 E4:2 - - | A4:2 D5:3 C#5 A4:2 | G4:3 B4 D5:3 - | F#4:3 E4 D4:4 | D5:4 -:4')]

# (subject, solo instrument, intensity). Numbering follows PARTS.
FORMS = [
    [(0,1,3),(1,0,4),(2,3,1),(2,0,3),(0,14,2),(3,0,4),(1,1,3),(3,0,5)],
    [(0,1,4),(1,0,4),(2,3,2),(3,0,4),(0,11,1),(2,1,3),(1,2,4),(4,0,5),(3,1,5)],
    [(0,11,1),(1,3,2),(2,2,1)],
    [(0,11,0),(1,4,2),(2,11,1)],
    [(0,11,1),(1,3,2),(2,2,3),(3,14,2),(4,1,4),(5,0,5),(6,11,1)]]
FANFARES = [
    ('Gm Eb Cm D', 'G4:2 - G4 D5:4 | Eb5:2 D5 Bb4 G4:3 - | C5:3 G4 Eb4 G4 C5 Eb5 | D5:3 A4 F#4:2 - D4'),
    ('Dm Eb Gm A', 'A4:3 D5:4 C5:2 A4:3 | G4:2 Bb4 Eb5:3 G5:4 - - | D5:3 G5 Bb5 A5 G5:2 D5 Bb4:3 | C#5:6 - A4 C#5 E5:2 A5')]

def arrange(i):
    from compose_battles import parse
    scene=SCENES[i]
    L=scene.meter[0]
    subjects=parse([IRON,CROWN,INK,EMBER,HOME][i],L)
    bars=[]
    if scene.intro:
        bass,line=FANFARES[i]
        bars.extend((b,1 if i==0 else 0,4,-1,j) for j,b in enumerate(parse([(bass+' '+bass,line+' | '+line)],L)[0][:4]))
    for section,(theme,lead,level) in enumerate(FORMS[i]):
        bars.extend((b,lead,level,section,j) for j,b in enumerate(subjects[theme]))
    assert len(bars)==len(scene.tempo)
    tick=PPQ//2
    end=len(bars)*L*tick
    rng=Random(4012+i)
    parts=defaultdict(list)
    env=defaultdict(dict)
    previous=[54,60,65]
    for bar,((bass,a,tune),lead,level,s,j) in enumerate(bars):
        def add(c,off,length,p,v):
            start=max(0,round((bar*L+off+rng.uniform(-.019,.019))*tick))
            stop=min(end,start+round(length*tick))
            assert 21<=p<=103 and start<stop,(bar,p)
            parts[c].append([start,stop,p,v+rng.randint(-3,3)])
        # Invert the harmony to minimise jumps in the three inner voices.
        choices=sorted({n+k for n in a[2:5] for k in (-12,0,12,24) if 49<=n+k<=76})
        tones=min([choices[k:k+3] for k in range(len(choices)-2)],
                  key=lambda z:sum(abs(u-v) for u,v in zip(z,previous))+abs(z[1]-61))
        previous=tones
        dynamic=level*4+round(5*sin(j*pi/4))
        for c in [0,1,2,3,4,5,6,13,14]:
            for k in range(16):
                f=j+k/16
                amp=66+level*5+12*(c==lead)+11*sin(pi*f/4-.5)+5*sin(pi*f)
                if c in [6,13]:amp-=11
                if i>=3 and bar>=len(bars)-2:amp-=32*(bar+f-j-len(bars)+2)
                env[c][round((bar+k/16)*L*tick)]=max(5,round(amp))
        if i==3 and bar==23:continue
        for off,d,p in tune:
            n=p-12 if lead in (1,4,14) else p
            if lead==2 and i==2 and j>=4:n-=12 if n>84 else 0
            v=63+dynamic+5*(off==0)-7*(d==1)
            if i>=2:v-=5
            add(lead,off+.04,d*(.86 if d==1 else .955),n,v)
            if level>=4 and (d>=2 or level==5):
                add(0 if lead==1 else 1,off+.08,d*.89,p if lead==1 else p-12,v-12)
            if (i==2 or i==4 and s==6) and d>=3:
                add(12,off+.085,1.8,p+12,44)
        if level or j>=4:
            for k,n in enumerate(tones):
                add(6,.03*k,L-.07-.03*k,n,51+dynamic)
            if level>=4 and (i!=0 or s>=5) or i==4 and s==0 and j>=4:
                for n in tones[1:]:add(13,.08,L-.14,n,47+dynamic)
        if i<2:
            pulses=[0,3,6] if i==0 else [0,3,6,9]
            if s==-1:pulses=[0,L//2] if j<3 else [0]
            for k,o in enumerate(pulses):
                add(5,o,1.8 if k==0 else 1.15,bass+12*(k==2),66+dynamic-5*k)
                if level>=2:
                    for n in tones[:2]:add(7,o,.72,n,63+dynamic)
                    add(9,o,.42,36 if not k or k==2 else 41,62+dynamic-6*k)
            # Cellos outline a different pattern beneath each return.
            cell=([0,1,2,0,1,3,2,1] if s%2 else [0,0,1,2,0,1,0,3]) if not i else (
                [0,1,2,0,3,2,1,2,4,3,2,1] if s%2 else [0,1,0,2,1,0,3,2,1,0,1,2])
            for o,idx in enumerate(cell):
                if level<3 and o not in pulses:continue
                add(4,o,.85 if o in pulses else .6,a[idx],58+dynamic-10*(o not in pulses))
            if level>=3:
                for o in ([2,6] if not i else [3,9]):add(9,o+.04,.44,38,43+dynamic)
                if j==0:add(9,.06,3,49,26+dynamic)
                if j%2==0 or level>3:add(10,.02,1.85,a[0],56+dynamic)
                if j in (3,7):
                    for k in range(6):
                        add(9,L-3+k*.5,.34,[48,47,45,43,41,38][k],43+5*k)
                        if k>1:add(10,L-3+k*.5,.38,a[0],40+k*6)
            if j in (0,4) and (i or s in (-1,0,5,7)):add(15,.02,4,a[2],49+dynamic)
            if i==1 and s in (-1,0,5,7,8):
                for n in tones:add(11,.06,3,n-12,54+dynamic)
            if level<3:
                for o in range(L):add(8,o,1.2,a[[0,1,3,4,5,3][o%6]],55)
            if j%2 and level>=2:
                for k,idx in enumerate(([3,4,5,4] if j==1 else [5,4,3,2])):
                    add(2 if lead!=2 else 3,L-4+k+.07,.81,a[idx]+(12 if lead!=2 else 0),47+dynamic)
            if level==5 or (s==-1 and i):
                for o in pulses:
                    for n in tones[1:]:add(3,o,1.18,n,65)
        elif i==2:
            add(5,.05,5.6,bass,56)
            for o,idx in enumerate(([0,1,3,4,2,1],[0,2,4,5,4,3],[0,1,3,2,4,1])[s]):
                if j%4==3 and o>=4:break
                add(8,o,1.75,a[idx],48+6*(o%3==0))
            if s!=0 and j%2==0:
                for k,n in enumerate(tones):add(11,.07*k,4.8,n,47-k*3)
            if s==0 and j in [1,3,5]:add(14,3,2.7,tones[1],54)
        elif i==3:
            add(11,0,4.65,bass+12*(bass<33),45)
            for k,n in enumerate(tones[:2]):add(11,1.05+k*.08,3.8,n,39)
            if s==1:
                for k,idx in enumerate([1,2,3,4]):add(11,2+k,1.55,a[idx]+12,48-2*k)
            if j==0:add(15,.1,4,a[2],33)
            if s!=1 and j in (2,4,6):add(4,.3,5.2,a[0],51)
        else:
            add(5,0,7.8,bass,55+dynamic)
            if bar==55:
                add(15,.04,5,62,43)
                continue
            if j==0 and s in (0,4,5):add(15,.04,5,a[2],43+dynamic)
            for o,idx in enumerate([0,1,2,3,4,5,4,3] if j%2==0 else [0,2,3,4,5,3,2,1]):
                if level==1 and o%2:continue
                add(8,o,1.33,a[idx],45+dynamic)
            for k,idx in enumerate([0,1,2,1] if s%2 else [2,1,0,1]):
                add(4,2*k,1.88,a[idx],50+dynamic)
            if level>=3:
                for off in [0,4]:
                    add(10,off,1.3,a[0],41+dynamic)
                    if level>=4:add(9,off,.45,36,45+dynamic)
                if j%4==0:add(9,.025,3,49,30+dynamic)
            if level>=2 and j%2:
                for k,idx in enumerate([3,5,4,3]):
                    add(2 if lead!=2 else 3,4+k,.87,a[idx]+(12 if lead!=2 else 0),48+dynamic)
            if level>=3:
                for k,n in enumerate(tones):add(11,.045*k,3.65,n,48+dynamic)
    for c,notes in parts.items():
        previous={}
        for ev in sorted(notes):
            last=previous.get(ev[2])
            if last:
                last[1]=min(last[1],ev[0]-7)
                assert last[1]>last[0],(i,c,last,ev)
            previous[ev[2]]=ev
    return parts,env

def score(i,parts,env,channels=None,repeat=False):
    cue=SCENES[i]
    L,num,den=cue.meter
    bar=L*PPQ//2
    end=bar*len(cue.tempo)
    start=(cue.intro or 0)*bar
    if cue.intro is None:repeat=False
    length=end+(end-start if repeat else 0)
    meta=[(0,0,marker(cue.title)),(0,1,b'\xff\x58\x04'+bytes([num,2 if den==4 else 3,24 if den==4 else 36,8])),
          (0,1,b'\xff\x59\x02'+bytes([cue.key%256,int(i not in (2,4))]))]
    for b,bpm in enumerate(cue.tempo):
        if not b or bpm!=cue.tempo[b-1]:
            meta.append((b*bar,1,b'\xff\x51\x03'+round(60e6/bpm).to_bytes(3,'big')))
    if cue.intro is not None:meta.append((start,2,marker('Loop',6)))
    for k,(theme,lead,_) in enumerate(FORMS[i]):
        meta.append((start+8*k*bar,3,marker(chr(65+theme)+' - '+PARTS[lead][4],6)))
    tracks=[track(meta,length)]
    for c in sorted(parts):
        if channels is not None and c not in channels:continue
        pc,vol,pan,send,name=PARTS[c]
        events=[(0,0,marker(name)),(0,1,bytes([192+c,pc]))]
        for cc,value in [(7,vol),(10,pan),(91,send),(93,0)]:
            events.append((0,2,bytes([176+c,cc,value])))
        for offset in ([0,end-start] if repeat else [0]):
            for t,value in env[c].items():
                if not offset or t>=start:events.append((t+offset,3,bytes([176+c,11,value])))
            for t,u,p,v in parts[c]:
                if offset and t<start:continue
                events.extend([(t+offset,5,bytes([144+c,p,v])),(u+offset,4,bytes([128+c,p,0]))])
        tracks.append(track(events,length))
    return b'MThd'+struct.pack('>IHHH',6,1,len(tracks),PPQ)+b''.join(tracks)

if __name__=='__main__':
    for i,cue in enumerate(SCENES):
        parts,env=arrange(i)
        (ROOT/'music'/(cue.slug+'.mid')).write_bytes(score(i,parts,env))
        print(cue.title,len(parts),sum(map(len,parts.values())))
