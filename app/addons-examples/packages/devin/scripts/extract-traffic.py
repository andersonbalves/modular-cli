#!/usr/bin/env python3
"""Extrai o tráfego ACP de um log do `strace -f -e trace=read,write -s 1048576`.

Cliente -> agente: write(<fd do pipe>, "{jsonrpc...}\n") feito pelo processo pai.
Agente -> cliente: write(1, "{jsonrpc...}\n") feito pelo filho `devin acp`.
Uso: extract-traffic.py <strace.log> <saida.jsonl> [texto-a-mascarar ...]
     extract-traffic.py --rescrub <fixture.jsonl> [texto-a-mascarar ...]   (reaplica a limpeza no lugar)
Substitui $HOME, o cwd, tokens e cada texto extra por marcadores, e apaga o que vem do ambiente de
quem gravou: saídas de hooks, contexto injetado por hooks, comandos de skills locais e mensagens de
status que os citam.
"""
import ast, json, os, re, sys

HOME = os.path.expanduser('~')
CWD = '/home/baratella/w/cli/modular-cli'
RESCRUB = sys.argv[1] == '--rescrub'
EXTRA = sys.argv[3:]
LOCAL = re.compile(r'ai-memory|handoff|andersonbalves', re.I)
SECRET = re.compile(r'(token|authorization|api[_-]?key|secret|bearer)', re.I)


def scrub(v, key=''):
    if isinstance(v, dict):
        return {k: scrub(x, k) for k, x in v.items()}
    if isinstance(v, list):
        return [scrub(x, key) for x in v]
    if isinstance(v, str):
        if SECRET.search(key):
            return '<redacted>'
        v = v.replace(CWD, '<cwd>').replace(HOME, '<home>').replace(os.path.basename(HOME), '<user>')
        for i, t in enumerate(EXTRA):
            v = v.replace(t, f'<texto-{i + 1}>')
        return re.sub(r'(?i)bearer\s+\S+', 'Bearer <redacted>', v)
    return v

def local(v):
    """Removes what the recording machine adds to Devin's traffic: hooks, injected context, local skills."""
    if isinstance(v, list):
        return [local(x) for x in v
                if not (isinstance(x, dict) and LOCAL.search(json.dumps(x.get('name', ''))))]
    if not isinstance(v, dict):
        return v
    v = {k: local(x) for k, x in v.items()}
    meta = v.get('_meta')
    if isinstance(meta, dict) and meta.get('cognition.ai/eventType') == 'hook_execution':
        v['title'] = 'Ran hook: <hook>'
        v['_meta'] = {**meta, 'cognition.ai/hookId': '<hook>', 'cognition.ai/output': '<saída do hook>'}
        if 'cognition.ai/command' in meta:
            v['_meta']['cognition.ai/command'] = '<hook>'
    if 'hookSpecificOutput' in v:
        v['hookSpecificOutput'] = {'additionalContext': '<contexto do hook>'}
    for key in ('message', 'channel', 'description', 'title'):
        if isinstance(v.get(key), str) and LOCAL.search(v[key]):
            v[key] = f'<{key} do ambiente local>'
    return v


def final(v):
    """Last pass: no string may still name the recording account."""
    if isinstance(v, dict):
        return {k: final(x) for k, x in v.items()}
    if isinstance(v, list):
        return [final(x) for x in v]
    return re.sub(r'andersonbalves', '<conta>', v) if isinstance(v, str) else v


if RESCRUB:
    path = sys.argv[2]
    lines = [json.loads(l) for l in open(path) if l.strip()]
    with open(path, 'w') as f:
        for o in lines:
            f.write(json.dumps(final(local(scrub(o))), ensure_ascii=False) + "\n")
    print(len(lines), "mensagens relimpas")
    sys.exit(0)

LINE = re.compile(r'^(\d+)\s+(?:write|read)\((\d+), (".*"), (\d+)(?:\)\s+= \d+| <unfinished \.\.\.>)$')
out = []
seen_c2a = set()
for raw in open(sys.argv[1], errors="replace"):
    m = LINE.match(raw.rstrip("\n"))
    if not m or "jsonrpc" not in m.group(3):
        continue
    tid, fd, lit, n = m.group(1), int(m.group(2)), m.group(3), int(m.group(4))
    if "write(" not in raw.split(",")[0]:
        continue
    try:
        text = bytes(ast.literal_eval("b" + lit)).decode("utf-8", "replace")
    except Exception:
        continue
    for ln in text.splitlines():
        try:
            msg = json.loads(ln)
        except Exception:
            continue
        direction = "agent->client" if fd == 1 else "client->agent"
        key = (direction, ln)
        if direction == "client->agent":
            if key in seen_c2a:
                continue
            seen_c2a.add(key)
        out.append({"dir": direction, "msg": msg})
with open(sys.argv[2], "w") as f:
    for o in out:
        f.write(json.dumps(final(local(scrub(o))), ensure_ascii=False) + "\n")
print(len(out), "mensagens")
