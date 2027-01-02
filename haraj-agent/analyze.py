"""تحليل إعلانات حراج: السوم، آخر سعر، والجديد. يشتغل على بيانات جاهزة بدون اتصال."""
import re

DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩٬", "0123456789,")
NUM = r"(\d+(?:,\d{3})*(?:\.\d+)?)\s*(الف|ألف|آلاف|الاف|k)?"
PATTERNS = {
    "som": rf"(?:سوم[يها]*|مسيومه?|وصلت?|سيمت)\s*(?:ب|على|:)?\s*{NUM}",
    "last": rf"(?:[اآ]خر\s*(?:سعر|حد|شي)|الحد|نهائي)\s*(?:ب|:)?\s*{NUM}",
    "asking": rf"(?:السعر|المطلوب|للبيع\s*ب)\s*(?:ب|:)?\s*{NUM}",
}


def amount(number, unit):
    value = float(number.replace(",", ""))
    return int(value * 1000) if unit else int(value)


def prices(text):
    text = (text or "").translate(DIGITS)
    return {kind: [amount(*m) for m in re.findall(p, text, re.I)] for kind, p in PATTERNS.items()}


def summarize(ad):
    """ad: {id, title, body, price, comments: [str]}"""
    found = {k: [] for k in PATTERNS}
    for text in [ad.get("title"), ad.get("body"), *ad.get("comments", [])]:
        for kind, values in prices(text).items():
            found[kind] += values
    return {
        "id": ad["id"],
        "title": ad.get("title", ""),
        "asking": ad.get("price") or (found["asking"] or [None])[-1],
        "highest_som": max(found["som"], default=None),
        "last_price": (found["last"] or [None])[-1],
        "comments": len(ad.get("comments", [])),
    }


def changes(previous, ads):
    """previous: {id: summary} من آخر تشغيل. يرجع (الحالي، الإشعارات)."""
    current, notes = dict(previous), []
    for ad in ads:
        s = summarize(ad)
        key = str(s["id"])
        old = previous.get(key)
        if old is None:
            notes.append(("new", s))
        elif any(old.get(k) != s[k] for k in ("asking", "highest_som", "last_price", "comments")):
            notes.append(("updated", s))
        current[key] = s
    return current, notes
