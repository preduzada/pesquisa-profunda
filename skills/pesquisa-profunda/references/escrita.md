# Escrita: perfil do usuário + remoção de padrões de IA

Dois textos saem desta skill, cada um com uma regra:

| Texto | Leitor | Regra |
|---|---|---|
| Relatório, resposta e perguntas no chat | o usuário | Perfil de escrita do usuário + catálogo anti-IA (este arquivo) |
| Ficha da base (`base-pesquisa/fichas/`) | qualquer IA ou pessoa, depois | ASD-STE100 (`base-e-ste.md`), sem perfil |

## 1. Montar o perfil (primeiro uso, ou se o perfil tiver mais de 90 dias)

O perfil vem do próprio projeto onde a skill foi instalada, nunca de outro usuário.

1. **Antes de ler, peça OK.** Rode `python scripts/perfil_escrita.py --listar --projeto "<pasta do projeto>"` (não lê o conteúdo; só mostra quais chats e arquivos seriam lidos, com o nome de usuário do sistema escondido). Mostre a lista ao usuário e espere o OK. Depois rode `python scripts/perfil_escrita.py --projeto "<pasta do projeto>"`. Ele lê, só nesta máquina:
   - mensagens que o usuário digitou nos chats deste projeto (`~/.claude/projects/<projeto>/*.jsonl`);
   - `CLAUDE.md` do projeto e do usuário, `MEMORY.md` e arquivos de memória;
   - arquivos `.md` e `.txt` do projeto escritos para pessoas (README, notas).
   Em projeto dentro de um worktree do git, ele lê também os chats do repositório principal. Ele imprime medidas (tamanho de frase, maiúscula no início, pontuação, emoji, risada, abreviações, gíria, termos em inglês) e até 25 amostras curtas. E-mail, telefone e URL saem mascarados; mensagens e linhas com cara de senha, chave ou cookie, ou sobre saúde, dinheiro e família, são descartadas. A saída entra na conversa com o modelo, como qualquer texto do chat.
2. Leia a saída. Procure também, na memória e no CLAUDE.md, pedidos explícitos sobre escrita ("seja direto", "sem jargão", "explique como para leigo", "sem travessão").
3. Escreva `.pesquisa-profunda/perfil-escrita.md` com, no máximo, 25 linhas:
   - **Pedidos explícitos** (citados, com o arquivo de origem). Eles mandam sobre qualquer medida.
   - **Nível**: leigo, intermediário ou técnico, com a evidência.
   - **Tom**: formal, neutro ou informal, com a evidência.
   - **Forma**: frase curta ou longa, lista ou prosa, tabela sim ou não.
   - **Língua**: português do Brasil, outra, ou mistura; termos em inglês que o usuário usa sem traduzir.
   - **Evitar**: o que o usuário reclamou ou corrigiu.
   - **Confiança**: alta (mais de 50 mensagens), média (10 a 50) ou baixa (menos de 10 ou só arquivos).
4. Copie só o estilo. Fatos pessoais, nomes, saúde, dinheiro e intimidade ficam fora do perfil.
5. Mostre ao usuário o perfil em 3 linhas e diga que ele pode corrigir a qualquer hora ("escreva mais técnico", "mais curto").
6. Sem material (projeto novo, menos de 10 mensagens): use o padrão da seção 2 e marque confiança baixa. Refaça o perfil quando houver 30 mensagens ou mais.

**Pronto quando:** `perfil-escrita.md` existe, cada linha tem evidência ou está marcada como padrão, e nenhum dado pessoal entrou.

## 2. Padrão sem perfil

Português do Brasil simples e direto. Frases curtas. Termo técnico em inglês só quando é o nome da coisa, com explicação curta no primeiro uso. Tabela só para dado tabular. Resposta primeiro, detalhe depois.

## 3. Escrever o relatório

1. Liste o que não muda: fatos, números, datas, nomes, graus de confiança, fontes. A escrita nunca altera um fato nem o grau dele.
2. Escreva já no perfil, em vez de gerar texto polido e limpar depois.
3. Corte a moldura. Diga a coisa concreta. Sem ritmo e ponto de vista, o texto continua sem vida: use a voz do perfil, sem inventar opinião.
4. Mantenha a força de uma crítica ou de um alerta.
5. Não altere citação literal, lei ou número.
6. Consulte `catalogo-ptbr.md` (texto em português) ou `catalogo-en.md` (texto em inglês). Em texto longo ou dúvida sobre um padrão, abra `catalogo-detalhado.md`.

## 4. Conferir

Grave o relatório em arquivo e rode:

```bash
python scripts/conferir.py --arquivo <relatorio.md> --perfil .pesquisa-profunda/perfil-escrita.md
```

Corrija cada aviso ou justifique a exceção. Depois responda: "todos os fatos da lista seguem iguais?" e "o que ainda denuncia IA neste texto?". Corrija o que aparecer.

**Pronto quando:** o script sai com `OK`, ou cada aviso restante tem justificativa, e os fatos conferem.

## 5. O que nunca afirmar

Nunca diga que o texto "passa em detector" ou "parece humano". Afirme só que padrões do catálogo saíram.
