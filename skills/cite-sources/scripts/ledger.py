#!/usr/bin/env python3
"""Source ledger: stable [n] ids, word-for-word quotes, and a draft check.

  ledger.py add URL [--title T]          -> prints [n] (same URL, same n)
  ledger.py quote N --text "..." --from page.txt   (rejected unless verbatim)
  ledger.py list
  ledger.py render [--quotes] [--cited-in draft.md]
  ledger.py verify draft.md [--quotes]   (exit 1 on any problem)

Ledger file: ./ledger.json, or --ledger PATH. Python stdlib only.
"""
import argparse, json, os, re, sys
from urllib.parse import urlsplit, urlunsplit

def norm_url(u):
    p = urlsplit(u.strip())
    q = "&".join(x for x in p.query.split("&") if x and not x.startswith(("utm_", "ref=", "s=")))
    return urlunsplit((p.scheme.lower(), p.netloc.lower().removeprefix("www."), p.path.rstrip("/"), q, ""))

def norm_text(t):
    t = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", t)  # markdown links -> their text
    t = re.sub(r"[*_`>#]", "", t)
    t = t.replace("’", "'").replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", t).strip().lower()

def load(path):
    return json.load(open(path)) if os.path.exists(path) else {"sources": []}

def save(path, led):
    json.dump(led, open(path, "w"), indent=1, ensure_ascii=False)

def cited_ids(text):
    body = text.split("\n## Sources")[0]
    return sorted({int(n) for n in re.findall(r"\[(\d+)\]", body)})

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ledger", default=os.environ.get("LEDGER", "ledger.json"))
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("add"); a.add_argument("urls", nargs="+"); a.add_argument("--title", default="")
    q = sub.add_parser("quote"); q.add_argument("id", type=int); q.add_argument("--text", required=True); q.add_argument("--from", dest="src", required=True)
    sub.add_parser("list")
    r = sub.add_parser("render"); r.add_argument("--quotes", action="store_true"); r.add_argument("--cited-in")
    v = sub.add_parser("verify"); v.add_argument("draft"); v.add_argument("--quotes", action="store_true")
    o = ap.parse_args()
    led = load(o.ledger); src = led["sources"]

    if o.cmd == "add":
        for u in o.urls:
            key = norm_url(u)
            hit = next((s for s in src if s["key"] == key), None)
            if not hit:
                hit = {"id": len(src) + 1, "key": key, "url": u.strip(), "title": o.title, "quotes": []}
                src.append(hit)
            elif o.title and not hit["title"]:
                hit["title"] = o.title
            print(f"[{hit['id']}] {hit['url']}")
        save(o.ledger, led)
    elif o.cmd == "quote":
        s = next((s for s in src if s["id"] == o.id), None)
        if not s: sys.exit(f"no source [{o.id}]")
        if norm_text(o.text) not in norm_text(open(o.src, encoding="utf-8", errors="ignore").read()):
            sys.exit(f"rejected: quote is not word for word in {o.src}. Copy it from the page, don't retype it.")
        if o.text not in s["quotes"]: s["quotes"].append(o.text)
        save(o.ledger, led); print(f"[{o.id}] quote saved ({len(s['quotes'])})")
    elif o.cmd == "list":
        for s in src: print(f"[{s['id']}] {s['title'] or '-'} | {s['url']} | {len(s['quotes'])} quote(s)")
    elif o.cmd == "render":
        keep = set(cited_ids(open(o.cited_in).read())) if o.cited_in else None
        print("## Sources\n")
        for s in src:
            if keep is not None and s["id"] not in keep: continue
            print(f"{s['id']}. [{s['title'] or s['url']}]({s['url']})")
            if o.quotes:
                for t in s["quotes"]: print(f'   > "{t}"')
    elif o.cmd == "verify":
        text = open(o.draft, encoding="utf-8").read(); ids = cited_ids(text); bad = 0
        known = {s["id"]: s for s in src}
        for n in ids:
            if n not in known: print(f"error: [{n}] is cited but not in the ledger"); bad += 1
            elif o.quotes and not known[n]["quotes"]: print(f"error: [{n}] is cited but has no saved quote"); bad += 1
        for s in src:
            if s["id"] not in ids: print(f"note: [{s['id']}] was collected but never cited")
        body = text.split("\n## Sources")[0]
        prose = re.sub(r"^(#|\|).*$", "", re.sub(r"```.*?```", "", body, flags=re.S), flags=re.M)
        sents = [x for x in re.split(r"(?<=[.!?\]])\s+", prose) if len(x.split()) >= 4]
        marked = [x for x in sents if re.search(r"\[(\d+|unverified)\]", x)]
        print(f"stats: {len(ids)} sources cited, {len(marked)}/{len(sents)} sentences carry a source or [unverified]")
        sys.exit(1 if bad else 0)

if __name__ == "__main__":
    main()
