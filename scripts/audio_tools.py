"""Stereo 48 kHz mastering helpers shared by the field and scene scores."""
import subprocess as sp
import numpy as np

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
