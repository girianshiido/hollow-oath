"""Render four battle loops from their scores. Requires FluidSynth, numpy,
FFmpeg and libsndfile. Pass the MuseScore General HQ path via HOLLOW_FONT.
Run with 'stems' first, then 'mix'. Local WAVs are not game assets.
"""
from pathlib import Path
import subprocess as sp
import os,json,sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from compose_battles import ROOT, OUT, PIECES, arrange, score

font=Path(os.environ.get('HOLLOW_FONT',ROOT.parent/'science-fantasy-jrpg/soundfonts/MuseScore_General_HQ.sf2'))
work=OUT/'work'
work.mkdir(exist_ok=True)
groups={'violins':[0],'horns':[1],'winds':[2,3,14],'bass':[4,5],'pad':[6,13],'plucked':[7,8],'keys':[11,12,15],'drums':[9,10]}
rate=48000
def size(i):return round(PIECES[i][1]*64*PIECES[i][2]*rate/1e6)
def stems(i):
    parts,expression=arrange(i)
    def render(k):
        path=work/f'{i}-{k}'
        path.with_suffix('.mid').write_bytes(score(i,parts,expression,cycles=2,channels=groups[k]))
        sp.run(['fluidsynth','-ni','-C','0','-R','1','-o','synth.reverb.room-size=0.64','-o','synth.reverb.damp=0.5',
                '-o','synth.reverb.level=0.76','-g','0.49','-O','float','-F',str(path)+'.wav','-r','48000',
                str(font),str(path)+'.mid'],check=True,stdout=sp.DEVNULL)
        print(path.name,flush=True)
    with ThreadPoolExecutor(3) as pool:list(pool.map(render,groups))
if __name__=='__main__' and sys.argv[1]=='stems':
    for i in range(4):stems(i)

# Gains in dB. Give the reed its own space opposite the lower strings.
balance={
 'violins':([3,3,3,3],'highpass=f=135,equalizer=f=3200:t=q:w=1:g=-1.7'),
 'horns':([1,0,1,1],'highpass=f=78,equalizer=f=340:t=q:w=1:g=-1.4'),
 'winds':([3,2,2,3],'highpass=f=112,equalizer=f=2800:t=q:w=1:g=-1.8'),
 'bass':([4,3,4,4],'highpass=f=34,equalizer=f=195:t=q:w=1.2:g=-1.3'),
 'pad':([6,6,5,4],'highpass=f=100,lowpass=f=9300'),
 'plucked':([-4,-4,-3,-5],'highpass=f=90,equalizer=f=3100:t=q:w=1:g=-2'),
 'keys':([-3,-3,-4,-3],'highpass=f=70,equalizer=f=2000:t=q:w=1:g=-1.4'),
 'drums':([-5,-8,-6,-5],'highpass=f=38,equalizer=f=6700:t=q:w=1:g=-2')}
def read(path,fx='anull'):
    raw=sp.check_output(['ffmpeg','-loglevel','error','-i',str(path),'-af',fx,'-ar','48000','-f','f32le','-'])
    return np.frombuffer(raw,'<f4').reshape(-1,2)
def wav(x,path):
    sp.run(['ffmpeg','-loglevel','error','-y','-f','f32le','-ar','48000','-ac','2','-i','-','-c:a','pcm_f32le',str(path)],
           input=x.astype('<f4').tobytes(),check=True)
def metrics(path):
    report=sp.run(['ffmpeg','-hide_banner','-nostats','-i',str(path),'-af','ebur128=peak=true','-f','null','-'],
                  stderr=sp.PIPE,check=True).stderr.decode().split('Summary:')[-1]
    return [float(report.split(k)[1].split()[0]) for k in ('I:','Peak:','LRA:')]
def mix(i):
    n=size(i)
    title=PIECES[i][0]
    stem='music-battle'+('' if not i else '-'+str(i+1))
    album=OUT/title.lower().replace(' ','-')
    master=work/(stem+'.wav')
    # Preserve the second pass including the preceding half-second for the compressor.
    pad=rate//2
    bus=np.zeros((n+pad,2),'f')
    for k,(gains,fx) in balance.items():
        x=read(work/f'{i}-{k}.wav',fx)
        bus+=x[n-pad:n*2]*10**(gains[i]/20)
        del x
    # Match the last 60 ms to the audio immediately before the start of pass two.
    # This is an overlap between performances, never a fade to silence.
    blend=round(.06*rate)
    w=np.linspace(0,1,blend,dtype='f')[:,None]
    bus[-blend:]=bus[-blend:]*(1-w)+bus[pad-blend:pad]*w
    wav(bus,master)
    del bus
    x=read(master,'volume=17dB,acompressor=threshold=0.10:ratio=1.7:attack=24:release=210:knee=2.7:detection=rms')
    # Keep a sample-exact loop body and extra encoded audio on both sides
    # of the Web Audio splice to avoid encoder padding at the file boundaries.
    x=np.concatenate([x[pad:],x[pad:pad+rate//2]])
    wav(x,master)
    gain=-16.3-metrics(master)[0]
    x=read(master,f'volume={gain}dB,alimiter=limit=0.755:attack=6:release=110:level=0:latency=1')
    assert len(x)==n+rate//2 and np.isfinite(x).all()
    wav(x,master)
    wav(x[:n],album.with_suffix('.wav'))
    del x
    dest=ROOT/'public/audio'/stem
    sp.run([str(work/'encode'),str(master),str(dest)+'.ogg',title],check=True)
    for path,codec,br in [(dest.with_suffix('.m4a'),'aac','160k'),(album.with_suffix('.mp3'),'libmp3lame','224k')]:
        src=master if codec=='aac' else album.with_suffix('.wav')
        sp.run(['ffmpeg','-loglevel','error','-y','-i',str(src),'-c:a',codec,'-b:a',br,'-metadata','title='+title,
                '-metadata','album=Hollow Oath',str(path)],check=True)
    # A splice inside the file is robust to small decoder offsets. Check the
    # decoded left/right jumps against the natural local sample differences.
    report={'title':title,'frames':n,'seconds':n/rate,'audio':{}}
    for ext in ['ogg','m4a']:
        path=dest.with_suffix('.'+ext)
        y=read(path)
        a=rate//4
        gap=float(abs(y[n+a-1]-y[a]).max())
        rms=float(np.mean(y[a-2400:a+2400]**2)**.5)
        assert len(y)>n+a and gap<.06 and rms>.001 and abs(y).max()<.99,(stem,ext,gap,rms)
        lu,peak,lra=metrics(path)
        report['audio'][ext]=dict(lufs=lu,truePeak=peak,rangeLU=lra,jump=round(gap,6),spliceRms=round(rms,5))
    print(report,flush=True)
    return report

if __name__=='__main__' and sys.argv[1]=='mix':
    sp.run(['cc','-I/opt/homebrew/include','-L/opt/homebrew/lib',str(ROOT/'scripts/encode-vorbis.c'),'-lsndfile',
            '-o',str(work/'encode')],check=True)
    results=[mix(i) for i in range(4)]
    (ROOT/'music/battle-report.json').write_text(json.dumps(results,indent=2)+'\n')
