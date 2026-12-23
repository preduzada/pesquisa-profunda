// Motor do avatar da S✰phia: PixiJS v8 em camadas PNG (Interface 1 do CONTRATO-sophia.md).
//
// Enquadramento (extra ao contrato):
//   criarAvatar(el, { enquadramento: 'corpo' | 'busto', moldura: elemento | {x,y,w,h} })
//   avatar.enquadrar(modo)  // troca a qualquer hora; devolve o modo aplicado
//   - 'corpo': corpo inteiro cabendo no elemento, pés no chão.
//   - 'busto': da cabeça ao meio da coxa, dentro da moldura. O canvas cobre o elementoPai inteiro e a
//     moldura (a "caixinha") é só um pedaço dele: ela corta embaixo, e cabeça, mãos e acessórios podem
//     transbordar para cima e para os lados. Os limites de cada pose vêm de alcance.json (medir-alcance.mjs).
// Sair da caixinha: sair(alvo), voltar(), apontarPara(alvo), comemorar(). Ver o contrato, Interface 1.
// Clipes animados: gesto(nome), temClipe(nome). Lê sophia/clipes/clipes.json (opção clipesUrl; padrão: ../clipes/
// ao lado da pasta do manifesto). O clipe toca no lugar do sprite parado, com a mesma escala e o mesmo pé.
// Outros extras: cancelarTags() (limpa tags pendentes e pulsos temporários de extras) e estado().
import 'pixi.js/unsafe-eval'; // CSP sem unsafe-eval: troca o gerador de shader por polyfill
import { Application, Container, Sprite, Texture, ImageSource, VideoSource, ColorMatrixFilter } from 'pixi.js';
import {
  curvas,
  limitar,
  TEMPOS,
  BOCA,
  rms,
  suavizarNivel,
  nivelDeRms,
  centroide,
  nivelParaBoca,
  proximoPiscar,
  interpretarTag,
  Agendador,
  NOMES,
  APELIDOS,
  normalizarManifesto,
  resolverPeca,
  ancoraPadrao,
  encaixe,
  hopPx,
  encaixeBusto,
  alcanceDe,
  SAIDA,
  curvaJanela,
  caixaNaTela,
  calcularSaida,
  GESTOS_CLIPE,
  encaixeClipe,
  alcanceDoClipe,
  descerParaCaber,
  acharClipe,
} from './logica.js';
import tabelaAlcance from './alcance.json';
import {
  desenharCorpo,
  desenharOlhos,
  desenharSobrancelhas,
  desenharBoca,
  desenharExtra,
  desenharEstrelaParticula,
} from './substitutos.js';

// ---------- camada com dissolve ----------
// Cada peça é um objeto fixo; trocar = a nova entra por cima (0->1) e a velha sai na 2ª metade.
class Camada {
  constructor(fabrica) {
    this.c = new Container();
    this.fabrica = fabrica;
    this.itens = new Map();
    this.atual = null;
  }
  obter(chave) {
    let it = this.itens.get(chave);
    if (!it) {
      const obj = this.fabrica(chave);
      if (!obj) return null;
      obj.alpha = 0;
      obj.visible = false;
      this.c.addChild(obj);
      it = { obj, de: 0, para: 0, t: 0, dur: 0, atraso: 0, ease: curvas.linear, baseY: obj.position.y };
      this.itens.set(chave, it);
    }
    return it;
  }
  alvo(it, para, dur, atraso, ease) {
    it.de = it.obj.alpha;
    it.para = para;
    it.t = 0;
    it.dur = Math.max(0, dur);
    it.atraso = Math.max(0, atraso);
    it.ease = ease || curvas.linear;
    if (it.dur === 0 && it.atraso === 0) {
      it.obj.alpha = para;
      it.obj.visible = para > 0.001;
    }
  }
  // Mostra uma peça só (olhos, boca, corpo...).
  mostrar(chave, ms = 0, ease = curvas.saiSuave) {
    if (chave === this.atual) return;
    const novo = this.obter(chave);
    if (!novo) return;
    this.atual = chave;
    for (const it of this.itens.values()) {
      if (it === novo) {
        this.alvo(it, 1, ms, 0, ease);
        this.c.setChildIndex(it.obj, this.c.children.length - 1);
        it.obj.visible = true;
      } else if (it.obj.alpha > 0 || it.para > 0) {
        this.alvo(it, 0, ms / 2, ms / 2, ease);
      }
    }
  }
  // Liga/desliga uma peça sem mexer nas outras (extras).
  alternar(chave, visivel, ms = 150) {
    const it = this.obter(chave);
    if (!it) return;
    const para = visivel ? 1 : 0;
    if (it.para === para && (it.t >= it.atraso + it.dur || it.obj.alpha === para)) return;
    this.alvo(it, para, ms, 0, curvas.saiSuave);
    if (visivel) it.obj.visible = true;
  }
  atualizar(dt) {
    let ativo = false;
    for (const it of this.itens.values()) {
      const fim = it.atraso + it.dur;
      if (it.t >= fim) continue;
      it.t += dt;
      const p = it.dur ? limitar((it.t - it.atraso) / it.dur) : it.t >= it.atraso ? 1 : 0;
      it.obj.alpha = it.de + (it.para - it.de) * it.ease(p);
      it.obj.visible = it.obj.alpha > 0.001;
      ativo = true;
    }
    return ativo;
  }
}

// ---------- carregamento ----------
async function lerJson(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error('http ' + r.status);
    return await r.json();
  } catch {
    // fetch não lê file:// no Chromium; XHR lê
    return await new Promise((ok, falha) => {
      const x = new XMLHttpRequest();
      x.open('GET', url);
      x.responseType = 'text';
      x.onload = () => {
        try {
          ok(JSON.parse(x.responseText));
        } catch (e) {
          falha(e);
        }
      };
      x.onerror = () => falha(new Error('não abriu ' + url));
      x.send();
    });
  }
}

function carregarImagem(url) {
  return new Promise((ok) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      try {
        // mipmaps: o PNG de 2048 px é desenhado bem menor
        const source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear' });
        ok(new Texture({ source }));
      } catch {
        ok(null);
      }
    };
    img.onerror = () => ok(null);
    img.src = url;
  });
}

const aleat = (a, b) => a + Math.random() * (b - a);

// ---------- API ----------
export async function criarAvatar(elementoPai, opcoes = {}) {
  const { manifestUrl, reduzMovimento = false } = opcoes;
  const MODOS = ['corpo', 'busto'];
  const avisos = [];
  const avisar = (m) => {
    avisos.push(m);
    console.warn('[avatar]', m);
  };

  // manifesto (opcoes.manifesto aceita o objeto direto, útil em teste)
  let cru = opcoes.manifesto || null;
  let base = typeof document !== 'undefined' ? document.baseURI : 'file:///';
  if (!cru && manifestUrl) {
    base = new URL(manifestUrl, base).href;
    try {
      cru = await lerJson(base);
    } catch (e) {
      avisar('manifesto não abriu, uso o avatar desenhado: ' + (e?.message || e));
    }
  }
  const man = normalizarManifesto(cru, base);

  // clipes animados (opcional: sem a tabela, todo gesto usa o substituto parado)
  let tabelaClipes = opcoes.clipes || null;
  let baseClipes = base;
  if (!tabelaClipes && (opcoes.clipesUrl || manifestUrl)) {
    baseClipes = new URL(opcoes.clipesUrl || '../clipes/clipes.json', base).href;
    try {
      tabelaClipes = await lerJson(baseClipes);
    } catch {
      tabelaClipes = {}; // ainda não há clipes: normal
    }
  }
  const ancora = man.cabeca || ancoraPadrao(man.canvas);

  // texturas
  const cacheTex = new Map();
  const textura = (url) => {
    if (!url) return Promise.resolve(null);
    if (!cacheTex.has(url)) cacheTex.set(url, carregarImagem(url));
    return cacheTex.get(url);
  };
  const tex = { olhos: {}, sobrancelhas: {}, bocas: {}, extras: {} };
  const reais = { olhos: new Set(), sobrancelhas: new Set(), bocas: new Set(), extras: new Set() };
  await Promise.all(
    Object.keys(tex).flatMap((g) =>
      Object.entries(man.rosto[g]).map(async ([nome, p]) => {
        const t = await textura(p.url);
        if (t) {
          tex[g][nome] = t;
          reais[g].add(nome);
        } else if (p.arquivo) avisar(`peça faltando: rosto/${g}/${nome} (${p.arquivo})`);
      }),
    ),
  );
  // camadas fixas do rosto (base sob os olhos, óculos por cima): não trocam com a expressão
  const texFixas = {};
  await Promise.all(
    Object.entries(man.fixas || {}).map(async ([nome, p]) => {
      if (!p) return;
      const t = await textura(p.url);
      if (t) texFixas[nome] = t;
      else avisar(`peça faltando: rosto/${nome} (${p.arquivo})`);
    }),
  );
  const spriteFixo = (nome) => {
    const c = new Container();
    if (texFixas[nome]) {
      const s = new Sprite(texFixas[nome]);
      s.position.set(man.fixas[nome].x, man.fixas[nome].y);
      c.addChild(s);
    }
    return c;
  };
  const texPoses = {};
  const reaisPoses = {};
  const carregandoVar = new Map();
  function garantirVariante(id) {
    if (!man.variantes[id]) return Promise.resolve(false);
    if (!carregandoVar.has(id)) {
      carregandoVar.set(
        id,
        (async () => {
          texPoses[id] = {};
          reaisPoses[id] = new Set();
          await Promise.all(
            Object.entries(man.variantes[id].poses).map(async ([pose, p]) => {
              const t = await textura(p.url);
              if (t) {
                texPoses[id][pose] = t;
                reaisPoses[id].add(pose);
              } else if (p.arquivo) avisar(`peça faltando: ${id}/${pose} (${p.arquivo})`);
            }),
          );
          return true;
        })(),
      );
    }
    return carregandoVar.get(id);
  }

  const idsVariantes = Object.keys(man.variantes);
  let varInicial = opcoes.variante && man.variantes[opcoes.variante] ? opcoes.variante : idsVariantes[0];
  await garantirVariante(varInicial);

  // Pixi
  const app = new Application();
  const w0 = Math.max(1, elementoPai.clientWidth || 300);
  const h0 = Math.max(1, elementoPai.clientHeight || 450);
  await app.init({
    width: w0,
    height: h0,
    backgroundAlpha: 0,
    antialias: true,
    resolution: 1,
    autoDensity: false,
    preference: 'webgl',
    powerPreference: 'low-power',
  });
  const canvas = app.canvas;
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  elementoPai.appendChild(canvas);
  app.ticker.maxFPS = 30;

  // árvore: raiz (posição/escala) > inclina (sair da caixinha) > respira (pés) > giro (troca de roupa) > camadas
  const { pivo } = man;
  const raiz = new Container();
  raiz.pivot.set(pivo.x, pivo.y);
  const respira = new Container();
  respira.pivot.set(pivo.x, pivo.y);
  respira.position.set(pivo.x, pivo.y);
  const giro = new Container();
  giro.pivot.set(pivo.x, pivo.y);
  giro.position.set(pivo.x, pivo.y);
  // inclina: giro e zoom ao sair da caixinha, em torno da linha onde a moldura corta o corpo
  const inclina = new Container();
  const efeitosC = new Container();
  raiz.addChild(inclina);
  inclina.addChild(respira, efeitosC);
  respira.addChild(giro);
  app.stage.addChild(raiz);

  const fabricaRosto = (grupo, desenhar) => (chave) => {
    const [tipo, nome] = chave.split(':');
    if (tipo === 'img' && tex[grupo][nome]) {
      const s = new Sprite(tex[grupo][nome]);
      const p = man.rosto[grupo][nome];
      s.position.set(p.x, p.y);
      return s;
    }
    return desenhar(ancora, nome);
  };
  const corpo = new Camada((chave) => {
    const [v, tipo, pose] = chave.split('|');
    if (tipo === 'img' && texPoses[v]?.[pose]) {
      const s = new Sprite(texPoses[v][pose]);
      const p = man.variantes[v].poses[pose];
      s.position.set(p.x, p.y);
      return s;
    }
    return desenharCorpo(man.canvas, ancora, pose, man.variantes[v]?.look);
  });
  const camadas = {
    olhos: new Camada(fabricaRosto('olhos', desenharOlhos)),
    sobrancelhas: new Camada(fabricaRosto('sobrancelhas', desenharSobrancelhas)),
    bocas: new Camada(fabricaRosto('bocas', desenharBoca)),
    extras: new Camada(fabricaRosto('extras', desenharExtra)),
  };
  const baseRosto = spriteFixo('base');
  const oculos = spriteFixo('oculos');
  giro.addChild(corpo.c, baseRosto, camadas.olhos.c, camadas.sobrancelhas.c, oculos, camadas.bocas.c, camadas.extras.c);

  const chaveRosto = (grupo, nome) => {
    if (grupo === 'extras') return (reais.extras.has(nome) ? 'img:' : 'des:') + nome;
    const r = resolverPeca(nome, reais[grupo], APELIDOS[grupo]);
    return (r.desenhar ? 'des:' : 'img:') + r.nome;
  };
  const chaveCorpo = (v, pose) => {
    const r = resolverPeca(pose, reaisPoses[v] || new Set(), APELIDOS.poses);
    return `${v}|${r.desenhar ? 'des' : 'img'}|${r.nome}`;
  };

  // centro do rosto para efeitos: peça real de olho, se houver
  const centroRosto = () => {
    const nome = reais.olhos.has('aberto') ? 'aberto' : reais.olhos.values().next().value;
    if (nome) {
      const p = man.rosto.olhos[nome];
      const t = tex.olhos[nome];
      return { x: p.x + t.width / 2, y: p.y + t.height / 2, r: Math.max(t.width / 2, ancora.r * 0.5) };
    }
    return { x: ancora.cx, y: ancora.cy, r: ancora.r };
  };

  // estado
  const est = {
    variante: varInicial,
    pose: 'explicando',
    expressao: man.expressoes.neutra ? 'neutra' : Object.keys(man.expressoes)[0],
    olharAlvo: 'aluno',
    olharTempAte: 0,
    falando: false,
    fimFalaEm: null,
    audioUltimo: -1e9,
    nivel: 0,
    cent: null,
    boca: null,
    bocaDesde: 0,
    cicloBoca: 0,
    piscadas: [],
    proxPiscar: proximoPiscar().espera,
    relogio: 0,
    extrasTemp: new Map(),
    hopY: 0,
    jitterX: 0,
    zoom: reduzMovimento ? 1 : 0.95,
    escala: 1,
    baseX: 0,
    baseY: 0,
    hop: TEMPOS.hopPx,
    periodoRespira: aleat(TEMPOS.respiraPeriodoMin, TEMPOS.respiraPeriodoMax),
    trocando: null,
    destruido: false,
    tamanhoManual: false,
    enquadramento: MODOS.includes(opcoes.enquadramento) ? opcoes.enquadramento : 'corpo',
    larg: w0,
    alt: h0,
    enc: null, // encaixe atual do busto (null no modo 'corpo')
    molduraW: w0,
    limites: null, // caixa que cobre todas as poses da variante atual
    fora: { dx: 0, dy: 0, giro: 0, zoom: 1 }, // deslocamento aplicado agora
    saida: null, // {alvo, opcoes, auto, pose} enquanto está fora da caixinha
    voltarEm: null,
    recorteFundo: man.canvas.h, // y do canvas abaixo do qual nada aparece (estrelinhas não nascem lá)
    clipe: null, // {gesto, fim: Promise} enquanto um clipe toca
    ajusteClipe: { dx: 0, dy: 0 }, // desvio para o clipe inteiro caber no canvas (o pulo sobe acima do boné)
  };
  const mostrados = { olhos: null, sobrancelhas: null, bocas: null };

  // tweens simples
  const tweens = [];
  const animar = (dur, aoAtualizar, ease = curvas.linear, aoFim) =>
    new Promise((ok) => {
      tweens.push({ t: 0, dur: Math.max(1, dur), aoAtualizar, ease, aoFim, ok });
    });
  const rodarTweens = (dt) => {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const tw = tweens[i];
      tw.t += dt;
      const p = limitar(tw.t / tw.dur);
      tw.aoAtualizar(tw.ease(p), p);
      if (p >= 1) {
        tweens.splice(i, 1);
        tw.aoFim?.();
        tw.ok();
      }
    }
  };

  // partículas (estrelinhas)
  // a peça extras.estrelinha é um recorte do rosto (brilho no olho), não serve de partícula
  const texEstrela = app.renderer.generateTexture(desenharEstrelaParticula());
  const particulas = [];
  function estrelinhas(qtd, area) {
    const c = centroRosto();
    const n = reduzMovimento ? Math.min(4, qtd) : qtd;
    for (let i = 0; i < n; i++) {
      const s = new Sprite(texEstrela);
      s.anchor.set(0.5);
      const ang = Math.random() * Math.PI * 2;
      const dist = area === 'corpo' ? aleat(0.2, 1) : aleat(0.6, 1.4);
      const x = area === 'corpo' ? c.x + Math.cos(ang) * c.r * 2.2 * dist : c.x + Math.cos(ang) * c.r * dist;
      const y = area === 'corpo' ? aleat(c.y - c.r, Math.min(pivo.y, est.recorteFundo) - c.r) : c.y + Math.sin(ang) * c.r * dist;
      s.position.set(x, y);
      const tamPx = aleat(7, 13); // tamanho na tela
      const esc = tamPx / est.escala / Math.max(1, texEstrela.height / 2);
      const vel = reduzMovimento ? 0 : aleat(25, 60) / est.escala; // px/s na tela
      particulas.push({
        s,
        vida: aleat(500, 800),
        t: -i * 25,
        esc,
        vx: Math.cos(ang) * vel,
        vy: Math.sin(ang) * vel - (reduzMovimento ? 0 : 20 / est.escala),
        rot: reduzMovimento ? 0 : aleat(-4, 4),
      });
      s.scale.set(0);
      efeitosC.addChild(s);
    }
  }
  function rodarParticulas(dt) {
    for (let i = particulas.length - 1; i >= 0; i--) {
      const p = particulas[i];
      p.t += dt;
      if (p.t < 0) continue;
      const k = p.t / p.vida;
      if (k >= 1) {
        p.s.destroy();
        particulas.splice(i, 1);
        continue;
      }
      const cresce = k < 0.25 ? curvas.saiSuave(k / 0.25) : 1 - curvas.entraSuave((k - 0.25) / 0.75);
      p.s.scale.set(p.esc * cresce);
      p.s.alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      p.s.x += (p.vx * dt) / 1000;
      p.s.y += (p.vy * dt) / 1000;
      p.s.rotation += (p.rot * dt) / 1000;
    }
  }

  // glitch curto (≤ 300 ms): tremida + cor; filtro ligado só durante o efeito
  const filtroGlitch = new ColorMatrixFilter();
  let glitchAtivo = false;
  function glitch() {
    if (glitchAtivo) return;
    glitchAtivo = true;
    giro.filters = [filtroGlitch];
    const dur = reduzMovimento ? 120 : 260;
    let ultimo = -1;
    animar(
      dur,
      (_e, p) => {
        const passo = Math.floor((p * dur) / 40);
        if (passo !== ultimo) {
          ultimo = passo;
          if (passo % 2) filtroGlitch.negative(false);
          else filtroGlitch.hue(aleat(60, 300), false);
          if (!reduzMovimento) est.jitterX = (Math.random() < 0.5 ? -1 : 1) * aleat(4, 10);
        }
      },
      curvas.linear,
      () => {
        giro.filters = null;
        filtroGlitch.reset();
        est.jitterX = 0;
        glitchAtivo = false;
      },
    );
  }

  function pulsoExtra(nome, ms) {
    est.extrasTemp.set(nome, est.relogio + ms);
  }

  // ---------- desenho por quadro ----------
  function atualizarRosto() {
    const e = man.expressoes[est.expressao] || man.expressoes.neutra;
    // olhos: piscar > olhar > expressão
    let olho = e.olhos;
    const piscando = est.piscadas.some((p) => est.relogio >= p.de && est.relogio < p.ate);
    const olhando = est.olharAlvo === 'palco' || est.relogio < est.olharTempAte;
    if (piscando && olho !== 'feliz' && olho !== 'fechado') olho = 'fechado';
    else if (olho === 'aberto' && olhando) olho = 'esquerda';
    const kOlho = chaveRosto('olhos', olho);
    if (kOlho !== mostrados.olhos) {
      camadas.olhos.mostrar(kOlho, piscando || mostrados.olhos?.endsWith('fechado') ? 0 : 80);
      mostrados.olhos = kOlho;
    }
    const kSob = chaveRosto('sobrancelhas', e.sobrancelhas);
    if (kSob !== mostrados.sobrancelhas) {
      camadas.sobrancelhas.mostrar(kSob, TEMPOS.dissolveRosto);
      mostrados.sobrancelhas = kSob;
    }
    // extras: os da expressão + os pulsos temporários
    const ativos = new Set(e.extras);
    for (const [n, ate] of est.extrasTemp) {
      if (est.relogio < ate) ativos.add(n);
      else est.extrasTemp.delete(n);
    }
    for (const n of new Set([...NOMES.extras, ...Object.keys(man.rosto.extras), ...ativos])) {
      if (ativos.has(n) || camadas.extras.itens.has(chaveRosto('extras', n))) camadas.extras.alternar(chaveRosto('extras', n), ativos.has(n), 150);
    }
  }

  function atualizarBoca(dt, falandoAgora) {
    const e = man.expressoes[est.expressao] || man.expressoes.neutra;
    let forma;
    let ms = 0;
    if (falandoAgora && analisador) {
      forma = nivelParaBoca(est.nivel, est.cent);
    } else if (est.falando) {
      // sem áudio ligado: ciclo de VN (Ren'Py) enquanto "fala"
      const ciclo = ['meia', 'aberta', 'fechada', 'meia', 'o', 'fechada'];
      est.cicloBoca += dt;
      forma = ciclo[Math.floor(est.cicloBoca / 120) % ciclo.length];
    } else {
      forma = e.boca_pausa;
      ms = TEMPOS.dissolveRosto;
    }
    if (forma !== est.boca && (ms > 0 || est.relogio - est.bocaDesde >= TEMPOS.bocaSegura)) {
      est.boca = forma;
      est.bocaDesde = est.relogio;
      const k = chaveRosto('bocas', forma);
      if (k !== mostrados.bocas) {
        camadas.bocas.mostrar(k, ms);
        mostrados.bocas = k;
      }
    }
  }

  // áudio
  let analisador = null;
  let bufTempo = null;
  let bufFreq = null;
  function lerAudio(dt) {
    if (!analisador) {
      est.nivel = suavizarNivel(est.nivel, 0, dt);
      return;
    }
    analisador.getFloatTimeDomainData(bufTempo);
    const alvo = nivelDeRms(rms(bufTempo));
    if (alvo > BOCA.limiarFala) est.audioUltimo = est.relogio;
    est.nivel = suavizarNivel(est.nivel, alvo, dt);
    if (est.nivel >= BOCA.limiarAberta) {
      analisador.getByteFrequencyData(bufFreq);
      est.cent = centroide(bufFreq, analisador.context.sampleRate);
    } else est.cent = null;
  }

  // tags
  const agendador = new Agendador();
  let ctxTags = null;
  function aplicarTag(tag) {
    const a = interpretarTag(tag, man.expressoes);
    if (!a) return;
    if (a.tipo === 'expressao') api.setExpressao(a.valor);
    else if (a.tipo === 'pose') api.setPose(a.valor);
    else if (a.tipo === 'olhar') api.olhar(a.valor);
    else if (a.tipo === 'efeito') api.efeito(a.valor);
    else if (a.tipo === 'gesto') api[a.valor]();
    else if (a.tipo === 'gesto_clipe') api.gesto(a.valor);
  }

  function piscar() {
    if (est.relogio < est.proxPiscar) return;
    const { espera, dupla } = proximoPiscar();
    const t = est.relogio;
    est.piscadas = [{ de: t, ate: t + TEMPOS.piscarDur }];
    if (dupla) {
      const t2 = t + TEMPOS.piscarDur + TEMPOS.piscarIntervaloDupla;
      est.piscadas.push({ de: t2, ate: t2 + TEMPOS.piscarDur });
    }
    est.proxPiscar = t + espera;
  }

  function posicionar() {
    const f = est.fora;
    let hop = est.hopY;
    if (est.enc && hop < 0) {
      // o pulinho nunca leva o cabelo para fora do canvas (3 px são da respiração)
      hop = Math.max(hop, -Math.max(0, caixaNaTela(est.enc, est.limites, f).y0 - 3));
    }
    inclina.rotation = f.giro;
    inclina.scale.set(f.zoom);
    const aj = est.ajusteClipe;
    raiz.position.set(est.baseX + est.jitterX + f.dx + aj.dx, est.baseY + hop + f.dy + aj.dy);
    raiz.scale.set(est.escala * est.zoom);
    recortar();
  }

  // Corte de baixo: dentro da caixinha, na base da moldura (o busto some atrás da borda).
  // Fora dela (sair da caixinha), o corte desce junto até o fim do canvas (topo da barra de controles):
  // senão as mãos e o tronco somem numa linha no meio da tela, longe de qualquer borda.
  let ultimoRecorte = null;
  function recortar() {
    if (!est.enc) return;
    const h = est.alt, f = est.fora;
    const fora = Math.max(0, Math.min(1, Math.max(Math.abs(f.dx) / Math.max(1, est.larg * 0.06), Math.abs(f.dy) / Math.max(1, h * 0.06), (f.zoom - 1) / 0.08)));
    const corte = Math.max(0, (h - est.enc.base) * (1 - fora));
    const v = corte > 0.5 ? `inset(0 0 ${corte.toFixed(1)}px 0)` : '';
    if (v !== ultimoRecorte) {
      canvas.style.clipPath = v; ultimoRecorte = v;
      // fora da caixinha: a caixinha vazia apaga (CSS .cantinho:has(+ .avatar[data-fora]))
      if (elementoPai?.dataset) { if (fora > 0.5) elementoPai.dataset.fora = ''; else delete elementoPai.dataset.fora; }
    }
  }

  // hop DDLC: sobe 0,1 s rápido->lento, desce 0,1 s lento->rápido
  function pular() {
    const h = est.hop;
    return animar(TEMPOS.hopSobe, (p) => (est.hopY = -h * p), curvas.saiSuave).then(() =>
      animar(TEMPOS.hopDesce, (p) => (est.hopY = -h * (1 - p)), curvas.entraSuave),
    );
  }

  let ultimoQuadro = performance.now();
  function quadro() {
    if (est.destruido) return;
    // tempo real medido aqui: o deltaMS do Pixi para em 100 ms (minFPS 10) e atrasaria os relógios
    const agoraMs = performance.now();
    const dt = Math.min(1000, Math.max(0, agoraMs - ultimoQuadro));
    ultimoQuadro = agoraMs;
    est.relogio += dt;

    // tags pelo relógio do áudio
    if (agendador.pendentes) {
      const agora = ctxTags ? ctxTags.currentTime : performance.now() / 1000;
      for (const tag of agendador.vencidas(agora)) aplicarTag(tag);
    }
    if (est.fimFalaEm != null && est.relogio >= est.fimFalaEm) {
      est.fimFalaEm = null;
      api.setExpressao('neutra');
    }

    if (est.voltarEm != null && est.relogio >= est.voltarEm) api.voltar();

    lerAudio(dt);
    const falandoAgora = est.falando || (analisador && est.relogio - est.audioUltimo < TEMPOS.audioRecente);
    piscar();
    atualizarRosto();
    atualizarBoca(dt, falandoAgora);

    // respiração 0,6% ancorada nos pés
    if (!reduzMovimento) {
      const fase = (est.relogio / est.periodoRespira) * Math.PI * 2;
      respira.scale.set(1, 1 + TEMPOS.respiraEscala * (0.5 - 0.5 * Math.cos(fase)));
    }

    rodarTweens(dt);
    let transicao = corpo.atualizar(dt);
    for (const c of Object.values(camadas)) transicao = c.atualizar(dt) || transicao;
    rodarParticulas(dt);
    posicionar();

    const ativo = falandoAgora || tweens.length > 0 || particulas.length > 0 || transicao;
    const fps = ativo ? 60 : 30;
    if (app.ticker.maxFPS !== fps) app.ticker.maxFPS = fps;
  }

  // ---------- tamanho ----------
  const ehElemento = (x) => typeof Element !== 'undefined' && x instanceof Element;
  // moldura em px do canvas
  function lerMoldura() {
    const m = est.moldura;
    if (ehElemento(m)) {
      const r = m.getBoundingClientRect();
      const c = elementoPai.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return { x: r.left - c.left, y: r.top - c.top, w: r.width, h: r.height };
      return null;
    }
    return m && m.w > 0 && m.h > 0 ? m : null;
  }
  function encaixar() {
    const w = est.larg;
    const h = est.alt;
    let enc;
    if (est.enquadramento === 'busto') {
      const moldura = lerMoldura();
      const alcances = NOMES.poses.map((p) => alcanceDe(tabelaAlcance, est.variante, p));
      enc = encaixeBusto(man, w, h, { moldura, alcances });
      est.enc = enc;
      est.molduraW = moldura ? moldura.w : w;
      est.limites = {
        x0: Math.min(...alcances.map((a) => a.x0)),
        x1: Math.max(...alcances.map((a) => a.x1)),
        y0: Math.min(...alcances.map((a) => a.y0)),
        ponta: alcanceDe(tabelaAlcance, est.variante, 'apontando').ponta,
      };
      est.recorteFundo = enc.fundo;
      inclina.pivot.set(enc.cx, enc.fundo);
      inclina.position.set(enc.cx, enc.fundo);
      // a moldura corta embaixo, na largura toda; em cima e dos lados fica livre
      ultimoRecorte = null; // posicionar() -> recortar() aplica o corte (base da moldura, ou o fundo do canvas se ela estiver fora)
    } else {
      enc = encaixe(man.canvas, w, h);
      est.enc = null;
      est.recorteFundo = man.canvas.h;
      canvas.style.clipPath = '';
    }
    est.escala = enc.escala;
    est.baseX = enc.x;
    est.baseY = enc.y;
    est.hop = hopPx(h);
    if (est.saida && est.enc) {
      vezMovimento++; // cancela o movimento em curso e assenta no lugar novo
      Object.assign(est.fora, destino(est.saida.alvo, est.saida.opcoes));
    } else if (!est.enc) {
      est.saida = null;
      Object.assign(est.fora, { dx: 0, dy: 0, giro: 0, zoom: 1 });
    }
    posicionar();
  }
  function aplicarTamanho(w, h) {
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    const mudou = w !== est.larg || h !== est.alt || !canvas.style.width;
    if (mudou) {
      app.renderer.resize(w, h);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
    }
    est.larg = w;
    est.alt = h;
    encaixar();
    if (mudou) app.render(); // redimensionar limpa o canvas: redesenha já, sem piscar
  }

  // ---------- sair da caixinha ----------
  let vezMovimento = 0;
  // alvo da API (px da janela) -> alvo da conta (px do canvas)
  function destino(alvo, opcoes = {}) {
    let a = alvo;
    if (ehElemento(a)) a = a.getBoundingClientRect();
    if (a && typeof a === 'object') {
      const c = elementoPai.getBoundingClientRect();
      // retângulo: o dedo para ao lado direito dele, no meio da altura
      const caixa = Number.isFinite(a.width) && Number.isFinite(a.left);
      a = { x: (caixa ? a.left + a.width : a.x) - c.left, y: (caixa ? a.top + a.height / 2 : a.y) - c.top };
    }
    const d = calcularSaida(est.enc, est.limites, a, est.larg, est.molduraW, opcoes);
    return reduzMovimento ? { ...d, giro: 0, zoom: 1 } : d;
  }
  function mover(para, ms) {
    const vez = ++vezMovimento;
    if (reduzMovimento) {
      // sem deslizar: some e aparece no lugar novo
      return animar(TEMPOS.fadeReduzido, (p) => vez === vezMovimento && (raiz.alpha = 1 - p)).then(() => {
        if (vez === vezMovimento) Object.assign(est.fora, para);
        return animar(TEMPOS.fadeReduzido, (p) => vez === vezMovimento && (raiz.alpha = p));
      }).then(() => { if (vez === vezMovimento) raiz.alpha = 1; });
    }
    const de = { ...est.fora };
    return animar(ms, (p) => {
      if (vez !== vezMovimento) return;
      for (const k of Object.keys(para)) est.fora[k] = de[k] + (para[k] - de[k]) * p;
    }, curvaJanela);
  }
  est.moldura = opcoes.moldura || null;
  aplicarTamanho(w0, h0);
  let observador = null;
  if (typeof ResizeObserver !== 'undefined') {
    observador = new ResizeObserver(() => {
      if (est.tamanhoManual || est.destruido) return;
      const w = elementoPai.clientWidth;
      const h = elementoPai.clientHeight;
      if (w > 0 && h > 0) aplicarTamanho(w, h);
    });
    observador.observe(elementoPai);
    if (ehElemento(est.moldura)) observador.observe(est.moldura);
  }

  // ---------- clipes animados ----------
  // Um <video> por arquivo (VP9 com alfa), criado na primeira vez e reaproveitado. Sem crossOrigin: é file://.
  const videos = new Map();
  function prepararVideo(c) {
    const url = new URL(c.arquivo, baseClipes).href;
    if (!videos.has(url)) {
      videos.set(
        url,
        new Promise((ok) => {
          if (typeof document === 'undefined') return ok(null);
          const v = document.createElement('video');
          v.muted = true;
          v.playsInline = true;
          v.preload = 'auto';
          v.loop = false;
          let feito = false;
          const fim = (r) => {
            if (feito) return;
            feito = true;
            clearTimeout(limite);
            ok(r);
          };
          const limite = setTimeout(() => {
            avisar('clipe demorou para abrir: ' + c.arquivo);
            fim(null);
          }, 10000);
          v.addEventListener(
            'loadeddata',
            () => {
              try {
                const fonte = new VideoSource({ resource: v, autoPlay: false, autoLoad: true, updateFPS: 0 });
                fim({ video: v, tex: new Texture({ source: fonte }) });
              } catch (e) {
                avisar('clipe sem textura: ' + c.arquivo + ' ' + (e?.message || e));
                fim(null);
              }
            },
            { once: true },
          );
          v.addEventListener('error', () => {
            avisar('clipe não abriu: ' + c.arquivo);
            fim(null);
          }, { once: true });
          v.src = url;
        }),
      );
    }
    return videos.get(url);
  }
  const clipeDe = (gesto) => (reduzMovimento ? null : acharClipe(tabelaClipes, est.variante, gesto));
  function preCarregarClipes(variante) {
    if (reduzMovimento) return;
    for (const g of GESTOS_CLIPE) {
      const c = acharClipe(tabelaClipes, variante, g);
      if (c) prepararVideo(c);
    }
  }
  // caixa na tela do que o clipe ocupa, no lugar de agora
  function caixaDoClipe(alc) {
    if (est.enc) return caixaNaTela(est.enc, alc, est.fora);
    const s = est.escala * est.zoom;
    return { x0: est.baseX + (alc.x0 - pivo.x) * s, x1: est.baseX + (alc.x1 - pivo.x) * s, y0: est.baseY + (alc.y0 - pivo.y) * s, y1: est.baseY };
  }
  function moverAjuste(para, ms) {
    const de = { ...est.ajusteClipe };
    if (reduzMovimento || ms <= 0) {
      est.ajusteClipe = { ...para };
      return Promise.resolve();
    }
    return animar(ms, (p) => {
      est.ajusteClipe = { dx: de.dx + (para.dx - de.dx) * p, dy: de.dy + (para.dy - de.dy) * p };
    }, curvas.suave);
  }
  const AJUSTE_MS = 560; // ~ o tempo do agachar (começo) e do assentar (fim) no clipe de 3 s
  // Toca o clipe do gesto no lugar do sprite. Resolve true se tocou até o fim, false se não deu (sem clipe, erro).
  function tocarClipe(gesto) {
    const c = clipeDe(gesto);
    if (!c || est.clipe || est.destruido) return Promise.resolve(false);
    const marca = { gesto, fim: null };
    est.clipe = marca; // reserva já: dois gestos seguidos não tocam por cima
    marca.fim = rodarClipe(c, marca);
    return marca.fim;
  }
  async function rodarClipe(c, marca) {
    let spr = null;
    try {
      const r = await prepararVideo(c);
      if (!r || est.destruido) return (marca.motivo = 'vídeo não abriu'), false;
      const poseIni = c.pose_inicial || 'explicando';
      const alcPose = alcanceDe(tabelaAlcance, est.variante, poseIni);
      if (!alcPose.caixa) {
        avisar('alcance.json sem caixa do corpo: rode medir-alcance.mjs');
        return false;
      }
      const mapa = encaixeClipe(c, alcPose.caixa);
      spr = new Sprite(r.tex);
      spr.position.set(mapa.x, mapa.y);
      spr.scale.set(mapa.k);
      spr.visible = false;
      respira.addChild(spr);
      // o pulo sobe acima do boné e o casaco abre: desliza o quanto precisar para nada passar da beira
      marca.alc = alcanceDoClipe(c, mapa, est.limites || alcPose);
      const caixa = caixaDoClipe(marca.alc);
      const aj = { dx: 0, dy: descerParaCaber(caixa) };
      if (caixa.x1 > est.larg - 4) aj.dx = est.larg - 4 - caixa.x1;
      if (caixa.x0 + aj.dx < 4) aj.dx = 4 - caixa.x0;
      const v = r.video;
      v.currentTime = 0;
      const terminou = new Promise((ok) => {
        const pronto = (ev) => {
          marca.fimPor = ev?.type || 'reserva';
          ok();
        };
        v.addEventListener('ended', pronto, { once: true });
        setTimeout(pronto, (c.dur_s || v.duration || 3) * 1000 + 800); // reserva se o 'ended' não vier
      });
      await v.play();
      // troca só quando o 1º quadro já está na textura: sem piscar vazio
      await new Promise((ok) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => ok()) : setTimeout(ok, 50)));
      if (est.destruido) return false;
      const poseAntes = est.pose;
      if (est.pose !== poseIni) {
        corpo.mostrar(chaveCorpo(est.variante, poseIni), 0);
        est.pose = poseIni;
      }
      spr.visible = true;
      giro.visible = false;
      marca.visivel = true;
      // o desvio acontece junto com o agachar do começo e se desfaz no assentar do fim:
      // nos dois pontos de troca (sprite <-> clipe) ele é zero, então nada pula
      const dur = (c.dur_s || v.duration || 3) * 1000;
      if (aj.dx || aj.dy) {
        moverAjuste(aj, Math.min(AJUSTE_MS, dur * 0.2));
        const desfaz = Math.min(AJUSTE_MS, dur * 0.2);
        animar(Math.max(0, dur - desfaz - 120), () => {}).then(() => {
          if (est.clipe === marca) moverAjuste({ dx: 0, dy: 0 }, desfaz);
        });
      }
      await terminou;
      marca.motivo = 'tocou';
      if (est.destruido) return false;
      giro.visible = true;
      spr.visible = false;
      // o último quadro é a pose do começo; se alguém pediu outra pose no meio, vale a nova
      if (est.pose === poseIni && poseAntes !== poseIni) api.setPose(poseAntes);
      return true;
    } catch (e) {
      avisar('clipe falhou: ' + (e?.message || e));
      return false;
    } finally {
      if (!est.destruido) {
        giro.visible = true;
        if (est.ajusteClipe.dx || est.ajusteClipe.dy) moverAjuste({ dx: 0, dy: 0 }, AJUSTE_MS);
      }
      if (spr) {
        spr.parent?.removeChild(spr);
        spr.destroy(); // a textura do vídeo fica para a próxima vez
      }
      est.ultimoClipe = { gesto: marca.gesto, motivo: marca.motivo || 'parou antes', fimPor: marca.fimPor || null };
      if (est.clipe === marca) est.clipe = null;
    }
  }
  // Gestos sem clipe da roupa atual: feitos com as peças paradas
  function substituto(nome) {
    const espera = (ms) => animar(ms, () => {});
    if (nome === 'aceno') {
      const antes = est.pose;
      api.setPose('mao');
      api.setExpressao('feliz');
      return espera(1400).then(() => {
        if (!est.destruido && est.pose === 'mao' && antes !== 'mao') api.setPose(antes);
        return false;
      });
    }
    if (nome === 'pensando') {
      api.setExpressao('pensando');
      est.olharTempAte = est.relogio + 1500;
      return espera(1500).then(() => false);
    }
    if (nome === 'surpresa') {
      api.setExpressao('surpresa');
      return (reduzMovimento ? espera(TEMPOS.fadeReduzido) : pular()).then(() => false);
    }
    if (nome === 'aponta') {
      api.setPose('apontando');
      return Promise.resolve(false);
    }
    if (nome === 'da_a_palavra') return (est.saida ? Promise.resolve() : api.sair('aluno', { duracao: 2500 })).then(() => false);
    const parecido = { explica_com_as_maos: ['explicando', null], escreve_no_ar: ['apontando', null], concorda: [null, 'feliz'], discorda: [null, 'preocupada'], risada: [null, 'rindo'], ideia: ['mao', 'sacada'] }[nome];
    if (parecido) {
      if (parecido[0]) api.setPose(parecido[0]);
      if (parecido[1]) api.setExpressao(parecido[1]);
      return espera(1200).then(() => false);
    }
    if (nome === 'giro') {
      if (reduzMovimento || est.trocando) return Promise.resolve(false);
      estrelinhas(8, 'corpo');
      return animar(TEMPOS.trocaRoupa, (p) => (giro.scale.x = Math.cos(p * Math.PI * 2)), curvas.suave).then(() => {
        giro.scale.x = 1;
        return false;
      });
    }
    return Promise.resolve(false);
  }

  // ---------- API pública ----------
  const api = {
    async setVariante(id) {
      if (!man.variantes[id]) return avisar('variante desconhecida: ' + id);
      await garantirVariante(id);
      if (est.destruido) return;
      est.variante = id;
      encaixar();
      corpo.mostrar(chaveCorpo(id, est.pose), 0);
      preCarregarClipes(id);
    },

    trocarRoupa(id) {
      if (!man.variantes[id]) {
        avisar('variante desconhecida: ' + id);
        return Promise.resolve();
      }
      if (est.trocando) return est.trocando;
      est.trocando = (async () => {
        await garantirVariante(id);
        if (est.clipe?.fim) await est.clipe.fim; // não troca de roupa no meio de um clipe
        preCarregarClipes(id);
        if (est.destruido) return;
        if (reduzMovimento) {
          est.variante = id;
          encaixar();
          corpo.mostrar(chaveCorpo(id, est.pose), TEMPOS.fadeReduzido, curvas.linear);
          estrelinhas(4, 'corpo');
          await animar(TEMPOS.fadeReduzido, () => {});
          return;
        }
        // giro: escala X faz cos(2πp); troca o corpo quando ela está de lado (p = 0,25)
        estrelinhas(12, 'corpo');
        let trocou = false;
        await animar(
          TEMPOS.trocaRoupa,
          (p) => {
            giro.scale.x = Math.cos(p * Math.PI * 2);
            if (!trocou && p >= 0.25) {
              trocou = true;
              est.variante = id;
              encaixar();
              corpo.mostrar(chaveCorpo(id, est.pose), 0);
            }
          },
          curvas.suave,
        );
        giro.scale.x = 1;
        estrelinhas(8, 'rosto');
      })().finally(() => {
        est.trocando = null;
      });
      return est.trocando;
    },

    setPose(nome) {
      if (!NOMES.poses.includes(nome) && !man.variantes[est.variante]?.poses[nome]) return avisar('pose desconhecida: ' + nome);
      const k = chaveCorpo(est.variante, nome);
      est.pose = nome;
      if (reduzMovimento) corpo.mostrar(k, TEMPOS.fadeReduzido, curvas.linear);
      else corpo.mostrar(k, TEMPOS.dissolvePose, curvas.saiSuave);
      // ao apontar ela se inclina para dentro do palco e volta sozinha
      if (nome === 'apontando') {
        if (!est.saida && est.enc && !reduzMovimento && est.larg >= SAIDA.larguraMin) api.sair('palco', { duracao: SAIDA.apontar, auto: true });
      } else if (est.saida?.auto) api.voltar();
      if (nome === 'apontando') est.olharTempAte = est.relogio + aleat(TEMPOS.olharApontaMin, TEMPOS.olharApontaMax);
    },

    // extra: sai da caixinha. alvo: 'palco' (um passo para dentro), 'aluno' (chega perto da câmera),
    // {x, y} em px da janela, um elemento ou um DOMRect (o dedo para ao lado). Resolve quando ela chega.
    // opções: duracao (ms até voltar sozinha; sem ela, fica até voltar()), ms (tempo da ida),
    // livre (deixa passar do meio da tela).
    sair(alvo = 'palco', opcoes = {}) {
      if (!est.enc || est.destruido) return Promise.resolve(false); // só no enquadramento 'busto'
      const d = destino(alvo, opcoes);
      if (!Object.values(d).every(Number.isFinite)) {
        avisar('alvo de sair desconhecido');
        return Promise.resolve(false);
      }
      est.saida = { alvo, opcoes, auto: !!opcoes.auto, antes: est.saida?.antes || null };
      est.voltarEm = opcoes.duracao > 0 ? est.relogio + opcoes.duracao : null;
      return mover(d, opcoes.ms || SAIDA.ida).then(() => true);
    },

    // extra: volta para a caixinha (e para a pose de antes, se foi apontarPara que mudou)
    voltar({ ms = SAIDA.volta } = {}) {
      est.voltarEm = null;
      if (!est.saida) return Promise.resolve(false);
      const { antes } = est.saida;
      est.saida = null;
      if (antes) {
        if (est.pose === 'apontando') api.setPose(antes.pose);
        api.olhar(antes.olhar);
      }
      return mover({ dx: 0, dy: 0, giro: 0, zoom: 1 }, ms).then(() => true);
    },

    // extra: vai até o alvo com o dedo ao lado dele e olha para lá
    apontarPara(alvo, opcoes = {}) {
      if (!est.enc || est.destruido) return Promise.resolve(false);
      const antes = est.saida?.antes || { pose: est.pose === 'apontando' ? 'explicando' : est.pose, olhar: est.olharAlvo };
      const chegou = api.sair(alvo, { ...opcoes, auto: false });
      if (!est.saida) return chegou;
      est.saida.antes = antes;
      api.setPose('apontando');
      api.olhar('palco');
      return chegou;
    },

    // extra: festa curta por um acerto. Dá um passo para o palco, dois pulinhos, estrelinhas, e volta
    // opções: passo (padrão true): dá um passo para fora da caixinha antes
    comemorar({ passo: darPasso = true } = {}) {
      const antes = est.expressao;
      api.setExpressao('feliz');
      estrelinhas(12, 'corpo');
      if (clipeDe('comemora') && !est.clipe) {
        // com clipe: um passo para o palco, o clipe inteiro, e volta
        const ida = est.enc && darPasso ? api.sair('palco') : Promise.resolve(false);
        const passo = darPasso ? est.saida : null;
        return ida
          .then(() => tocarClipe('comemora'))
          .then((tocou) => (tocou || reduzMovimento ? tocou : pular().then(() => pular()).then(() => false)))
          .then((tocou) => {
            if (est.destruido) return false;
            if (passo && est.saida === passo) api.voltar();
            if (est.expressao === 'feliz' && antes !== 'feliz') api.setExpressao(antes);
            return tocou;
          });
      }
      const chegou = est.enc ? api.sair('palco', { duracao: SAIDA.comemorar }) : Promise.resolve(false);
      if (!reduzMovimento) chegou.then(() => pular()).then(() => pular());
      animar(SAIDA.comemorar, () => {}).then(() => {
        if (!est.destruido && est.expressao === 'feliz' && antes !== 'feliz') api.setExpressao(antes);
      });
      return chegou.then(() => false); // false: não tocou clipe
    },

    // extra: gesto com clipe animado quando a roupa atual tem um (clipes.json), senão o substituto parado.
    // nome: comemora | aceno | pensando | surpresa | aponta | da_a_palavra | giro. Resolve true se tocou o clipe.
    // Durante o clipe (3 s) a boca não acompanha o áudio: no roteiro, ponha a tag numa pausa ou palavra curta.
    gesto(nome) {
      if (!GESTOS_CLIPE.includes(nome)) {
        avisar('gesto desconhecido: ' + nome);
        return Promise.resolve(false);
      }
      if (nome === 'comemora') return api.comemorar();
      if (clipeDe(nome) && !est.clipe) {
        const p = tocarClipe(nome).then((tocou) => tocou || substituto(nome));
        return p;
      }
      return substituto(nome);
    },

    // extra: a roupa atual tem clipe deste gesto?
    temClipe(nome) {
      return !!clipeDe(nome);
    },

    setExpressao(nome) {
      if (!man.expressoes[nome]) return avisar('expressão desconhecida: ' + nome);
      est.expressao = nome;
    },

    conectarAudio(analyserNode) {
      if (!analyserNode) return;
      try {
        analyserNode.fftSize = BOCA.fftSize;
      } catch {
        /* nó compartilhado com outro tamanho: segue com o dele */
      }
      analisador = analyserNode;
      bufTempo = new Float32Array(analyserNode.fftSize);
      bufFreq = new Uint8Array(analyserNode.frequencyBinCount);
    },

    desconectarAudio() {
      analisador = null;
      bufTempo = bufFreq = null;
      est.cent = null;
    },

    falarInicio() {
      est.falando = true;
      est.fimFalaEm = null;
      est.cicloBoca = 0;
      if (reduzMovimento) return;
      pular();
    },

    falarFim() {
      est.falando = false;
      est.fimFalaEm = est.relogio + TEMPOS.voltaNeutro;
    },

    agendarTags(tags, audioCtx, t0) {
      if (audioCtx) ctxTags = audioCtx;
      const inicio = typeof t0 === 'number' ? t0 : ctxTags ? ctxTags.currentTime : performance.now() / 1000;
      agendador.agendar(tags, inicio);
    },

    // extra (fora do contrato): limpa a fila ao pausar/pular cena, e os pulsos de extras
    // (blush/gota de efeito) que uma tag já disparou; a expressão atual fica.
    cancelarTags() {
      agendador.cancelar();
      est.extrasTemp.clear();
    },

    // extra (fora do contrato): 'corpo' (padrão) ou 'busto'; ver o topo do arquivo
    enquadrar(modo = 'corpo') {
      if (!MODOS.includes(modo)) {
        avisar('enquadramento desconhecido: ' + modo);
        return est.enquadramento;
      }
      est.enquadramento = modo;
      if (!est.destruido) aplicarTamanho(est.larg, est.alt);
      return modo;
    },

    olhar(alvo) {
      if (alvo !== 'aluno' && alvo !== 'palco') return avisar('alvo de olhar desconhecido: ' + alvo);
      est.olharAlvo = alvo;
      if (alvo === 'aluno') est.olharTempAte = 0;
    },

    efeito(nome) {
      if (nome === 'estrelinhas') estrelinhas(10, 'rosto');
      else if (nome === 'blush') pulsoExtra('blush', 1600);
      else if (nome === 'glitch') glitch();
      else if (nome === 'gota') {
        pulsoExtra('gota', 1400);
        const it = camadas.extras.obter(chaveRosto('extras', 'gota'));
        if (it && !reduzMovimento) {
          const desce = ancora.r * 0.12;
          animar(1400, (p) => (it.obj.position.y = it.baseY + desce * p), curvas.saiSuave, () => (it.obj.position.y = it.baseY));
        }
      } else avisar('efeito desconhecido: ' + nome);
    },

    tamanho(w, h) {
      est.tamanhoManual = true;
      aplicarTamanho(w, h);
    },

    // extra (fora do contrato): para depuração e teste
    estado() {
      return {
        variante: est.variante,
        pose: est.pose,
        expressao: est.expressao,
        enquadramento: est.enquadramento,
        escala: Number(est.escala.toFixed(4)),
        fora: est.saida ? (typeof est.saida.alvo === 'string' ? est.saida.alvo : 'alvo') : null,
        // caixa em px do canvas que cobre todas as poses, no lugar de agora (null no modo 'corpo')
        caixa: est.enc ? caixaNaTela(est.enc, est.limites, est.fora) : null,
        canvas: { w: est.larg, h: est.alt },
        boca: est.boca,
        olhos: mostrados.olhos,
        nivel: Number(est.nivel.toFixed(3)),
        falando: est.falando,
        fps: app.ticker ? Math.round(app.ticker.FPS) : 0,
        maxFPS: app.ticker ? app.ticker.maxFPS : 0,
        destruido: est.destruido,
        variantes: Object.keys(man.variantes),
        expressoes: Object.keys(man.expressoes),
        tagsPendentes: agendador.pendentes,
        clipe: est.clipe ? est.clipe.gesto : null,
        clipeVisivel: !!est.clipe?.visivel,
        ultimoClipe: est.ultimoClipe || null,
        // caixa em px do canvas que o clipe inteiro pode ocupar, já com o desvio (null sem clipe)
        caixaClipe: est.clipe?.alc ? (() => {
          const k = caixaDoClipe(est.clipe.alc), a = est.ajusteClipe;
          return { x0: k.x0 + a.dx, x1: k.x1 + a.dx, y0: k.y0 + a.dy, y1: k.y1 + a.dy };
        })() : null,
        ajusteClipe: { dx: Math.round(est.ajusteClipe.dx), dy: Math.round(est.ajusteClipe.dy) },
        clipes: GESTOS_CLIPE.filter((g) => !!clipeDe(g)),
        desenhados: {
          corpo: !(reaisPoses[est.variante]?.size),
          olhos: !reais.olhos.size,
          sobrancelhas: !reais.sobrancelhas.size,
          bocas: !reais.bocas.size,
        },
        avisos: avisos.slice(-20),
      };
    },

    destruir() {
      if (est.destruido) return;
      est.destruido = true;
      observador?.disconnect();
      app.ticker.remove(quadro);
      agendador.cancelar();
      analisador = null;
      tweens.length = 0;
      for (const p of videos.values())
        p.then((r) => {
          if (!r) return;
          r.video.pause();
          r.video.removeAttribute('src');
          r.video.load();
          r.tex.destroy(true);
        });
      app.destroy({ removeView: true }, { children: true, texture: false, textureSource: false });
      for (const p of cacheTex.values()) p.then((t) => t?.destroy(true));
      texEstrela.destroy(true);
    },
  };

  // estado inicial e entrada estilo DDLC (zoom 0,95->1, alpha 0->1, cai de -20 px em 250 ms)
  corpo.mostrar(chaveCorpo(est.variante, est.pose), 0);
  atualizarRosto();
  atualizarBoca(0, false);
  raiz.alpha = 0;
  if (reduzMovimento) {
    animar(TEMPOS.fadeReduzido, (p) => (raiz.alpha = p));
  } else {
    animar(
      TEMPOS.dissolvePose,
      (p) => {
        raiz.alpha = p;
        est.zoom = 0.95 + 0.05 * p;
        est.hopY = -est.hop * (1 - p);
      },
      curvas.saiSuave,
    );
  }
  app.ticker.add(quadro);
  preCarregarClipes(est.variante);
  return api;
}
