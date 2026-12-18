"""Run 'python3 scripts/render-scenes.py stems' then 'python3 scripts/render-scenes.py mix'."""
import os,sys,json
import subprocess as sp
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from audio_tools import read,wav,metrics
from compose_scenes import SCENES, ROOT, arrange, score

font=Path(os.environ.get('HOLLOW_FONT',ROOT.parent/'science-fantasy-jrpg/soundfonts/MuseScore_General_HQ.sf2'))
out=ROOT/'release/Scenes'
work=out/'work'
work.mkdir(exist_ok=True,parents=True)
rate=48000
# channel list, trim per scene (dB), equalisation
groups={
 'strings':([0],[3,3,0,0,3],'highpass=f=135,equalizer=f=3200:t=q:w=1:g=-1.7'),
 'brass':([1],[1,1,0,0,1],'highpass=f=78,equalizer=f=340:t=q:w=1:g=-1.4'),
 'winds':([2,3,14],[2,2,2,0,3],'highpass=f=112,equalizer=f=2800:t=q:w=1:g=-1.8'),
 'cellos':([4],[5,5,0,0,1],'highpass=f=60,equalizer=f=230:t=q:w=1:g=-1.3'),
 'bass':([5],[4,4,0,0,2],'highpass=f=34'),
 'choir':([6,13],[4,3,3,2,3],'highpass=f=100,lowpass=f=9300'),
 'plucked':([7,8],[-4,-3,-5,0,-3],'highpass=f=90,equalizer=f=3100:t=q:w=1:g=-2'),
 'keys':([11,12,15],[-2,-1,-1,-1,-1],'highpass=f=56,equalizer=f=2000:t=q:w=1:g=-1.4'),
 'drums':([9,10],[-6,-6,0,0,-6],'highpass=f=38,equalizer=f=6700:t=q:w=1:g=-2')}
def stems(i):
    parts,env=arrange(i)
    def render(k):
        channels=groups[k][0]
        if not parts.keys() & set(channels):return
        path=work/f'{i}-{k}'
        path.with_suffix('.mid').write_bytes(score(i,parts,env,channels,True))
        sp.run(['fluidsynth','-ni','-C','0','-R','1','-o','synth.reverb.room-size=0.69','-o','synth.reverb.damp=0.5',
                '-o','synth.reverb.level=0.78','-g','0.49','-O','float','-F',str(path)+'.wav','-r','48000',
                str(font),str(path)+'.mid'],check=True,stdout=sp.DEVNULL)
        print(path.name,flush=True)
    with ThreadPoolExecutor(3) as pool:list(pool.map(render,groups))
if __name__=='__main__' and sys.argv[1]=='stems':
    for i in range(len(SCENES)):stems(i)

def mix(i):
    cue=SCENES[i]
    parts,_=arrange(i)
    n=round(rate*(cue.seconds(len(cue.tempo))+cue.tail))
    intro=round(rate*cue.seconds(cue.intro or 0))
    loop=cue.intro is not None
    # Keep the first downbeat after the fanfare. Let the following pass
    # carry the tail across the seam before matching the opening phrase.
    extra=rate if loop else 0
    x=np.zeros((n+extra,2),'f')
    for k,(channels,levels,fx) in groups.items():
        if not parts.keys() & set(channels):continue
        samples=read(work/f'{i}-{k}.wav',fx)[:len(x)]
        if loop:assert len(samples)==len(x)
        x[:len(samples)]+=samples*10**(levels[i]/20)
        del samples
    master=work/(cue.slug+'.wav')
    wav(x,master)
    x=read(master,'volume=17dB,acompressor=threshold=0.10:ratio=1.7:attack=24:release=210:knee=2.7:detection=rms')
    if loop:
        x=x.copy()
        fade=rate*2//5
        w=np.sin(np.linspace(0,np.pi/2,fade,dtype='f'))[:,None]**2
        x[n:n+fade]=x[n:n+fade]*(1-w)+x[intro:intro+fade]*w
        x[n+fade:]=x[intro+fade:intro+extra]
    else:
        x=x.copy()
        fade=7*rate
        x[-fade:]*=np.cos(np.linspace(0,np.pi/2,fade,dtype='f'))[:,None]**2
    wav(x,master)
    gain=[-16.2,-16.1,-19.2,-19.6,-17.5][i]-metrics(master)[0]
    x=read(master,f'volume={gain}dB,alimiter=limit=0.72:attack=6:release=110:level=0:latency=1')
    assert len(x)==n+extra and np.isfinite(x).all()
    wav(x,master)
    album=out/cue.slug
    wav(x[:n],album.with_suffix('.wav'))
    del x
    dest=ROOT/'public/audio'/('music-'+cue.name)
    for src,target in [(master,dest),(album.with_suffix('.wav'),album)]:
        sp.run([str(work/'encode'),str(src),str(target)+'.ogg',cue.title],check=True)
    for path,codec,br in [(dest.with_suffix('.m4a'),'aac','160k'),(album.with_suffix('.mp3'),'libmp3lame','224k')]:
        src=master if codec=='aac' else album.with_suffix('.wav')
        sp.run(['ffmpeg','-loglevel','error','-y','-i',str(src),'-c:a',codec,'-b:a',br,'-metadata','title='+cue.title,
                '-metadata','album=Hollow Oath',str(path)],check=True)
    report=dict(title=cue.title,file=dest.name,frames=n,introFrames=intro if loop else None,
                parts=len(parts),notes=sum(map(len,parts.values())),sampleRate=rate,channels=2,audio={})
    for ext in ['ogg','m4a']:
        path=dest.with_suffix('.'+ext)
        y=read(path)
        lu,peak,lra=metrics(path)
        stats=dict(lufs=lu,truePeak=peak,rangeLU=lra)
        assert peak<-1 and abs(y).max()<.99,(cue.name,ext,peak)
        if loop:
            a,b=intro+rate//2,n+rate//2
            jump=float(abs(y[b-1]-y[a]).max())
            rms=float(np.mean(y[a-2400:a+2400]**2)**.5)
            assert len(y)>b and jump<.06 and rms>.001,(cue.name,ext,jump,rms)
            stats.update(jump=round(jump,6),spliceRms=round(rms,5))
        else:
            tail=float(abs(y[-4800:]).max())
            assert tail<.001
            stats.update(tailPeak=round(tail,7))
        report['audio'][ext]=stats
    print(report,flush=True)
    return report

if __name__=='__main__' and sys.argv[1]=='mix':
    sp.run(['cc','-I/opt/homebrew/include','-L/opt/homebrew/lib',str(ROOT/'scripts/encode-vorbis.c'),'-lsndfile',
            '-o',str(work/'encode')],check=True)
    reports=[mix(i) for i in range(len(SCENES))]
    (ROOT/'music/scene-report.json').write_text(json.dumps(reports,indent=2)+'\n')
