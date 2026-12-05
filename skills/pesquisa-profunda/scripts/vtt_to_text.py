#!/usr/bin/env python3
"""Converte legendas VTT (yt-dlp, auto-captions com texto rolante) em transcrição limpa, com marcas de tempo.

  vtt_to_text.py ARQUIVO.vtt [--every 60] > saida.txt
  vtt_to_text.py --selftest
Remove tags <c>, repetições do texto rolante e junta em parágrafos com [mm:ss] a cada N segundos.
Aceita VTT com hora (hh:mm:ss.mmm) e sem hora (mm:ss.mmm, como o Whisper), BOM e ids de fala (numéricos ou não).
Falas curtas ("no", "yes") NÃO são apagadas: só some linha idêntica a uma das últimas linhas já escritas.
Também importável: vtt_to_text.convert(path, every) -> str
"""
import argparse, html, re, sys, tempfile
from pathlib import Path

TS = re.compile(r"\s*(?:(\d+):)?(\d{1,2}):(\d\d)[.,](\d{1,3})\s+-->")


def _cues(lines):
    cues, cur_t = [], None
    for k, ln in enumerate(lines):
        if TS.match(ln):
            h, mi, s = int(TS.match(ln)[1] or 0), int(TS.match(ln)[2]), int(TS.match(ln)[3])
            cur_t = h * 3600 + mi * 60 + s
            continue
        if k + 1 < len(lines) and TS.match(lines[k + 1]):
            continue  # id da fala (numérico ou texto) logo antes da linha de tempo
        if cur_t is None or not ln.strip() or ln.startswith(("WEBVTT", "Kind:", "Language:", "NOTE", "STYLE", "REGION")):
            continue
        txt = html.unescape(re.sub(r"<[^>]+>", "", ln)).strip()
        if txt:
            cues.append((cur_t, txt))
    return cues


def convert_text(raw, every=60):
    every = max(1, int(every))
    cues = _cues(raw.lstrip("﻿").splitlines())
    out, recentes, bucket, buf = [], [], -1, []
    for t, txt in cues:
        if txt in recentes:  # texto rolante: a mesma linha reaparece na fala seguinte
            continue
        if recentes and txt.startswith(recentes[-1] + " ") and buf and buf[-1] == recentes[-1]:
            buf[-1] = txt  # a linha cresceu (palavra inteira, não substring)
        else:
            b = t // every
            if b != bucket:
                if buf:
                    out.append(" ".join(buf))
                buf, bucket = [], b
                out.append(f"\n[{t // 60:02d}:{t % 60:02d}]")
            buf.append(txt)
        recentes = (recentes + [txt])[-3:]
    if buf:
        out.append(" ".join(buf))
    return "\n".join(out).strip() + "\n"


def convert(path, every=60):
    return convert_text(open(path, encoding="utf-8-sig", errors="replace").read(), every)


def selftest():
    res = []
    ok = lambda c, m: print(("ok   " if c else "FALHA ") + m) or res.append(bool(c))
    curto = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nI know that you like it\n\n00:00:03.000 --> 00:00:05.000\nno\n"
    ok("no" in convert_text(curto).split(), "fala curta 'no' depois de 'I know that you like it' NÃO é apagada")
    sem_hora = "WEBVTT\n\n00:01.000 --> 00:03.000\nhello world\n\n00:03.000 --> 00:05.000\nsecond line\n"
    o = convert_text(sem_hora)
    ok("hello world" in o and "second line" in o, "VTT sem hora (mm:ss.mmm) não sai vazio")
    ids = "﻿WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\nfirst\n\ncue-2\n00:00:03.000 --> 00:00:05.000\nsecond\n"
    o = convert_text(ids)
    ok("first second" in o and "cue-2" not in o and "\n1\n" not in o, "BOM e ids de fala (numéricos ou não) não viram texto")
    roll = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nhello world\n\n00:00:03.000 --> 00:00:05.000\nhello world\nthis is rolling\n\n00:00:05.000 --> 00:00:07.000\nthis is rolling\nnext words\n"
    o = convert_text(roll)
    ok(o.count("hello world") == 1 and o.count("this is rolling") == 1 and "next words" in o, "texto rolante duplicado é removido")
    cresce = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nno\n\n00:00:02.000 --> 00:00:03.000\nnobody\n"
    ok("nobody" in convert_text(cresce) and "no nobody" in convert_text(cresce), "'no' seguido de 'nobody' não vira substituição por prefixo")
    with tempfile.TemporaryDirectory() as t:
        f = Path(t) / "a.vtt"
        f.write_text(curto, encoding="utf-8")
        ok("know" in convert(str(f)), "convert(path) lê arquivo")
    print("selftest vtt_to_text:", "OK" if all(res) else "FALHOU")
    return 0 if all(res) else 1


if __name__ == "__main__":
    for s_ in (sys.stdout, sys.stderr):
        try:
            s_.reconfigure(encoding="utf-8")
        except Exception:
            pass
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    ap = argparse.ArgumentParser()
    ap.add_argument("vtt")
    ap.add_argument("--every", type=int, default=60)
    a = ap.parse_args()
    if not Path(a.vtt).exists():
        sys.exit(f"arquivo não encontrado: {a.vtt}")
    sys.stdout.write(convert(a.vtt, a.every))
