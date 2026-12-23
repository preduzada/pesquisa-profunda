import sys,json,warnings;warnings.filterwarnings('ignore');from faster_whisper import WhisperModel;import soundfile as sf
import numpy as np;from scipy.signal import resample_poly
def L(a):
    x,r=sf.read(a);x=x if x.ndim==1 else x.mean(1);return resample_poly(x,16000,r).astype(np.float32)
PISTA=__import__('os').environ.get('PISTA','')
m=WhisperModel('small',device='cpu',compute_type='int8',cpu_threads=8)
for a in sys.argv[1:]:
    seg,_=m.transcribe(L(a),language='pt',word_timestamps=True,vad_filter=False,initial_prompt=PISTA);w=[(round(x.start,2),round(x.end,2),x.word.strip()) for s in seg for x in s.words]
    json.dump(w,open(a[:-4]+'.json','w',encoding='utf8'),ensure_ascii=False);i=sf.info(a);print(a,round(i.duration,1),i.samplerate,' '.join(x[2] for x in w))
