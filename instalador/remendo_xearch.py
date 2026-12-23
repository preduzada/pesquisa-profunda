"""A leitura de um post do X pelo endereço antigo passou a ser recusada em dez/2026. Este remendo faz o xearch (MIT,
versão fixada pelo instalador) cair no FxTwitter, que ele já usa para textos longos. Só mexe na cópia instalada por nós."""
from pathlib import Path

CORPO = '''

def _fx_to_syndication(fx):
    """Converte o JSON do FxTwitter no formato da syndication (remendo do instalador do /estudo)."""
    a = fx.get("author") or {}
    texto = fx.get("text") or ""
    out = {
        "id_str": str(fx.get("id") or ""), "text": texto, "display_text_range": [0, len(texto)],
        "created_at": fx.get("created_at") or "", "lang": fx.get("lang") or "",
        "favorite_count": fx.get("likes") or 0, "conversation_count": fx.get("replies") or 0, "retweet_count": fx.get("retweets") or 0,
        "user": {"screen_name": a.get("screen_name") or "", "name": a.get("name") or "", "profile_image_url_https": a.get("avatar_url") or ""},
        "entities": {"urls": []}, "_source": "fxtwitter",
    }
    q = fx.get("quote")
    if isinstance(q, dict) and q.get("id"):
        out["quoted_tweet"] = _fx_to_syndication(q)
    return out
'''


def aplicar(pasta_tools):
    alvos = list(Path(pasta_tools).glob("xearch-mcp/**/xearch_mcp/syndication.py"))
    if not alvos:
        return "xearch não encontrado"
    p = alvos[0]
    t = p.read_text(encoding="utf-8")
    if "_fx_to_syndication" in t:
        return "já remendado"
    # o ponto certo é o `raise` final do except que busca o tweet, logo antes da conferência do id_str
    marca = '        raise\n\n    if not isinstance(data, dict) or not data.get("id_str"):'
    if t.count(marca) != 1:
        return "versão diferente da esperada: sem remendo"
    t = t.replace(marca, '        fx = await fetch_fx_tweet(tweet_id)\n        if fx:\n            data = _fx_to_syndication(fx)\n'
                         '            rt.tweets.set(f"tweet:{tweet_id}", data)\n            return data\n' + marca)
    p.write_text(t + CORPO, encoding="utf-8", newline="\n")
    return "remendado"
