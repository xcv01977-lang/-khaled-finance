import unittest

from backtest import run
from strategy import signals


def candle(o, h, l, c, v=1.0):
    return {"open": o, "high": h, "low": l, "close": c, "volume": v}


class Tests(unittest.TestCase):
    def test_no_future_data(self):
        c = [candle(p, p + 2, p - 2, p + 1, 1 + i % 7)
             for i, p in enumerate(100 + (i * 37 % 41) for i in range(300))]
        full = signals(c)
        for n in (60, 150, 299):
            self.assertEqual(signals(c[:n]), full[:n])

    def test_stop_wins_and_risk_is_half_percent(self):
        c = [candle(100, 100, 100, 100), candle(100, 130, 80, 100)]
        sig = [(True, False, 5.0), (False, False, 5.0)]
        r = run(c, sig, 0, 2, fee=0, slip=0)
        self.assertEqual(r["trades"], 1)
        self.assertAlmostEqual(r["ret"], -0.005)

    def test_fees_reduce_result(self):
        c = [candle(100, 100, 100, 100)] * 3
        sig = [(True, False, 5.0), (False, True, 5.0), (False, False, 5.0)]
        self.assertLess(run(c, sig, 0, 3)["ret"], 0)


if __name__ == "__main__":
    unittest.main()
