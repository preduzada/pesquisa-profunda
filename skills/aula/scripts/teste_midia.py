#!/usr/bin/env python
"""Testes do midia.py sem rede: respostas gravadas aqui dentro. Uso: python teste_midia.py"""
import contextlib, email.message, io, json, os, struct, sys, tempfile, time, unittest, urllib.error, urllib.request
from pathlib import Path
from unittest import mock
from urllib.parse import parse_qs, urlsplit

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import midia

JPG = b"\xff\xd8\xff\xe0\x00\x04ab\xff\xc0\x00\x0b\x08" + struct.pack(">HH", 1080, 1920) + b"\x01\x01\x11\x00" + b"\x00" * 40 + b"\xff\xd9"
PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR" + struct.pack(">II", 800, 600) + b"\x08\x02\x00\x00\x00" + b"0" * 8 + b"\x00\x00\x00\x00IEND\xaeB`\x82"
WEBP = b"RIFF" + struct.pack("<I", 26) + b"WEBPVP8X\x0a\x00\x00\x00\x00\x00\x00\x00" + (1279).to_bytes(3, "little") + (719).to_bytes(3, "little") + b"\x00" * 4
WEBM = b"\x1a\x45\xdf\xa3" + b"\x00" * 20 + b"\x42\x82\x84webm" + b"\x00" * 50 + b"\x1f\x43\xb6\x75" + b"\x00" * 9
MP4 = b"\x00\x00\x00\x18ftypisom" + b"\x00" * 12 + b"\x00\x00\x00\x0cmoov1234" + b"\x00\x00\x00\x0cmdat1234"


def meta(nome="CC BY-SA 4.0", cod="cc-by-sa-4.0", url="https://creativecommons.org/licenses/by-sa/4.0", artista='<a href="//x" title="u">Ana &amp; Zé</a>', **k):
    d = {"LicenseShortName": nome, "License": cod, "LicenseUrl": url, "Artist": artista, **k}
    return {a: {"value": b} for a, b in d.items() if b is not None}


def pag(pid, mime="image/jpeg", w=4000, h=3000, titulo="File:Moedas.jpg", m=None, **k):
    nome = titulo[5:].replace(" ", "_")
    return {"pageid": pid, "index": pid, "title": titulo, "videoinfo": [{"width": w, "height": h, "mime": mime, "url": f"https://upload.wikimedia.org/wikipedia/commons/a/ab/{nome}?utm_source=x",
            "thumburl": f"https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/{nome}/1920px-{nome}?utm_source=x", "descriptionurl": f"https://commons.wikimedia.org/wiki/{titulo}", "extmetadata": m or meta(), **k}]}


def deriv(alt, w, banda, base="V.webm"):
    return {"src": f"https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/{base}/{base}.{alt}p.vp9.webm", "type": 'video/webm; codecs="vp9, opus"', "width": w, "height": alt, "bandwidth": banda}


VIDEO = pag(7, "video/webm", 1920, 1080, "File:V.webm", duration=20.04, mediatype="VIDEO", derivatives=[deriv(480, 854, 1e6), deriv(1080, 1920, 5e6), deriv(720, 1280, 2e6), {"src": "https://upload.wikimedia.org/x.mov", "type": "video/quicktime", "width": 1280, "height": 720}])
A = "http://images-assets.nasa.gov"


def item(nid="PIA 1", tipo="image", **d):
    p = f"https://images-assets.nasa.gov/{tipo}/{nid}/{nid}"
    return {"href": f"https://images-assets.nasa.gov/{tipo}/{nid}/collection.json", "data": [{"nasa_id": nid, "media_type": tipo, "center": "JPL", "title": "Mars surface", "description": "Rocks. Credit: NASA/JPL-Caltech", "keywords": ["Mars"], **d}],
            "links": [{"href": f"{p}~{n}.jpg", "width": w, "height": w // 2} for n, w in (("orig", 5000), ("large", 1920), ("small", 640), ("thumb", 300))]}


class Resp(io.BytesIO):
    def __init__(self, url, b, cab=None):
        super().__init__(b); self.url = url; self.headers = email.message.Message()
        for k, v in {"Content-Length": str(len(b)), **(cab or {})}.items(): self.headers[k] = v
    def geturl(self): return self.url


class Falsa:
    """Internet de mentira: função(url) devolve bytes, dict, Resp ou exceção."""
    def __init__(self, f): self.f, self.urls = f, []
    def open(self, req, timeout=None):
        assert req.get_header("User-agent") .startswith("sophia-aulas/1.0")
        self.urls.append(req.full_url); x = self.f(req.full_url)
        if isinstance(x, BaseException): raise x
        return x if isinstance(x, Resp) else Resp(req.full_url, x if isinstance(x, bytes) else json.dumps(x).encode())


def http(cod, **cab):
    h = email.message.Message()
    for k, v in cab.items(): h[k.replace("_", "-")] = v
    return urllib.error.HTTPError("https://x", cod, "x", h, io.BytesIO())


def commons(*ps): return {"query": {"pages": list(ps)}}
def nasa(*its): return {"collection": {"items": list(its)}}


class Base(unittest.TestCase):
    def setUp(self):
        t = tempfile.TemporaryDirectory(); self.addCleanup(t.cleanup); self.p = Path(t.name) / "aula é"; self.p.mkdir()
        self.dormidas = []
        for q in (mock.patch.object(midia.time, "sleep", self.dormidas.append), mock.patch.object(midia, "FIM", time.monotonic() + 100)): q.start(); self.addCleanup(q.stop)

    def roda(self, f, *a):
        self.net = Falsa(f); o, e = io.StringIO(), io.StringIO()
        with mock.patch.object(midia, "_abridor", self.net), contextlib.redirect_stdout(o), contextlib.redirect_stderr(e):
            try: c = midia.main([str(x) for x in a])
            except SystemExit as s: c = s.code
        self.out, self.err = o.getvalue(), e.getvalue(); return c

    def creditos(self): return json.loads((self.p / "real/creditos.json").read_text(encoding="utf-8"))


class Licencas(unittest.TestCase):
    def test_aceitas(self):
        for nome, cod, quer in [("CC BY-SA 4.0", "cc-by-sa-4.0", "CC BY-SA 4.0"), ("CC BY 2.0", "cc-by-2.0", "CC BY 2.0"), ("CC BY-SA 3.0 de", "cc-by-sa-3.0-de", "CC BY-SA 3.0 de"), ("CC0", "cc0", "CC0 1.0"),
                                ("Public domain", "pd", "Domínio público"), ("CC BY-SA 2.5,2.0,1.0", "", "CC BY-SA 2.5"), ("CC BY 1.0", "", "CC BY 1.0")]:
            x = midia.licenca(meta(nome, cod, None)); self.assertEqual(x and x[0], quer, nome)
        self.assertEqual(midia.licenca(meta("CC BY 3.0 br", "", "javascript:x"))[1], "https://creativecommons.org/licenses/by/3.0/br/")

    def test_rejeitadas(self):
        for m in [meta("CC BY-NC 2.0", "cc-by-nc-2.0"), meta("CC BY-ND 4.0", ""), meta("CC BY-NC-SA 4.0", ""), meta("Fair use", "fairuse"), meta("", ""), {}, meta("Copyrighted free use", ""), meta("GFDL", "gfdl"), meta("Attribution", ""),
                  meta("No restrictions", ""), meta("CC BY 4.0", "", "https://creativecommons.org/licenses/by-nc/4.0"), meta(UsageTerms="Attribution-NonCommercial"), meta(NonFree="true"), meta(DeletionReason="x"), meta(Restrictions="insignia"), meta(Restrictions="trademarked")]:
            self.assertIsNone(midia.licenca(m), m)

    def test_contradicao(self):
        by = "https://creativecommons.org/licenses/by/4.0"
        for m in [meta("CC BY 4.0", "cc-by-4.0"), meta("CC BY 4.0", "cc-by-sa-4.0", None), meta("CC BY-SA 4.0", "", by), meta("GFDL", "pd", None), meta("CC BY 4.0", "cc_by_nc_4.0", by), meta("CC BY 4.0", "", by, UsageTerms="No commercial use")]:
            self.assertIsNone(midia.licenca(m), m)
        self.assertEqual(midia.licenca(meta("CC BY 4.0", "cc-by-4.0", by)), ("CC BY 4.0", by))

    def test_html_e_credito(self):
        self.assertEqual(midia.limpo('<style>a{}</style><b>Ana</b><br>Zé <span style="display: none;">oculto <i>x</i></span>&lt;script&gt;\u202e\n fim'), "Ana Zé script fim")
        self.assertEqual(midia.limpo('<img src=x><div>oi</div>'), "oi")
        c = midia.credito_commons("N" * 300, "CC BY-SA 4.0"); self.assertLessEqual(len(c), 90); self.assertTrue(c.endswith("… / Wikimedia Commons, CC BY-SA 4.0"))
        self.assertIsNone(midia.do_commons(pag(1, m=meta(artista=""))), "CC BY sem autor não serve")
        self.assertEqual(midia.do_commons(pag(1, m=meta(Attribution="Léo, CC BY-SA 4.0, via Wikimedia Commons")))["credito"], "Léo / Wikimedia Commons, CC BY-SA 4.0")
        self.assertEqual(midia.do_commons(pag(1, m=meta(Attribution="© Léo, leo.com, License")))["autor"], "© Léo, leo.com")

    def test_nasa(self):
        for t in ("Rocks. Credit: NASA/JPL-Caltech", "Photo Credit: (NASA/Bill Ingalls)", "Image: a crater on Mars", "Scientists credit the rover team"): self.assertTrue(midia.nasa_livre(item(description=t)["data"][0]), t)
        for d in [dict(title="NASA logo"), dict(keywords=["insignia"]), dict(nid="MAF_Artemis_logo"), dict(title="Crew-9 mission patch"), dict(description="© 2020 Fulano"), dict(description="Photo credit: SpaceX"), dict(description="Image courtesy of John Doe"), dict(secondary_creator="ESA/Hubble"),
                  dict(description="Credit: European Space Agency"), dict(description="Photo: SpaceX"), dict(description="Photo credit: John Smith"), dict(description="Used by permission of X"), dict(description_508="Credit: Getty")]:
            self.assertFalse(midia.nasa_livre(item(**d)["data"][0]), d)


class Buscar(Base):
    def test_foto_ordem_filtro_e_campos(self):
        def f(u):
            if "commons" in u:
                q = parse_qs(urlsplit(u).query); assert q["generator"] == ["search"] and q["gsrnamespace"] == ["6"]
                return commons(pag(1, w=800, h=600), pag(2), pag(3, "image/svg+xml"), pag(4, "image/tiff"), pag(5, "image/gif"), pag(6, "application/pdf"), pag(8, "audio/ogg"), pag(9, m=meta("CC BY-NC 4.0", "")))
            return nasa(item(), item("LOGO", title="NASA insignia"))
        self.assertEqual(self.roda(f, "buscar", "bank", "coins", "--tipo", "foto"), 0)
        l = json.loads(self.out); self.assertEqual([x["ref"] for x in l], ["commons:2", "nasa:PIA%201", "commons:1"])
        self.assertEqual(set(l[0]), set("ref fonte titulo autor licenca licenca_url pagina miniatura w h dur_s tipo credito".split()))
        self.assertEqual((l[1]["credito"], l[0]["credito"], l[0]["titulo"]), ("NASA/JPL", "Ana & Zé / Wikimedia Commons, CC BY-SA 4.0", "Moedas"))
        for x in l: self.assertTrue(midia.permitido(x["miniatura"])); self.assertNotIn("utm_", json.dumps(x))

    def test_video(self):
        def f(u):
            if "commons" in u: return commons(VIDEO, pag(8, "video/ogg", titulo="File:X.ogv", derivatives=[], duration=3))
            if "metadata.json" in u: return {"Composite:ImageSize": "3840x2160", "QuickTime:Duration": "0:09:00" if "LONGO" in u else "12.5 s"}
            return nasa(item("V 1", "video"), item("LONGO", "video"))
        self.assertEqual(self.roda(f, "buscar", "x", "--tipo", "video"), 0)
        self.assertEqual([(x["ref"], x["w"], x["dur_s"]) for x in json.loads(self.out)], [("commons:7", 1920, 20.0), ("nasa:V%201", 3840, 12.5)])

    def test_uma_fonte_fora_e_todas_fora(self):
        f = lambda u: commons(pag(2)) if "commons" in u else http(500)
        self.assertEqual(self.roda(f, "buscar", "x", "--tipo", "foto"), 0); self.assertEqual(len(json.loads(self.out)), 1); self.assertIn("parcial", self.err)
        self.assertEqual(self.roda(lambda u: urllib.error.URLError(OSError("getaddrinfo")), "buscar", "x"), 2); self.assertIn("sem conexão", self.err); self.assertEqual(self.out, "")

    def test_pagina_de_bloqueio(self): self.assertEqual(self.roda(lambda u: b"<html>Bloqueado</html>", "buscar", "x"), 2); self.assertIn("bloqueio", self.err)
    def test_dado_estranho(self):
        ruim = pag(1); ruim["videoinfo"][0]["width"] = "x"
        self.assertEqual(self.roda(lambda u: commons(ruim, pag(2)) if "commons" in u else {"error": "nope"}, "buscar", "x", "--tipo", "foto"), 0); self.assertEqual(len(json.loads(self.out)), 1); self.assertIn("nope", self.err)

    def test_uso_errado_nao_parece_rede(self): self.assertEqual(self.roda(None, "buscar", "x", "--tipo", "audio"), 1)


class RedeTeste(Base):
    def pega(self, f, **k):
        self.net = Falsa(f)
        with mock.patch.object(midia, "_abridor", self.net): return midia.pedir("https://upload.wikimedia.org/a.jpg", **k)

    def test_hosts(self):
        for u in ["http://upload.wikimedia.org/a", "https://upload.wikimedia.org.mau.com/a", "https://x@upload.wikimedia.org/a", "https://upload.wikimedia.org:8443/a", "https://127.0.0.1/a", "file:///c:/x", "https://thumb.wikimedia.org/a", ""]:
            self.assertFalse(midia.permitido(u), u)
            with self.assertRaises(midia.Recusa): midia.pedir(u)

    def test_redirecionamento(self):
        r = urllib.request.Request("https://upload.wikimedia.org/a")
        with self.assertRaises(midia.Recusa): midia.SoDaLista().redirect_request(r, None, 302, "", {}, "https://mau.com/a")
        self.assertTrue(midia.SoDaLista().redirect_request(r, None, 302, "", {}, "https://commons.wikimedia.org/a"))
        with self.assertRaises(midia.Recusa): self.pega(lambda u: Resp("https://mau.com/a", b"x"))

    def test_429(self):
        fila = [http(429, Retry_After="4"), http(429, Retry_After="0"), b"ok"]
        self.assertEqual(self.pega(lambda u: fila.pop(0)), b"ok"); self.assertEqual(self.dormidas, [4, 3])
        with self.assertRaises(midia.Rede): self.pega(lambda u: http(429, Retry_After="1"))
        self.assertEqual(len(self.net.urls), 3)
        self.dormidas.clear()
        with self.assertRaisesRegex(midia.Rede, "10 min"): self.pega(lambda u: http(429, Retry_After="600"))
        self.assertEqual(self.dormidas, [])

    def test_commons_ocupado(self):
        fila = [{"error": {"code": "cirrussearch-too-busy-error"}}, commons(pag(2))]
        with mock.patch.object(midia, "_abridor", Falsa(lambda u: fila.pop(0))): self.assertEqual(len(midia.busca_commons("x", "foto")), 1)

    def test_gzip_e_fila(self):
        import gzip
        self.assertEqual(self.pega(lambda u: Resp(u, gzip.compress(b"oi" * 99), {"Content-Encoding": "gzip"})), b"oi" * 99)
        with self.assertRaises(midia.Grande): self.pega(lambda u: Resp(u, gzip.compress(b"0" * 5000), {"Content-Encoding": "gzip"}), teto=1000)
        self.assertEqual([midia.FILA[h]._initial_value for h in ("commons.wikimedia.org", "upload.wikimedia.org", "images-api.nasa.gov")], [1, 1, 3])

    def test_gota_a_gota(self):
        class Gota(Resp):
            def read(s, *a): raise AssertionError("read espera o bloco inteiro")
            def read1(s, n=-1): midia.FIM -= 60; return super().read1(1)
        with self.assertRaisesRegex(midia.Rede, "lento"): self.pega(lambda u: Gota(u, b"x" * 50))
        self.assertEqual(midia.espera({"Retry-After": "²"}), 5)

    def test_teto_e_metade(self):
        with self.assertRaises(midia.Grande): self.pega(lambda u: b"x" * 200, teto=100)
        with self.assertRaises(midia.Grande): self.pega(lambda u: Resp(u, b"x" * 200, {"Content-Length": ""}), teto=100)
        with self.assertRaises(midia.Rede): self.pega(lambda u: Resp(u, b"x", {"Content-Length": "9"}))


class Baixar(Base):
    def api(self, pagina, arq): return lambda u: commons(pagina) if "api.php" in u else arq(u) if callable(arq) else arq

    def test_foto_credito_e_troca(self):
        self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "moedas"), 0)
        self.assertEqual(json.loads(self.out), {"id": "moedas", "arquivo": "real/moedas.jpg", "credito": "Ana & Zé / Wikimedia Commons, CC BY-SA 4.0"})
        self.assertEqual((self.p / "real/moedas.jpg").read_bytes(), JPG); self.assertIn("/thumb/a/ab/Moedas.jpg/1920px-", self.net.urls[1])
        self.assertEqual(set(self.creditos()[0]), set("id arquivo titulo autor licenca licenca_url pagina credito baixado_em".split()))
        self.assertEqual(self.roda(self.api(pag(3, "image/png", 800, 600, "File:B.png"), PNG), "baixar", self.p, "commons:3", "--nome", "moedas"), 0)
        self.assertEqual([x["arquivo"] for x in self.creditos()], ["real/moedas.png"]); self.assertEqual(sorted(x.name for x in (self.p / "real").iterdir()), ["creditos.json", "moedas.png"])

    def test_video_prefere_720_e_desce(self):
        self.assertEqual(self.roda(self.api(VIDEO, WEBM), "baixar", self.p, "commons:7", "--nome", "v"), 0); self.assertIn(".720p.", self.net.urls[1]); self.assertIn("real/v.webm", self.out)
        grande = lambda u: WEBM if ".480p." in u else Resp(u, b"", {"Content-Length": str(50 * midia.MB)})
        self.assertEqual(self.roda(self.api(VIDEO, grande), "baixar", self.p, "commons:7", "--nome", "v2"), 0); self.assertIn(".480p.", self.net.urls[-1])

    def test_nasa_video(self):
        def f(u):
            if "search?" in u: return nasa(item("V 1", "video"))
            if u.endswith("collection.json"): return [f"{A}/video/V 1/V 1~{t}.mp4" for t in ("orig", "large", "medium", "mobile")]
            return MP4
        self.assertEqual(self.roda(f, "baixar", self.p, "nasa:V%201", "--nome", "v"), 0)
        self.assertEqual(self.net.urls[-1], "https://images-assets.nasa.gov/video/V%201/V%201~medium.mp4"); self.assertEqual(json.loads(self.out)["credito"], "NASA/JPL")

    def test_recusas(self):
        for nome in ("../x", "A", "a b", "é", "", "a" * 41, "con", "x\n", "a/b"): self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", nome), 1, nome)
        for ref in ("commons:x", "https://mau.com/a.jpg", "nasa:../x/y"): self.assertEqual(self.roda(None, "baixar", self.p, ref, "--nome", "x"), 1, ref)
        for corpo in (b"<html>", JPG[:15], PNG[:40]): self.assertEqual(self.roda(self.api(pag(2), corpo), "baixar", self.p, "commons:2", "--nome", "x"), 1)
        self.assertEqual(self.roda(self.api(pag(2, m=meta("CC BY-NC 4.0", "")), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1)
        self.assertEqual(self.roda(None, "baixar", self.p / "nada", "commons:2", "--nome", "x"), 1)
        self.assertEqual(list((self.p / "real").iterdir()), [])

    def test_creditos_estragado_nao_se_perde(self):
        (self.p / "real").mkdir(); c = self.p / "real/creditos.json"; c.write_text("{oops", encoding="utf-8")
        self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1); self.assertEqual(c.read_text(encoding="utf-8"), "{oops")

    def test_nunca_midia_sem_credito(self):
        real = self.p / "real"; falha = lambda dest, b, g=midia.gravar: (_ for _ in ()).throw(OSError("cheio")) if dest.name == "creditos.json" else g(dest, b)
        with mock.patch.object(midia, "gravar", falha): self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1)
        self.assertEqual(list(real.iterdir()), [])
        (real / ".creditos.trava").mkdir(); os.utime(real / ".creditos.trava", (time.time() + 999,) * 2)
        self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1); self.assertFalse((real / "x.jpg").exists())

    def test_nao_troca_arquivo_do_dono_nem_usa_pasta_vazia(self):
        (self.p / "real").mkdir(); f = self.p / "real/x.jpg"; f.write_bytes(b"minha")
        self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1); self.assertEqual(f.read_bytes(), b"minha")
        self.assertEqual(self.roda(None, "baixar", "", "commons:2", "--nome", "x"), 1); self.assertIn("pasta", self.err)

    def test_foto_gigante(self):
        b = PNG[:16] + struct.pack(">II", 1920, 60000) + PNG[24:]
        self.assertEqual(self.roda(self.api(pag(2), b), "baixar", self.p, "commons:2", "--nome", "x"), 1); self.assertIn("pesada", self.err)

    def test_real_que_aponta_para_fora(self):
        fora = self.p.parent / "fora"; fora.mkdir()
        try:
            if os.name == "nt": import _winapi; _winapi.CreateJunction(str(fora), str(self.p / "real"))
            else: (self.p / "real").symlink_to(fora, True)
        except OSError: self.skipTest("sem permissão para criar atalho de pasta")
        self.assertEqual(self.roda(self.api(pag(2), JPG), "baixar", self.p, "commons:2", "--nome", "x"), 1); self.assertEqual(list(fora.iterdir()), [])

    def test_miniaturas(self):
        f = lambda u: commons(pag(2)) if "api.php" in u else nasa(item()) if "search?" in u else JPG
        self.assertEqual(self.roda(f, "miniaturas", self.p, "commons:2", "nasa:PIA%201", "commons:99"), 0)
        l = self.out.split("\n")[:-1]; self.assertEqual(len(l), 2); self.assertIn("commons:99", self.err)
        for x in l: self.assertTrue(Path(x).is_file()); self.assertEqual(Path(x).parent.name, ".previa")

    def test_medidas(self):
        self.assertEqual([midia.medidas_foto(b) for b in (JPG, PNG, WEBP, b"GIF89a", b"")], [("jpg", 1920, 1080), ("png", 800, 600), ("webp", 1280, 720), None, None])
        self.assertEqual([midia.tipo_video(b) for b in (WEBM, MP4, b"\x00\x00\x00\x18ftypqt  ", JPG, MP4[:-1], MP4[:24] + b"<html>", WEBM[:60])], ["webm", "mp4"] + [None] * 5)
        self.assertIsNone(midia.medidas_foto(JPG[:40]))


if __name__ == "__main__": unittest.main()
