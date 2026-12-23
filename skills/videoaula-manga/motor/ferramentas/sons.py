"""Efeitos extras feitos em código (sem licença de terceiros). uso: python ferramentas/sons.py -> public/som/fx/*.wav"""
import numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,fftconvolve
R=48000;rng=np.random.default_rng(11);O='public/som/fx/'
t=lambda s:np.arange(int(s*R))/R
n=lambda s:rng.standard_normal(int(s*R))
def fl(x,a,b=None,tipo='band'): return sosfilt(butter(2,[a,b] if b else a,tipo,fs=R,output='sos'),x)
env=lambda s,a,d:np.minimum(t(s)/a,1)*np.exp(-np.maximum(t(s)-a,0)/d)
def sv(nome,x,pico=.6,eco=.12,cauda=.3):
    ir=[fl(n(cauda),5000,tipo='low')*np.exp(-t(cauda)/(cauda/5)) for _ in (0,1)];y=np.stack([np.pad(x,(0,len(i)-1))+eco*fftconvolve(x,i/np.sqrt((i**2).sum())) for i in ir],1)
    y=y/np.abs(y).max()*pico;k=int(.02*R);y[-k:]*=np.linspace(1,0,k)[:,None];sf.write(O+nome+'.wav',y,R)
def varre(s,f0,f1,q=1.): # sopro com centro que anda
    x=n(s);N=len(x);o=np.zeros(N);B=1024;w=np.hanning(2*B)
    for i in range(0,N-2*B,B):
        f=f0*(f1/f0)**(i/N);F=np.fft.rfft(x[i:i+2*B]*w);h=np.fft.rfftfreq(2*B,1/R);o[i:i+2*B]+=np.fft.irfft(F*np.exp(-(np.log((h+1)/f)/q)**2))
    return o
def nota(f,s,harm=((1,1),(4,.35),(9.2,.08)),d=.22): return sum(a*np.sin(2*np.pi*f*k*t(s))*env(s,.002,d/k**.5) for k,a in harm)
def seq(fs,passo,s,**k):
    o=np.zeros(int((passo*len(fs)+s)*R))
    for i,f in enumerate(fs): z=nota(f,s,**k);a=int(i*passo*R);o[a:a+len(z)]+=z
    return o
s=.55;sv('passa',varre(s,500,2600,.6)*np.sin(np.pi*t(s)/s)**2,.35)                 # algo cruza o quadro
s=.8;sv('vira',varre(s,2400,320,.7)*np.sin(np.pi*t(s)/s)**1.4,.35)                 # troca de cena suave
sv('acerto',seq([523.25,659.25,783.99],.085,.7),.42)                               # marimba subindo
sv('quase',seq([392,349.23],.13,.6),.36)                                          # errou, sem punir
sv('ideia',seq([783.99,1174.66],.07,1.1,d=.5),.34,.3,.8)                           # estalo de ideia
s=.16;x=t(s);sv('estalo',np.sin(2*np.pi*np.cumsum(420+900*np.exp(-x/.02))/R)*env(s,.001,.03),.5)  # item que surge
s=.28;sv('carimbo',1.6*fl(n(s),90,320)*env(s,.001,.045)+.5*fl(n(s),900,3500)*env(s,.0006,.01),.62)
s=1.5;x=t(s);sv('taiko',np.sin(2*np.pi*(72*x+3.2*(1-np.exp(-x/.04))))*env(s,.002,.28)+.5*fl(n(s),150,900)*env(s,.001,.03),.7,.25,.9)
o=np.zeros(int(1.5*R))
for i,(a,g) in enumerate(((0,.8),(.16,.5),(.32,1))): z=np.sin(2*np.pi*(95*t(.8)+2*(1-np.exp(-t(.8)/.03))))*env(.8,.002,.13)+.4*fl(n(.8),200,1100)*env(.8,.001,.02);k=int(a*R);o[k:k+len(z)]+=g*z
sv('taiko-tres',o,.68,.22,.7)
s=.7;x=fl(n(s),1600,6500)*(.35+.65*(np.abs(fl(n(s),55,tipo='low'))*14).clip(0,1))*np.clip(t(s)*30,0,1)*np.clip((s-t(s))*8,0,1);sv('rasga',x,.4)
s=.9;x=np.zeros(int(s*R))
for a in (0,.24,.5): m=int(.17*R);x[int(a*R):int(a*R)+m]+=fl(rng.standard_normal(m),2200,7000)*np.sin(np.pi*np.arange(m)/m)**.6
sv('giz',x,.28)
s=.22;x=fl(n(s),1800,7000)*env(s,.0005,.006);k=int(.07*R);y=x.copy();y[k:]+=.8*x[:-k];sv('foto',y+.4*fl(n(s),200,700)*env(s,.001,.02),.5)
o=np.zeros(int(4*R))
for i in range(8): z=fl(n(.05),1700+(i%2)*500,4200)*env(.05,.0004,.006);k=int(i*.5*R);o[k:k+len(z)]+=z
sv('relogio',o,.32)
o=np.zeros(int(2.6*R))
for a in (0,.86,1.72):
    for d,g in ((0,1),(.24,.7)): z=np.sin(2*np.pi*52*t(.3))*env(.3,.008,.06);k=int((a+d)*R);o[k:k+len(z)]+=g*z
sv('coracao',o,.7,.05)
s=2.2;x=t(s)/s;sv('cresce',(varre(s,240,3800,.6)*x**2.6)*np.clip((1-x)*40,0,1),.42)  # tensão antes da revelação
s=6.;sv('vento',fl(n(s),180,900)*(.55+.45*np.sin(2*np.pi*t(s)/3.1))*np.sin(np.pi*t(s)/s)**.5,.3)
o=.25*fl(n(6.),900,7000)
for _ in range(900): z=fl(n(.012),2500,8000)*env(.012,.0004,.002)*rng.uniform(.2,2);k=int(rng.random()*5.9*R);o[k:k+len(z)]+=z[:len(o)-k]
sv('chuva',o*np.sin(np.pi*t(6.)/6)**.3,.3)
o=.5*fl(n(6.),70,420)
for _ in range(110): z=fl(n(.02),900,6000)*env(.02,.0003,.003)*rng.uniform(.5,6);k=int(rng.random()*5.9*R);o[k:k+len(z)]+=z[:len(o)-k]
sv('fogueira',o*np.sin(np.pi*t(6.)/6)**.3,.35)
print('ok')
