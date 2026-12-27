"""اختبار على الماضي. ما فيه تعديل للإعدادات: القاعدة ثابتة من البداية."""
import csv
from datetime import datetime, timezone
from pathlib import Path

from strategy import STOP_ATR, TARGET_R, signals

DATA = Path(__file__).parent / "data"
START_BALANCE, RISK = 10_000.0, 0.005
FEE, SLIP = 0.001, 0.0005  # ٠٫١٪ رسوم و٠٫٠٥٪ انزلاق لكل جهة


def load(symbol):
    with open(DATA / f"{symbol}.csv") as f:
        return [{k: float(v) for k, v in r.items()} for r in csv.DictReader(f)]


def run(candles, sig, start, end, fee=FEE, slip=SLIP):
    """التنفيذ على افتتاح الشمعة اللي بعد الإشارة."""
    cash, qty, stop, target, cost = START_BALANCE, 0.0, 0.0, 0.0, 0.0
    trades, peak, max_dd = [], START_BALANCE, 0.0

    def sell(price):
        nonlocal cash, qty
        got = qty * price * (1 - slip) * (1 - fee)
        cash += got
        trades.append(got - cost)
        qty = 0.0

    for i in range(max(start, 1), end):
        x, (enter, leave, atr) = candles[i], sig[i - 1]
        if qty and leave:
            sell(x["open"])
        elif not qty and enter and atr > 0:
            price = x["open"] * (1 + slip)
            dist = STOP_ATR * atr
            qty = min(cash * RISK / dist, cash / (price * (1 + fee)))  # بدون رافعة
            cost = qty * price * (1 + fee)
            cash -= cost
            stop, target = price - dist, price + TARGET_R * dist
        if qty:
            # لو الوقف والهدف في نفس الشمعة نفترض الأسوأ: الوقف
            if x["low"] <= stop:
                sell(min(x["open"], stop))
            elif x["high"] >= target:
                sell(max(x["open"], target))
        equity = cash + qty * x["close"]
        peak = max(peak, equity)
        max_dd = max(max_dd, 1 - equity / peak)
    if qty:
        sell(candles[end - 1]["close"])

    wins = [t for t in trades if t > 0]
    return {
        "ret": cash / START_BALANCE - 1,
        "dd": max_dd,
        "trades": len(trades),
        "win": len(wins) / len(trades) if trades else 0.0,
    }


def hold(candles, start, end):
    """اشترِ واحتفظ بكل الرصيد، بنفس الرسوم."""
    buy = candles[start]["open"] * (1 + SLIP) * (1 + FEE)
    peak, dd = buy, 0.0
    for x in candles[start:end]:
        peak = max(peak, x["close"])
        dd = max(dd, 1 - x["close"] / peak)
    return {"ret": candles[end - 1]["close"] * (1 - SLIP) * (1 - FEE) / buy - 1, "dd": dd}


def day(c):
    return datetime.fromtimestamp(c["time_ms"] / 1000, timezone.utc).strftime("%Y-%m-%d")


def main():
    for symbol in ("ETHUSDT", "BTCUSDT"):
        c = load(symbol)
        sig, cut = signals(c), int(len(c) * 0.7)
        print(f"\n== {symbol}: {day(c[0])} إلى {day(c[-1])} ==")
        for name, a, b in (("أول ٧٠٪", 0, cut), ("آخر ٣٠٪", cut, len(c))):
            r, h = run(c, sig, a, b), hold(c, a, b)
            x2 = run(c, sig, a, b, FEE * 2, SLIP * 2)
            print(f"{name} (من {day(c[a])}): العائد {r['ret']:+.1%} | أقصى هبوط {r['dd']:.1%} | "
                  f"صفقات {r['trades']} | ربحانة {r['win']:.0%} | بضعف التكاليف {x2['ret']:+.1%}")
            print(f"   اشترِ واحتفظ: العائد {h['ret']:+.1%} | أقصى هبوط {h['dd']:.1%}")


if __name__ == "__main__":
    main()
