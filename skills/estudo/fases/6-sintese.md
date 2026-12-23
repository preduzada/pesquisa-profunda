# Fase 6: Síntese e relatório

**Filtro de evidência:** só entra como achado o que tem status `verified`, `supported` ou `single-source` (este último marcado como fonte única). `unverified` e `contested` vão para Divergências ou Não resolvido. `refuted` só aparece se a pessoa acreditava nela. Jogar tudo na síntese piora o relatório.

Estrutura do `report.md` (Relâmpago = 1 e 2), títulos exatamente assim (o `gate.py` confere):

1. `## Resposta em 60 segundos`: conclusão, confiança, data dos dados.
2. `## Achados`: afirmação, **grau A–E**, fontes `[S###]` e o id da afirmação `(C###)` para rastrear, quem concorda e quem discorda (lentes).
3. `## O escondido, raro e novo`: e por que é crível ou não.
4. `## Divergências e incertezas`
5. `## Não resolvido`: conflito entre fontes, dado ausente, o que impediu (paywall, bloqueio, cota, idioma), onde procurar depois, **ângulos que falharam** (nada some em silêncio), lente que ficou sem fonte.
6. `## Fontes`: tier, tipo, data, origem; fontes alternativas a acompanhar.
7. `## Método`: modo, agentes (modelo/esforço), conectores usados e falhos, orçamento gasto, `AS_OF`, contagem da auditoria por veredito, alertas de injeção, **premissas** do brief para a pessoa corrigir.

O portão recusa, fora de Divergências, Não resolvido, Fontes e Método, citação `[S###]` de fonte que só sustenta afirmação não verificada, contestada ou refutada.

Regras: separe fato, inferência e opinião; sem fonte, "dados insuficientes"; números e citações literais só de trecho conferido (`verificado_codigo`); português do Brasil, prosa objetiva. Se a pessoa deu contexto (projeto, objetivo), feche os Achados com "o que muda para você".

Depois: `python scripts/relatorio_html.py --estudo E` gera `relatorio.html` (mesmo visual em todo estudo). Ofereça abrir.

**Pronto quando:** todo item do relatório aponta para `[S###]` ou está marcado inferência/opinião, e o HTML foi gerado.
