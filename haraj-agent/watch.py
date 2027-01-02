"""راقب حراج حسب أهدافك (goals.json) واعرض الجديد والمتغير.  python3 watch.py [--all]"""
import json
import pathlib
import sys
import time
import urllib.request

from analyze import changes

HERE = pathlib.Path(__file__).parent
URL = "https://graphql.haraj.com.sa/"
SEARCH = "query($q:String!,$p:Int){search(search:$q,page:$p){items{%s} pageInfo{hasNextPage}}}"
TAG = "query($q:String!,$p:Int){posts(tag:$q,page:$p,limit:30){items{%s} pageInfo{hasNextPage}}}"
FIELDS = "id title bodyTEXT price{formattedPrice} URL commentCount city updateDate"
COMMENTS = "query($id:Int!,$p:Int){comments(postId:$id,page:$p){items{body} pageInfo{hasNextPage}}}"


def gql(query, variables):
    req = urllib.request.Request(
        URL, json.dumps({"query": query, "variables": variables}).encode(),
        {"content-type": "application/json", "user-agent": "haraj-watch/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        out = json.load(r)
    time.sleep(1)  # لا نضغط على الموقع
    if out.get("errors"):
        raise RuntimeError(out["errors"][0].get("message", "خطأ من حراج"))
    return out["data"]


def listings(goal):
    query, key, term = (TAG, "posts", goal["tag"]) if "tag" in goal else (SEARCH, "search", goal["search"])
    seen = {}
    for page in range(1, goal.get("pages", 3) + 1):
        items = gql(query % FIELDS, {"q": term, "p": page})[key]["items"]
        fresh = [i for i in items if i["id"] not in seen]
        if not fresh:
            break
        seen.update((i["id"], i) for i in fresh)
    return list(seen.values())


def comments(post_id):
    bodies = []
    for page in range(1, 11):
        data = gql(COMMENTS, {"id": post_id, "p": page})["comments"]
        bodies += [c["body"] for c in data["items"]]
        if not data["pageInfo"]["hasNextPage"]:
            break
    return bodies


def to_ad(item):
    raw = ((item.get("price") or {}).get("formattedPrice") or "").replace(",", "")
    return {
        "id": item["id"], "title": item["title"], "body": item.get("bodyTEXT") or "",
        "price": int(float(raw)) if raw.replace(".", "", 1).isdigit() and float(raw) > 0 else None,
        "comments": comments(item["id"]) if item.get("commentCount") else [],
    }


def show(value):
    return f"{value:,}" if value else "غير مذكور"


def main():
    goals = json.loads((HERE / "goals.json").read_text(encoding="utf-8"))
    state_file = HERE / "state.json"
    state = json.loads(state_file.read_text(encoding="utf-8")) if state_file.exists() else {}
    for goal in goals:
        words = goal.get("contains", [])
        texts = [(i, f"{i['title']} {i.get('bodyTEXT') or ''}") for i in listings(goal)]
        items = [i for i, t in texts
                 if all(w in t for w in words) and not any(w in t for w in goal.get("exclude", []))]
        ads = [to_ad(i) for i in items]
        known = state.get(goal["name"], {})
        state[goal["name"]], notes = changes(known, ads)
        if "--all" in sys.argv:
            notes = [("ad", state[goal["name"]][str(a["id"])]) for a in ads]
        by_id = {i["id"]: (i, a) for i, a in zip(items, ads)}
        print(f"\n## {goal['name']} — فحصت {len(ads)}، المعروض {len(notes)}")
        for kind, s in notes:
            price = s["asking"]
            if goal.get("max_price") and price and price > goal["max_price"]:
                continue
            item, ad = by_id[s["id"]]
            label = {"new": "جديد", "updated": "تغيّر", "ad": "إعلان"}[kind]
            print(f"\n[{label}] {s['title']} ({item.get('city') or '-'})")
            print(f"  السعر: {show(price)} | أعلى سوم: {show(s['highest_som'])} | آخر سعر: {show(s['last_price'])}")
            for body in ad["comments"][-3:]:
                print(f"  - {' '.join(body.split())[:120]}")
            print(f"  https://haraj.com.sa/{item['URL']}")
    state_file.write_text(json.dumps(state, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main()
