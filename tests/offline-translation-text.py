import runpy
import unittest

helpers = runpy.run_path('scripts/offline-news-translator.py', run_name='test_helpers')

class ProtectedNumbersTest(unittest.TestCase):
    def test_numbers_and_units_are_restored_exactly(self):
        protected, restore = helpers['protect_numbers']('用户2100万；模型40亿参数，第7次')
        self.assertEqual(restore(protected), '用户21000000；模型4000000000参数，第7次')
    def test_entities_do_not_become_numbers(self):
        protected, restore = helpers['protect_numbers']('Depuis l&#8217;arrivée: 22 %')
        self.assertEqual(restore(protected), 'Depuis l’arrivée: 22 %')
    def test_missing_or_duplicated_numbers_are_rejected(self):
        protected, restore = helpers['protect_numbers']('50 million')
        with self.assertRaises(ValueError): restore('million')
        with self.assertRaises(ValueError): restore(protected + protected)

if __name__ == '__main__': unittest.main()
