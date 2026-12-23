// Detector de "aham/entendi" (adaptado à aula).
// Depois de uma pergunta de checagem da S✰phia, "entendi/sim/beleza" valem como resposta; antes disso são só backchannel.
'use strict';
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
const SONS = new Set(['m', 'mm', 'mmm', 'hm', 'hmm', 'hmmm', 'hum', 'humm', 'uhum', 'uhm', 'uh', 'ahn', 'ahan', 'aham', 'ahm', 'mhm', 'mmhmm', 'ah', 'oh', 'eh', 'ue', 'uai',
  'hmhm', 'mm hmm', 'mm hm', 'mmhm', 'uh hum', 'u hum', 'a ham', 'uh huh', 'uhhuh', 'huh', 'hm hm', 'hum hum']);
const CONFIRMA = new Set(['ok', 'okay', 'ta', 'tah', 'certo', 'beleza', 'blz', 'entendi', 'sim', 'claro', 'isso', 'isso mesmo', 'valeu', 'show', 'fechou',
  'ta bom', 'ta certo', 'ta ok', 'ah ta', 'saquei', 'faz sentido', 'agora sim', 'agora foi', 'pode seguir', 'pode continuar', 'bora']);
const NEGA = /\b(nao|ainda nao|hein|repete|de novo|nao entendi|como assim|perdi|confuso|travei)\b/;

// true se o texto é só "mm-hmm" (nada para responder)
function ehBackchannel(texto, { perguntou = false } = {}) {
  const t = norm(texto);
  if (!t) return true;
  if (SONS.has(t)) return true;
  const ps = t.split(' ');
  if (ps.length <= 3 && ps.every((p) => SONS.has(p))) return true;
  if (!perguntou && (CONFIRMA.has(t) || (ps.length <= 3 && ps.every((p) => CONFIRMA.has(p) || SONS.has(p))))) return true;
  return false;
}

// Classificação local de apoio (o modelo decide; isto serve de reserva e de checagem):
// CONFIRMA | NAO_ENTENDEU | NOVA_DUVIDA | AMBIGUA
function classificarResposta(texto) {
  const t = norm(texto);
  if (!t) return 'AMBIGUA';
  if (/\?/.test(String(texto)) || /\b(e se|por que|porque|como|qual|quando|onde|mas e|e o|e a)\b/.test(t) && t.split(' ').length > 3) return 'NOVA_DUVIDA';
  if (NEGA.test(t)) return 'NAO_ENTENDEU';
  if (SONS.has(t) || t === 'aham' || t === 'uhum') return 'AMBIGUA';
  const ps = t.split(' ');
  if (CONFIRMA.has(t) || (ps.length <= 4 && ps.every((p) => CONFIRMA.has(p) || SONS.has(p)))) return 'CONFIRMA';
  return t.split(' ').length > 3 ? 'NOVA_DUVIDA' : 'AMBIGUA';
}

module.exports = { ehBackchannel, classificarResposta, norm };
