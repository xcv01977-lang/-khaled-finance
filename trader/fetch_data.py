"""ينزّل شموع ٤ ساعات من أرشيف Binance العام (بدون مفاتيح)."""
import csv, io, sys, urllib.error, urllib.request, zipfile
from datetime import date
from pathlib import Path

BASE = "https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/spot/monthly/klines"
DATA = Path(__file__).parent / "data"
START, END = (2019, 1), (2026, 11)  # ثابتة عشان النتيجة تتكرر


def months():
    y, m = START
    while (y, m) <= END:
        yield date(y, m, 1)
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)


def fetch(symbol):
    rows = []
    for d in months():
        name = f"{symbol}-4h-{d:%Y-%m}.zip"
        with urllib.request.urlopen(f"{BASE}/{symbol}/4h/{name}", timeout=60) as r:
            z = zipfile.ZipFile(io.BytesIO(r.read()))
        for line in z.read(z.namelist()[0]).decode().splitlines():
            p = line.split(",")
            if not p[0].isdigit():
                continue
            t = int(p[0])
            if t > 10**14:  # ملفات ٢٠٢٥ وما بعد بالمايكروثانية
                t //= 1000
            rows.append([t, *p[1:6]])
    DATA.mkdir(exist_ok=True)
    with open(DATA / f"{symbol}.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["time_ms", "open", "high", "low", "close", "volume"])
        w.writerows(rows)
    print(symbol, len(rows), "شمعة")


if __name__ == "__main__":
    for s in sys.argv[1:] or ["ETHUSDT", "BTCUSDT"]:
        fetch(s)
