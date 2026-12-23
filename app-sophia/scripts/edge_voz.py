"""Voz reserva (Microsoft Edge, sem conta): grava o MP3 e o tempo de cada palavra.
Uso: python edge_voz.py <texto.txt> <saida.mp3> <voz> <ritmo>   -> imprime [{"w","t0","t1"}...]"""
import asyncio, json, sys
from pathlib import Path
import certifi
# rede de empresa que troca os certificados: usa a lista com os do Windows, feita pelo instalador
_pem = Path(sys.prefix).parent / "certificados.pem"
if _pem.exists(): certifi.where = lambda: str(_pem)
import edge_tts  # noqa: E402  (lê os certificados ao carregar)


async def main():
    txt, saida, voz, ritmo = sys.argv[1:5]
    texto = open(txt, encoding="utf-8").read()
    for tentativa in range(3):
        palavras = []
        try:
            with open(saida, "wb") as f:
                async for c in edge_tts.Communicate(texto, voz, rate=ritmo, boundary="WordBoundary").stream():
                    if c["type"] == "audio": f.write(c["data"])
                    elif c["type"] == "WordBoundary":
                        t0 = c["offset"] / 1e7
                        palavras.append({"w": c["text"], "t0": round(t0, 3), "t1": round(t0 + c["duration"] / 1e7, 3)})
            sys.stdout.reconfigure(encoding="utf-8")
            print(json.dumps(palavras, ensure_ascii=False)); return
        except Exception:
            if tentativa == 2: raise
            await asyncio.sleep(1.5 * (tentativa + 1))

asyncio.run(main())
