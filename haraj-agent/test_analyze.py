import unittest
from analyze import changes, prices, summarize


class T(unittest.TestCase):
    def test_prices(self):
        self.assertEqual(prices("سومها ٤٥ الف")["som"], [45000])
        self.assertEqual(prices("آخر سعر 12,500")["last"], [12500])
        self.assertEqual(prices("المطلوب: 30000")["asking"], [30000])
        self.assertEqual(prices("رقم الجوال 0500000000")["som"], [])

    def test_changes(self):
        ad = {"id": 1, "title": "لوحة", "comments": ["سومي 5000"]}
        state, notes = changes({}, [ad])
        self.assertEqual([n[0] for n in notes], ["new"])
        self.assertEqual(changes(state, [ad])[1], [])
        ad["comments"].append("سومي 6000")
        self.assertEqual(changes(state, [ad])[1][0][0], "updated")
        self.assertEqual(summarize(ad)["highest_som"], 6000)


if __name__ == "__main__":
    unittest.main()
