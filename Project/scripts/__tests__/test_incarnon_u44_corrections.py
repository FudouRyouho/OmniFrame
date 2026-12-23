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


class CrimsonOvertureU44(unittest.TestCase):
    """Crimson Overture (Dera y Boltor): +25% Ammo Efficiency 5s, máx 3 stacks
    (Hotfix 44.1.3, update-44.wikitext:323-326). El daño base no cambia."""

    @classmethod
    def setUpClass(cls):
        cls.data = json.loads(OVERRIDE.read_text(encoding="utf-8"))

    def entry(self, weapon):
        return self.data[weapon]["evolutions"]["2"]["crimson_overture"]

    def test_boltor_presentation_25_for_5s_max_3(self):
        label = self.entry("boltor-incarnon-genesis")["stats"][1]["label"]
        self.assertIn("+25% Ammo Efficiency for 5s", label)
        self.assertTrue(label.endswith("Stacks up to 3x"), label)
        self.assertNotIn("20%", label)
        self.assertNotIn("Yx", label)

    def test_dera_presentation_25_for_5s_max_3(self):
        stat = self.entry("dera-incarnon-genesis")["stats"][1]
        self.assertEqual(stat["label"], "On Kill: +|val1|% Ammo Efficiency for 5s. Stacks up to 3x.")
        self.assertEqual(stat["base_value"], 25)

    def test_boltor_damage_value_preserved(self):
        stats = self.entry("boltor-incarnon-genesis")["stats"]
        self.assertEqual(stats[1]["base_value"], 2)  # daño, no porcentaje
        self.assertIn("Increase Base Damage by +|val1|", stats[1]["label"])
        self.assertEqual(stats[0]["base_value"], {"base": 12, "prime": 2, "telos": 2})

    def test_dera_damage_preserved(self):
        stats = self.entry("dera-incarnon-genesis")["stats"]
        self.assertEqual(stats[0]["base_value"], {"vandal": 6, "base": 8})
        self.assertEqual(stats[0]["upgrade_type"], "WEAPON_BASE_DAMAGE")

    def test_no_new_tokens_and_conditions_kept(self):
        for w in ("boltor-incarnon-genesis", "dera-incarnon-genesis"):
            stats = self.entry(w)["stats"]
            self.assertEqual(len(stats), 2)
            self.assertNotIn("upgrade_type", stats[1])
            self.assertEqual(stats[1]["condition"], "on_kill")

    def test_notes_token_exists_and_stacking_debt_real(self):
        for w in ("boltor-incarnon-genesis", "dera-incarnon-genesis"):
            notes = " ".join(self.entry(w)["notes"])
            self.assertNotIn("sin token", notes)
            self.assertNotIn("cuando se defina token", notes)
            self.assertIn("WEAPON_ADD_AMMO_EFFICIENCY", notes)
            self.assertIn("stacking", notes)
            self.assertNotIn("4x", notes)
            self.assertNotIn("Boltor=4", notes)


if __name__ == "__main__":
    unittest.main()
