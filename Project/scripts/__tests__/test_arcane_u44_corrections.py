"""
Correcciones U44.x (#88, S2/S3) sobre arcanes: sólo las entradas confirmadas por el parche
(`references/wiki/sources/update-44.wikitext`) y compatibles con el schema vigente.

  - Longbow Sharpshot, Arcane Precision: "On Headshot" -> "On Weak Point Hit" (Weak Point
    Standardization, ≈:3208-3224); token canónico `on_weakpoint_hit` (docs/semantic/conditions.md).
  - Eternal Logistics: 72% -> 75% a rank max (Hotfix 44.1.3, ≈:297-300).

DE ya publica el texto nuevo de estos tres; su override queda SIN tocar, por no tener token/schema: Deadheads ("On Weak Point Kill" sin token),
Pistoleer ("Infinite Ammo" sin upgrade_type).

Determinístico y de sólo lectura: lee los JSON del repo; el chequeo del dry-run corre sobre una copia
temporal. Uso: python3 -m unittest discover -s Project/scripts/__tests__ -p 'test_arcane*.py'
"""

import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "Project" / "public" / "data"
GENERATOR = ROOT / "Project" / "scripts" / "generate-arcane-override.py"

LONGBOW = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/LongbowDamageOnHeadshot"
PRECISION = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/GolemArcanePistolDamageOnHeadshot"
LOGISTICS = "/Lotus/Upgrades/CosmeticEnhancers/Zariman/AmpOnVoidSlingAmpAmmoEfficiency"
PRIMARY_DEADHEAD = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/PrimaryDamageOnNoMelee"
SECONDARY_DEADHEAD = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/SecondaryDamageOnNoMelee"
AKIMBO = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/AmmoEfficiencyOnSliding"
PISTOLEER = "/Lotus/Upgrades/CosmeticEnhancers/Offensive/AmmoEfficiencyOnPistolHeadshot"


def load_generator():
    spec = importlib.util.spec_from_file_location("generate_arcane_override", GENERATOR)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class ArcaneU44Corrections(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.arcanes = {a["unique_name"]: a for a in json.loads((DATA / "arcanes.json").read_text(encoding="utf-8"))}
        cls.override = json.loads((DATA / "arcane-stats.override.json").read_text(encoding="utf-8"))
        cls.gen = load_generator()

    def texts(self, uid):
        return [s for lvl in self.arcanes[uid]["level_stats"] for s in lvl["stats"][:1]]

    # ── S3: triggers confirmados ──────────────────────────────────────────────
    def test_longbow_trigger_es_weak_point(self):
        for t in self.texts(LONGBOW):
            self.assertTrue(t.startswith("On Weak Point Hit: Gain +"), t)
        stat = self.override[LONGBOW]["stats"][0]
        self.assertEqual(stat["condition"], "on_weakpoint_hit")
        self.assertEqual(stat["label"], "On Weak Point Hit: Gain |val1|% damage on your next shot.")
        self.assertEqual(stat["values"][0]["base_value"], [50, 100, 150, 200, 250, 300])
        self.assertEqual(stat["values"][0]["upgrade_type"], "WEAPON_ADD_DAMAGE")

    def test_longbow_nota_no_limita_a_headshot(self):
        """La nota del override sigue el trigger weak point (parche U44, ≈:3212-3214) y conserva el 1-charge."""
        stat = self.override[LONGBOW]["stats"][0]
        self.assertEqual(len(stat["notes"]), 2)
        charge, gate = stat["notes"]
        self.assertNotIn("headshot", charge.lower())
        self.assertIn("weak point", charge.lower())
        self.assertIn("1-charge buff", charge)
        self.assertIn("SIGUIENTE disparo individual", charge)
        self.assertIn("se consume", charge)
        self.assertIn("se reaplica inmediatamente", charge)
        self.assertIn("Sin cooldown.", charge)
        self.assertEqual(stat["condition"], "on_weakpoint_hit")
        self.assertTrue(gate.startswith("engine:note — weapon-type gate: exclusivo de bows."))

    def test_precision_trigger_es_weak_point(self):
        for t in self.texts(PRECISION):
            self.assertTrue(t.startswith("On Weak Point Hit:\\n+"), t)
        stat = self.override[PRECISION]["stats"][0]
        self.assertEqual(stat["condition"], "on_weakpoint_hit")
        self.assertEqual(stat["label"], "On Weak Point Hit: |val1|% Damage for 18s on Secondary Weapon")
        self.assertEqual(stat["values"][0]["base_value"], [50, 100, 150, 200, 250, 300])
        self.assertEqual(stat["values"][0]["upgrade_type"], "WEAPON_SECONDARY_ADD_DAMAGE")

    # ── S2: Eternal Logistics 72 -> 75 ────────────────────────────────────────
    def test_eternal_logistics_75(self):
        self.assertEqual(self.texts(LOGISTICS)[-1], "On Void Sling:\\n+75% Amp Ammo Efficiency for 8s")
        stat = self.override[LOGISTICS]["stats"][0]
        self.assertEqual(stat["values"][0]["base_value"], [12.5, 25, 37.5, 50, 62.5, 75])
        self.assertEqual(stat["values"][0]["upgrade_type"], "WEAPON_ADD_AMMO_EFFICIENCY")
        self.assertEqual(stat["condition"], "on_void_sling")
        self.assertEqual(stat["label"], "On Void Sling: |val1|% Amp Ammo Efficiency for 8s")
        self.assertEqual(stat["notes"], ["engine:note — duration:8s"])

    def test_override_coincide_con_el_generador(self):
        """arcanes.json y el override cuentan la misma serie (el generador la deriva de level_stats)."""
        for uid in (LONGBOW, PRECISION, LOGISTICS):
            derived = self.gen.process_arcane(self.arcanes[uid])
            self.assertEqual(
                derived["stats"][0]["values"][0]["base_value"],
                self.override[uid]["stats"][0]["values"][0]["base_value"],
                uid,
            )

    # ── PRESERVE: el texto es el de DE; el override sin token/schema queda intacto ──
    def test_no_confirmados_intactos(self):
        self.assertTrue(self.texts(PRIMARY_DEADHEAD)[0].startswith("On Weak Point Kill:"))
        self.assertEqual(self.override[PRIMARY_DEADHEAD]["stats"][0]["condition"], "on_headshot_kill")
        self.assertTrue(self.texts(SECONDARY_DEADHEAD)[0].startswith("On Weak Point Kill:"))
        self.assertEqual(
            self.override[SECONDARY_DEADHEAD]["stats"][0]["condition"], "on_precision_headshot_kill"
        )
        self.assertIn("10% chance for Infinite Ammo", self.texts(PISTOLEER)[0])
        self.assertEqual(self.override[PISTOLEER]["stats"][0]["values"][0]["base_value"], [17, 34, 51, 68, 85, 102])

    # ── S2: Akimbo Slip Shot + Zazvat-Kar (Hotfix 44.1.3, ≈:284-288: tope 75% por múltiples fuentes) ──
    def test_akimbo_nota_zazvat_kar_respeta_tope_75(self):
        stat = self.override[AKIMBO]["stats"][0]
        notes = stat["notes"]
        self.assertEqual(len(notes), 2)
        self.assertNotIn("100%", " ".join(notes))
        synergy = notes[1]
        self.assertIn("Zazvat-Kar", synergy)
        self.assertIn("75%", synergy)
        self.assertNotIn("alcanzan", synergy)
        self.assertTrue(synergy.startswith("engine:note — "))
        # nada más cambia en la entrada
        self.assertEqual(stat["condition"], {"any": ["while_sliding", "while_aim_gliding"]})
        self.assertEqual(stat["values"][0]["base_value"], [15, 25, 35, 45, 55, 65])
        self.assertEqual(stat["values"][0]["upgrade_type"], "WEAPON_ADD_AMMO_EFFICIENCY")
        self.assertTrue(notes[0].startswith("engine:note — arcano de Warframe con weapon-type gate"))

    def test_generador_conserva_notas_manuales_sin_escribir(self):
        """Dry-run sobre copia: no escribe y no reporta conflicto por las notas manuales de Akimbo."""
        tmp = Path(tempfile.mkdtemp())
        try:
            dst = tmp / "Project" / "public" / "data"
            dst.mkdir(parents=True)
            for n in ("arcanes.json", "arcane-stats.override.json"):
                shutil.copy(DATA / n, dst / n)
            before = (dst / "arcane-stats.override.json").read_bytes()
            res = subprocess.run([sys.executable, str(GENERATOR)], cwd=tmp, capture_output=True, text=True)
            self.assertEqual(res.returncode, 0, res.stderr)
            self.assertEqual((dst / "arcane-stats.override.json").read_bytes(), before)
            self.assertIn("[DRY RUN]", res.stdout)
            self.assertNotIn("onflict", res.stdout + res.stderr)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_generador_dry_run_no_escribe(self):
        """Sin --write el generador no toca el override (copia temporal; los datos reales no se tocan)."""
        tmp = Path(tempfile.mkdtemp())
        try:
            dst = tmp / "Project" / "public" / "data"
            dst.mkdir(parents=True)
            for n in ("arcanes.json", "arcane-stats.override.json"):
                shutil.copy(DATA / n, dst / n)
            before = (dst / "arcane-stats.override.json").read_bytes()
            res = subprocess.run(
                [sys.executable, str(GENERATOR)], cwd=tmp, capture_output=True, text=True
            )
            self.assertEqual(res.returncode, 0, res.stderr)
            self.assertIn("[DRY RUN]", res.stdout)
            self.assertEqual((dst / "arcane-stats.override.json").read_bytes(), before)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
