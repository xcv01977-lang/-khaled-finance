"""القاعدة: تقاطع EMA20 فوق EMA50 مع حجم تداول عالي. شراء فقط."""
FAST, SLOW, VOL_LEN, VOL_MULT, ATR_LEN = 20, 50, 20, 1.5, 14
STOP_ATR, TARGET_R = 2.0, 3.0


def ema(values, n):
    k, out = 2 / (n + 1), [values[0]]
    for v in values[1:]:
        out.append(v * k + out[-1] * (1 - k))
    return out


def signals(c):
    """لكل شمعة: (ادخل؟، اطلع؟، ATR) باستخدام بيانات لين إغلاقها فقط."""
    close = [x["close"] for x in c]
    fast, slow = ema(close, FAST), ema(close, SLOW)
    out, atr = [], 0.0
    for i, x in enumerate(c):
        prev = close[i - 1] if i else x["close"]
        tr = max(x["high"] - x["low"], abs(x["high"] - prev), abs(x["low"] - prev))
        atr += (tr - atr) / min(i + 1, ATR_LEN)
        enter = leave = False
        if i >= SLOW:
            avg_vol = sum(y["volume"] for y in c[i - VOL_LEN:i]) / VOL_LEN
            up = fast[i] > slow[i] and fast[i - 1] <= slow[i - 1]
            enter = up and x["volume"] > VOL_MULT * avg_vol
            leave = fast[i] < slow[i] and fast[i - 1] >= slow[i - 1]
        out.append((enter, leave, atr))
    return out
