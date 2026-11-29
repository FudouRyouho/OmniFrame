"""
Corrección U44.x (#88, S2) sobre Incarnon: Enough for Everyone (Bronco) 80% -> 75%
(Hotfix 44.1.3, references/wiki/sources/update-44.wikitext:320-322). El override es SSoT manual (D-13).

Sin cambios de schema/token/condición: valor y nota. Determinístico y de sólo lectura.
Uso: python3 -m unittest discover -s Project/scripts/__tests__ -p 'test_incarnon*.py'
"""

import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OVERRIDE = ROOT / "Project" / "public" / "data" / "incarnon-evolutions.override.json"


class IncarnonU44Corrections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        data = json.loads(OVERRIDE.read_text(encoding="utf-8"))
        cls.entry = data["bronco-incarnon-genesis"]["evolutions"]["4"]["enough_for_everyone"]

    def test_enough_for_everyone_is_75(self):
        stats = self.entry["stats"]
        self.assertEqual(len(stats), 1)
        self.assertEqual(stats[0]["base_value"], 75)

    def test_enough_for_everyone_preserves_other_effects(self):
        self.assertEqual(self.entry["name"], "Enough for Everyone")
        stat = self.entry["stats"][0]
        self.assertEqual(stat["label"], "+|val1|% Ammo Efficiency when 6 enemies are within 6m.")
        self.assertNotIn("upgrade_type", stat)
        self.assertNotIn("condition", stat)

    def test_enough_for_everyone_note_is_truthful(self):
        notes = self.entry["notes"]
        self.assertEqual(len(notes), 1)
        note = notes[0]
        # El token existe (WEAPON_ADD_AMMO_EFFICIENCY): no debe afirmarse lo contrario.
        self.assertNotIn("sin token", note)
        self.assertNotIn("ver deuda status.md", note)
        self.assertIn("WEAPON_ADD_AMMO_EFFICIENCY", note)
        # La deuda de condición sigue explícita; no se asigna upgrade_type ni condition.
        self.assertIn("with_6_enemies_within_6m", note)
        self.assertIn("Sin condition", note)


if __name__ == "__main__":
    unittest.main()
