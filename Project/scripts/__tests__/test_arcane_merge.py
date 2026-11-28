"""
Merge estricto de `generate-arcane-override.py --write` (#88, T4/S6).

Prueba la CLI pública en un scratch (`tempfile.mkdtemp`, fuera del repo): nunca toca los datos
reales. Reglas: sin conflicto no se reescribe nada; con cualquier conflicto no se escribe nada,
se listan todos en stderr y el exit es 1; el emparejamiento de stats es sólo por label exacto.

Uso: python3 -m unittest discover -s Project/scripts/__tests__ -p 'test_arcane_merge*.py'
"""

import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
GENERATOR = ROOT / "Project" / "scripts" / "generate-arcane-override.py"

A, B = "/Lotus/Test/A", "/Lotus/Test/B"


def arcane(uid, name, trigger_pct):
    return {
        "unique_name": uid,
        "name": name,
        "level_stats": [
            {"stats": [f"On Kill: +{trigger_pct[0]}% Fire Rate", "Extra effect 10 thing"]},
            {"stats": [f"On Kill: +{trigger_pct[1]}% Fire Rate", "Extra effect 10 thing"]},
        ],
    }


ARCANES = [arcane(A, "Alpha", (5, 10)), arcane(B, "Beta", (7, 14))]


class MergeCli(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="arcane-merge-"))
        self.addCleanup(shutil.rmtree, self.tmp, ignore_errors=True)
        self.data = self.tmp / "Project" / "public" / "data"
        self.data.mkdir(parents=True)
        self.out = self.data / "arcane-stats.override.json"
        self.set_arcanes(ARCANES)

    # ── utilidades ──
    def set_arcanes(self, arcanes):
        (self.data / "arcanes.json").write_text(json.dumps(arcanes), encoding="utf-8")

    def run_gen(self, *args):
        p = subprocess.run(
            [sys.executable, str(GENERATOR), *args],
            cwd=self.tmp, capture_output=True, text=True,
        )
        return p.returncode, p.stdout, p.stderr

    def generated(self):
        """Override tal como lo genera el script desde cero (sin archivo previo)."""
        self.assertFalse(self.out.exists())
        code, _, err = self.run_gen("--write")
        self.assertEqual((code, err), (0, ""))
        data = json.loads(self.out.read_text(encoding="utf-8"))
        self.out.unlink()
        return data

    def install(self, data, raw=None):
        text = raw if raw is not None else json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        self.out.write_text(text, encoding="utf-8")
        return self.out.read_bytes()

    def assert_conflict(self, before, expected_lines):
        mtime = self.out.stat().st_mtime_ns
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertNotIn("Escrito", stdout)
        expected = (
            f"Conflictos: {len(expected_lines)} — no se escribió nada.\n"
            + "".join(f"  - {line}\n" for line in expected_lines)
        )
        self.assertEqual(stderr, expected)
        self.assertEqual(self.out.read_bytes(), before)
        self.assertEqual(self.out.stat().st_mtime_ns, mtime)
        self.assertEqual(sorted(p.name for p in self.data.iterdir()),
                         ["arcane-stats.override.json", "arcanes.json"])

    # ── --help y dry-run ──
    def test_help_describes_write(self):
        code, stdout, stderr = self.run_gen("--help")
        self.assertEqual((code, stderr), (0, ""))
        for needle in ("--write", "conflicto", "atómic", "label exacto", "exit 1"):
            self.assertIn(needle, stdout)

    def test_dry_run_never_writes_even_with_conflicts(self):
        before = self.install({"/Lotus/Test/Gone": {"name": "Gone", "stats": []}})
        code, stdout, stderr = self.run_gen()
        self.assertEqual((code, stderr), (0, ""))
        self.assertIn("[DRY RUN] Pasa --write", stdout)
        self.assertEqual(self.out.read_bytes(), before)

    def test_dry_run_without_existing_file_creates_nothing(self):
        code, _, _ = self.run_gen()
        self.assertEqual(code, 0)
        self.assertFalse(self.out.exists())

    # ── sin conflicto ──
    def test_write_without_existing_file_creates_it_atomically(self):
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual((code, stderr), (0, ""))
        self.assertIn(f"Escrito: {Path('Project/public/data/arcane-stats.override.json')}", stdout)
        self.assertEqual(sorted(p.name for p in self.data.iterdir()),
                         ["arcane-stats.override.json", "arcanes.json"])
        self.assertEqual(set(json.loads(self.out.read_text())), {A, B})

    def test_identical_override_is_not_rewritten(self):
        before = self.install(self.generated(), raw=None)
        mtime = self.out.stat().st_mtime_ns
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual((code, stderr), (0, ""))
        self.assertIn("Sin cambios: archivo no reescrito", stdout)
        self.assertNotIn("Escrito:", stdout)
        self.assertEqual(self.out.read_bytes(), before)
        self.assertEqual(self.out.stat().st_mtime_ns, mtime)

    def test_manual_fields_and_order_preserved_byte_for_byte(self):
        data = self.generated()
        data[A]["notes"] = "nota manual"
        data[A]["stats"][0]["notes"] = "nota de stat"
        data[A]["stats"][0]["max_stacks"] = 3
        data[A]["stats"][1]["values"][0]["extra"] = "x"
        data[A]["stats"].reverse()                   # orden distinto de stats
        data = {B: data[B], A: data[A]}              # orden distinto de entradas
        before = self.install(data, raw=json.dumps(data, indent=4) + "\n\n")  # formato manual
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual((code, stderr), (0, ""))
        self.assertIn("Sin cambios", stdout)
        self.assertEqual(self.out.read_bytes(), before)

    # ── conflictos ──
    def test_value_difference_is_conflict(self):
        data = self.generated()
        label = data[A]["stats"][0]["label"]
        gen = copy.deepcopy(data[A]["stats"][0]["values"])
        data[A]["stats"][0]["values"][0]["base_value"] = [1, 2, 3]
        before = self.install(data)
        self.assert_conflict(before, [
            f"{A}: label={json.dumps(label, ensure_ascii=False)}: values difiere: "
            f"override={json.dumps(data[A]['stats'][0]['values'], ensure_ascii=False)} "
            f"generado={json.dumps(gen, ensure_ascii=False)}",
        ])

    def test_condition_difference_is_conflict(self):
        data = self.generated()
        label = data[B]["stats"][0]["label"]
        gen = data[B]["stats"][0]["condition"]
        data[B]["stats"][0]["condition"] = "on_headshot"
        before = self.install(data)
        self.assert_conflict(before, [
            f"{B}: label={json.dumps(label, ensure_ascii=False)}: condition difiere: "
            f'override="on_headshot" generado={json.dumps(gen)}',
        ])

    def test_multiple_conflicts_are_all_listed_in_order(self):
        data = self.generated()
        l0 = data[A]["stats"][0]["label"]
        data[A]["stats"][0]["condition"] = None
        data[A]["name"] = "Otro"
        data["/Lotus/Test/Gone"] = {"name": "Gone", "stats": []}
        del data[B]
        before = self.install(data)
        gen_cond = json.dumps("on_kill")
        self.assert_conflict(before, [
            f'{A}: nombre difiere: override="Otro" generado="Alpha"',
            f"{A}: label={json.dumps(l0, ensure_ascii=False)}: condition difiere: "
            f"override=null generado={gen_cond}",
            f"{B}: alta: la entrada generada no existe en el override",
            f"/Lotus/Test/Gone: baja: la entrada del override ya no se genera",
        ])

    def test_reordered_stats_still_match_but_inexact_label_is_conflict(self):
        data = self.generated()
        old = data[A]["stats"][1]["label"]
        data[A]["stats"][1]["label"] = old.upper()   # sin normalización difusa
        before = self.install(data)
        self.assert_conflict(before, [
            f"{A}: stat alta: label={json.dumps(old, ensure_ascii=False)} sólo en generado",
            f"{A}: stat baja: label={json.dumps(old.upper(), ensure_ascii=False)} sólo en override",
        ])

    def test_stat_added_or_removed_is_conflict(self):
        data = self.generated()
        removed = data[A]["stats"].pop(1)["label"]
        data[B]["stats"].append({"label": "Manual", "values": [], "condition": None})
        before = self.install(data)
        self.assert_conflict(before, [
            f"{A}: stat alta: label={json.dumps(removed, ensure_ascii=False)} sólo en generado",
            f'{B}: stat baja: label="Manual" sólo en override',
        ])

    def test_duplicate_label_in_override_is_conflict(self):
        data = self.generated()
        dup = copy.deepcopy(data[A]["stats"][1])
        data[A]["stats"].append(dup)
        before = self.install(data)
        self.assert_conflict(before, [
            f"{A}: stat duplicado en override: label={json.dumps(dup['label'], ensure_ascii=False)}",
        ])

    def test_duplicate_label_in_generated_is_conflict(self):
        arc = copy.deepcopy(ARCANES[0])
        arc["level_stats"][0]["stats"].append("Extra effect 10 thing")
        arc["level_stats"][1]["stats"].append("Extra effect 10 thing")
        self.set_arcanes([arc, ARCANES[1]])
        data = {A: {"name": "Alpha", "stats": []}, B: self.generated_for_b()}
        before = self.install(data)
        code, _, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertIn(f'{A}: stat duplicado en generado: label="Extra effect 10 thing"', stderr)
        self.assertEqual(self.out.read_bytes(), before)

    def test_duplicate_label_in_generated_without_existing_file_blocks_creation(self):
        arc = copy.deepcopy(ARCANES[0])
        for lv in arc["level_stats"]:
            lv["stats"].append("Extra effect 10 thing")
        self.set_arcanes([arc, ARCANES[1]])
        _, dry_stdout, _ = self.run_gen()
        report = dry_stdout.split("\n[DRY RUN]")[0]
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertEqual(stdout, report)
        self.assertEqual(
            stderr,
            "Conflictos: 1 — no se escribió nada.\n"
            f'  - {A}: stat duplicado en generado: label="Extra effect 10 thing"\n',
        )
        self.assertEqual(sorted(p.name for p in self.data.iterdir()), ["arcanes.json"])

    def generated_for_b(self):
        saved = (self.data / "arcanes.json").read_text()
        self.set_arcanes(ARCANES)
        data = self.generated()
        self.set_arcanes(json.loads(saved))
        return data[B]

    def test_duplicate_arcane_in_input_is_conflict(self):
        self.set_arcanes(ARCANES + [ARCANES[0]])
        before = self.install({})
        code, _, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertIn(f"{A}: entrada duplicada en arcanes.json", stderr)
        self.assertEqual(self.out.read_bytes(), before)

    def test_duplicate_json_key_is_conflict(self):
        data = self.generated()
        text = json.dumps(data, indent=2)
        raw = text.replace('"name": "Alpha",', '"name": "Alpha",\n "name": "Alpha",', 1) + "\n"
        before = self.install(None, raw=raw)
        code, _, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertIn('override: clave JSON duplicada "name"', stderr)
        self.assertEqual(self.out.read_bytes(), before)

    def test_invalid_existing_json_blocks_write(self):
        before = self.install(None, raw="{ no json")
        code, stdout, stderr = self.run_gen("--write")
        self.assertEqual(code, 1)
        self.assertNotIn("Escrito", stdout)
        self.assertIn("Conflictos: 1 — no se escribió nada.", stderr)
        self.assertIn("override: JSON inválido", stderr)
        self.assertEqual(self.out.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
