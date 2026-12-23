#!/usr/bin/env python3
"""
generate-arcane-override.py

Genera scaffold de arcane-stats.override.json desde arcanes.json.
Schema idéntico a mod-stats.override.json:
  { unique_name: { name, stats: [{ label, values: [{ base_value, upgrade_type }], condition }] } }

Estrategia:
  - Extrae trigger ("On X:") → condition token snake_case
  - Compara rank 0 vs rank MAX para identificar qué números escalan
  - Reemplaza valores escalables con placeholders |val1|, |val2| en label
  - upgrade_type: mapeado por keywords; null donde hay ambigüedad

Dry-run por defecto: imprime el reporte y no escribe nada (exit 0).

--write NO sobrescribe un override existente: lo fusiona de forma estricta.
  - Si arcane-stats.override.json no existe, se crea con lo generado.
  - Si existe, se compara contra lo generado y TODO lo que no sea idéntico es conflicto:
    altas y bajas de entradas, altas y bajas de stats, entradas o labels duplicados, nombre,
    `values` o `condition` distintos, JSON inválido o claves JSON duplicadas. Nunca se elige un
    lado automáticamente.
  - Los stats se emparejan sólo por label exacto y único (sin posición, sin normalización
    difusa ni similitud); el orden de los stats no importa. Una etiqueta sin pareja es conflicto.
  - Los campos manuales (notes, max_stacks, cualquier otro) se conservan intactos: sin
    conflictos el archivo existente ya es el resultado y NO se reescribe ("Sin cambios").
  - Con cualquier conflicto no se escribe nada: se listan todos en stderr y el exit es 1.
  - Escritura atómica: archivo temporal en el mismo directorio y os.replace; ante un fallo el
    archivo original queda intacto y el temporal se descarta.

Uso: python3 Project/scripts/generate-arcane-override.py [--write | --help]
  (exit 0: ok o dry-run; exit 1: conflictos o error al escribir)
"""

import json, os, re, sys, tempfile
from pathlib import Path

ARCANES_PATH = Path("Project/public/data/arcanes.json")
OUTPUT_PATH  = Path("Project/public/data/arcane-stats.override.json")

# ─── Keyword → upgrade_type (más específico primero) ─────────────────────────
KEYWORD_MAP = [
    (r'\bfire rate\b',                'WEAPON_ADD_FIRE_RATE'),
    (r'\battack speed\b',             'WEAPON_ADD_FIRE_RATE'),
    (r'\breload speed\b',             'WEAPON_ADD_RELOAD_SPEED'),
    (r'\bbase critical chance\b',     'WEAPON_BASE_CRIT_CHANCE'),
    (r'\bcritical chance\b',          'WEAPON_ADD_CRIT_CHANCE'),
    (r'\bcritical damage\b',          'WEAPON_ADD_CRIT_MULT'),
    (r'\bfinal critical damage\b',    'WEAPON_ADD_CRIT_MULT'),
    (r'\bcritical multiplier\b',      'WEAPON_ADD_CRIT_MULT'),
    (r'\bmultishot\b',                'WEAPON_ADD_MULTISHOT'),
    (r'\bstatus chance\b',            'WEAPON_ADD_STATUS_CHANCE'),
    (r'\baccuracy\b',                 'WEAPON_ADD_ACCURACY'),
    (r'\bpunch through\b',            'WEAPON_ADD_PUNCH_THROUGH'),
    (r'\brecoil\b',                   'WEAPON_ADD_RECOIL'),
    (r'\bammo efficiency\b',          None),   # no en UPGRADES aún
    (r'\bcombo (?:count )?chance\b',  None),   # no en UPGRADES aún
    (r'\bcombo duration\b',           'WEAPON_ADD_COMBO_DURATION'),
    (r'\binitial combo\b',            'WEAPON_BASE_COMBO_INITIAL'),
    (r'\bability strength\b',         'AVATAR_ADD_ABILITY_STRENGTH'),
    (r'\bability range\b',            'AVATAR_ADD_ABILITY_RANGE'),
    (r'\bability duration\b',         'AVATAR_ADD_ABILITY_DURATION'),
    (r'\bability efficiency\b',       'AVATAR_ADD_ABILITY_EFFICIENCY'),
    (r'\bmovement speed\b',           'AVATAR_ADD_MOVEMENT_SPEED'),
    (r'\bsprint speed\b',             'AVATAR_ADD_SPRINT_SPEED'),
    (r'\bparkour velocity\b',         'AVATAR_ADD_PARKOUR_VELOCITY'),
    # Damage: mapeado si no hay fórmula de cálculo compleja (per-X, based-on, converts...)
    # Stacking ("Stacks up to Nx") es solo anotación de runtime, no impide el mapeo.
]

ARCANE_REVIVE_RE    = re.compile(r'^\+?\d+\s+arcane\s+revive', re.IGNORECASE)
REVIVE_INLINE_RE    = re.compile(r'\s*\\?n?\+?\d+\s+arcane\s+revive.*$', re.IGNORECASE)

# ─── Utilidades ───────────────────────────────────────────────────────────────

def strip_markup(s: str) -> str:
    s = re.sub(r'<[^>]+>', '', s)
    s = s.replace('\\n', '\n').replace('&nbsp;', ' ')
    return re.sub(r'\s+', ' ', s).strip()

def strip_revive(s: str) -> str:
    """Elimina el sufijo '+N Arcane Revive' que @wfcd/items embede en stats[0] a partir de rank 3."""
    # Primero normalizar los literales \n antes de aplicar el regex
    cleaned = s.replace('\\n', '\n')
    cleaned = re.sub(r'\n\+?\d+\s+arcane\s+revive.*$', '', cleaned, flags=re.IGNORECASE)
    return cleaned.strip()

def normalize_text(s: str) -> str:
    """Texto limpio para label y parsing: markup removido, revive removido, \n → espacio."""
    return re.sub(r'\s+', ' ', strip_markup(strip_revive(s)).replace('\n', ' ')).strip()

def extract_trigger(text: str) -> tuple[str | None, str]:
    """
    Extrae el trigger ("On X:") del texto.
    Retorna (condition_token | None, effect_text_sin_trigger).
    """
    clean = normalize_text(text)
    m = re.match(
        r'^(On [^:]+|While [^:]+|Killing [^:]+|After [^:]+|When [^:]+):\s*(.*)',
        clean, re.IGNORECASE
    )
    if m:
        trigger_raw = m.group(1).strip()
        effect_text = m.group(2).strip()
        token = re.sub(r'[^a-z0-9]+', '_', trigger_raw.lower()).strip('_')
        return token, effect_text
    return None, clean

def get_numbers(text: str) -> list[float]:
    """Extrae todos los números del texto (incluyendo decimales y signos)."""
    return [float(x) for x in re.findall(r'[+-]?\d+(?:\.\d+)?', text)]

def find_scaling_positions(nums0: list[float], numsN: list[float]) -> list[int]:
    """Posiciones donde los valores difieren entre rank 0 y rank max."""
    if len(nums0) != len(numsN):
        return []
    return [i for i in range(len(nums0)) if nums0[i] != numsN[i]]

def build_series(level_stats: list, stat_idx: int, positions: list[int]) -> dict[int, list]:
    """
    Para cada posición escalable, construye la lista de valores por rank.
    Retorna { position: [val_rank0, val_rank1, ...] } o None si hay error.
    """
    series: dict[int, list] = {p: [] for p in positions}
    for rank_data in level_stats:
        stats = rank_data.get('stats', [])
        if stat_idx >= len(stats):
            return None
        nums = get_numbers(normalize_text(stats[stat_idx]))
        for p in positions:
            if p >= len(nums):
                return None
            series[p].append(nums[p])
    return series

def make_label(text: str, nums_rank0: list[float], scaling_pos: list[int]) -> str:
    """
    Reemplaza los valores escalables en el texto con |val1|, |val2|, etc.
    Hace la sustitución de derecha a izquierda para no corromper las posiciones.
    """
    result = text
    # Encontrar todas las ocurrencias numéricas en el texto para sustituir
    matches = list(re.finditer(r'[+-]?\d+(?:\.\d+)?', result))
    if len(matches) < len(nums_rank0):
        return result  # fallback: texto original

    # Sustituir de atrás hacia adelante, solo las posiciones escalables
    substitutions = sorted(scaling_pos, reverse=True)
    for rank_in_match, pos in enumerate(sorted(scaling_pos)):
        placeholder = f'|val{rank_in_match + 1}|'
        m = matches[pos]
        result = result[:m.start()] + placeholder + result[m.end():]
        # Recalcular matches después de sustitución (la posición anterior puede ser incorrecta)
        matches = list(re.finditer(r'[+-]?\d+(?:\.\d+)?', result))
    return result

def map_upgrade_type(effect_text: str) -> str | None:
    """Keyword matching para determinar upgrade_type. Conservador: null si ambiguo."""
    lower = effect_text.lower()
    for pattern, token in KEYWORD_MAP:
        if re.search(pattern, lower):
            return token

    # Damage: solo si es un patrón limpio "+N% [scope] Damage" sin fórmula ni proc
    if re.search(r'\bdamage\b', lower):
        formula_patterns = [
            r'\bper\s+\w+',            # "per kill", "per armor point"
            r'\bfor\s+every\b',        # "for every 200 shields"
            r'\bfor\s+each\b',         # "for each unit of armor"
            r'\bbased\s+on\b',         # "based on max magazine"
            r'\bconverts?\b',          # "converts X% to Y"
            r'\blife\s*steal\b',       # porcentaje de daño como curación
            r'\bdamage\s+taken\b',     # "% Damage Taken" — stat defensivo, no ofensivo
            r'\bdamage\s+resist',      # "Resistance to X Damage" — debuff de enemigo
            r'\benemy\s+resist',       # "Enemy Resistance to..."
            r'\blethal\b',             # "On Lethal Damage" — trigger defensivo, efecto ≠ daño
            r'\bdeals?\s+[+-]?\d+',    # "deals 40 Cold Damage/s", "Deals +750 Damage" — proc/valor hardcodeado
            r'\bdealing\s+[+-]?\d+',   # "dealing 80 Heat Damage/hit", "dealing 80% of..." — proc
            r'\bcannot\s+be\s+hit\b',  # "Cannot be hit for more than N Damage/s" — cap
            r'\bdamage\s+reduction\b', # "Damage Reduction" — stat defensivo, no ofensivo
            r'\bfatal\b',              # "fatal damage" — trigger de supervivencia, efecto ≠ daño
            r'\boperator\s+mode\b',    # daño en modo Operator — fuera de scope weapon sim
            r'\bcompanion',            # "companions and summoned allies" — no weapon stat
        ]
        if not any(re.search(p, lower) for p in formula_patterns):
            return 'WEAPON_ADD_DAMAGE'

    return None

# ─── Parsing de un arcane ─────────────────────────────────────────────────────

def is_revive_entry(text: str) -> bool:
    return bool(ARCANE_REVIVE_RE.match(normalize_text(text)))

def process_arcane(item: dict) -> dict | None:
    level_stats = item.get('level_stats', [])
    if not level_stats:
        return None

    stats_out = []

    # ── stats[0]: efecto principal ────────────────────────────────────────────
    rank0_text = level_stats[0]['stats'][0] if level_stats[0].get('stats') else None
    rankN_text = level_stats[-1]['stats'][0] if level_stats[-1].get('stats') else None

    if rank0_text and rankN_text and not is_revive_entry(rank0_text):
        condition, _ = extract_trigger(rank0_text)
        label_base = normalize_text(rank0_text)

        nums0 = get_numbers(normalize_text(rank0_text))
        numsN = get_numbers(normalize_text(rankN_text))
        scaling_pos = find_scaling_positions(nums0, numsN)

        if scaling_pos and len(nums0) == len(numsN):
            series = build_series(level_stats, 0, scaling_pos)

            if series:
                label = make_label(label_base, nums0, scaling_pos)
                values = []
                for i, pos in enumerate(sorted(scaling_pos)):
                    effect_text = normalize_text(rankN_text)
                    # Determinar upgrade_type basado en el efecto completo
                    upgrade_type = map_upgrade_type(effect_text)
                    # Para multi-valor: solo mapear si el keyword está cerca del placeholder
                    # (heurística: si hay más de un scaling value y el tipo es genérico, null)
                    if len(scaling_pos) > 1 and upgrade_type == 'WEAPON_ADD_DAMAGE':
                        upgrade_type = None
                    # Convertir serie a enteros si todos son enteros
                    raw = series[pos]
                    base_value = [int(v) if v == int(v) else v for v in raw]
                    values.append({
                        'base_value': base_value,
                        'upgrade_type': upgrade_type,
                    })

                # Si hay múltiples scaling values con tipos distintos, separar por posición
                if len(scaling_pos) > 1:
                    # Intentar mapear individualmente dividiendo el texto por " and " / ". "
                    fragments = re.split(r'\band\b|\.(?=\s+\+)', label_base, flags=re.IGNORECASE)
                    if len(fragments) >= len(scaling_pos):
                        values = []
                        for i, (pos, frag) in enumerate(zip(sorted(scaling_pos), fragments)):
                            ut = map_upgrade_type(frag)
                            raw = series[pos]
                            base_value = [int(v) if v == int(v) else v for v in raw]
                            values.append({'base_value': base_value, 'upgrade_type': ut})

                stats_out.append({
                    'label': label,
                    'values': values,
                    'condition': condition,
                })
            else:
                # No se pudo extraer series → placeholder manual
                stats_out.append({
                    'label': label_base,
                    'values': [{'base_value': None, 'upgrade_type': None}],
                    'condition': condition,
                })
        else:
            # No hubo scaling o estructura distinta → registrar como null
            stats_out.append({
                'label': label_base,
                'values': [{'base_value': None, 'upgrade_type': None}],
                'condition': condition,
            })

    # ── stats[1+] al rank MAX que no son Arcane Revive ────────────────────────
    max_stats = level_stats[-1].get('stats', [])
    for extra_text in max_stats[1:]:
        if is_revive_entry(extra_text):
            continue
        condition_e, _ = extract_trigger(extra_text)
        nums_e = get_numbers(normalize_text(extra_text))
        stats_out.append({
            'label': normalize_text(extra_text),
            'values': [{'base_value': nums_e if nums_e else None, 'upgrade_type': None}],
            'condition': condition_e,
        })

    if not stats_out:
        return None

    return {'name': item['name'], 'stats': stats_out}

# ─── Merge estricto contra el override existente ─────────────────────────────

_MISSING = object()

def _j(v) -> str:
    return json.dumps(v, ensure_ascii=False)

def load_existing(path: Path):
    """Lee el override existente. Retorna (data | None, conflictos). Detecta claves duplicadas."""
    dups: list[str] = []

    def hook(pairs):
        seen = set()
        for k, _ in pairs:
            if k in seen:
                dups.append(k)
            seen.add(k)
        return dict(pairs)

    try:
        data = json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=hook)
    except (ValueError, OSError) as e:
        return None, [f'override: JSON inválido ({type(e).__name__}: {e})']
    conflicts = [f'override: clave JSON duplicada {_j(k)}' for k in dups]
    if not isinstance(data, dict):
        conflicts.append('override: la raíz no es un objeto')
        return None, conflicts
    return data, conflicts

def _labels(stats, where: str, uid: str, conflicts: list[str]) -> dict | None:
    """label -> stat; registra duplicados y estructuras inválidas como conflicto."""
    out: dict = {}
    ok = True
    if not isinstance(stats, list) or not all(isinstance(x, dict) and 'label' in x for x in stats):
        conflicts.append(f'{uid}: stats inválidos en {where}')
        return None
    for st in stats:
        if st['label'] in out:
            if out[st['label']] is not None:
                conflicts.append(f'{uid}: stat duplicado en {where}: label={_j(st["label"])}')
            out[st['label']] = None
            ok = False
        else:
            out[st['label']] = st
    return out

def find_conflicts(existing: dict, generated: dict, dup_uids: list[str]) -> list[str]:
    """Conflictos entre override existente y generado, en orden determinista."""
    conflicts = [f'{uid}: entrada duplicada en arcanes.json' for uid in dup_uids]
    for uid in sorted(set(existing) | set(generated)):
        if uid not in generated:
            conflicts.append(f'{uid}: baja: la entrada del override ya no se genera')
            continue
        if uid not in existing:
            conflicts.append(f'{uid}: alta: la entrada generada no existe en el override')
            continue
        ex, gen = existing[uid], generated[uid]
        if not isinstance(ex, dict):
            conflicts.append(f'{uid}: entrada inválida en override')
            continue
        if ex.get('name', _MISSING) != gen['name']:
            old = ex.get('name', _MISSING)
            conflicts.append(
                f'{uid}: nombre difiere: override={_j(None if old is _MISSING else old)} '
                f'generado={_j(gen["name"])}')
        ex_by = _labels(ex.get('stats'), 'override', uid, conflicts)
        gen_by = _labels(gen['stats'], 'generado', uid, conflicts)
        if ex_by is None or gen_by is None:
            continue
        for label in gen_by:
            if label not in ex_by:
                conflicts.append(f'{uid}: stat alta: label={_j(label)} sólo en generado')
        for label in ex_by:
            if label not in gen_by:
                conflicts.append(f'{uid}: stat baja: label={_j(label)} sólo en override')
        for label, g in gen_by.items():
            e = ex_by.get(label)
            if e is None or g is None:
                continue  # sin pareja o duplicado: ya informado
            tag = f'{uid}: label={_j(label)}'
            if not _same_values(e.get('values', _MISSING), g['values']):
                conflicts.append(
                    f'{tag}: values difiere: override={_j(e.get("values"))} generado={_j(g["values"])}')
            if e.get('condition', _MISSING) != g['condition']:
                conflicts.append(
                    f'{tag}: condition difiere: override={_j(e.get("condition"))} '
                    f'generado={_j(g["condition"])}')
    return conflicts

def _same_values(ex, gen) -> bool:
    """values iguales: mismas entradas, mismos campos generados; campos extra manuales se ignoran."""
    if not isinstance(ex, list) or len(ex) != len(gen):
        return False
    for e, g in zip(ex, gen):
        if not isinstance(e, dict):
            return False
        for k, v in g.items():
            if k not in e or e[k] != v or type(e[k]) is not type(v) and not _both_numbers(e[k], v):
                return False
    return True

def _both_numbers(a, b) -> bool:
    num = (int, float)
    return isinstance(a, num) and isinstance(b, num) and not isinstance(a, bool) and not isinstance(b, bool)

def atomic_write_json(path: Path, data) -> None:
    """Temporal en el mismo directorio + os.replace; ante fallo el original queda intacto."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=path.name + '.', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.write('\n')
            f.flush()
            os.fsync(f.fileno())
        if path.exists():
            os.chmod(tmp, path.stat().st_mode & 0o777)
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise

# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    if '-h' in sys.argv[1:] or '--help' in sys.argv[1:]:
        print(__doc__.strip())
        return 0
    dry_run = '--write' not in sys.argv

    arcanes = json.load(ARCANES_PATH.open())
    output  = {}
    dup_uids: list[str] = []
    ok = skipped = partial = 0

    for item in arcanes:
        uid    = item['unique_name']
        result = process_arcane(item)

        if result is None:
            skipped += 1
            continue

        # Clasificar resultado
        all_mapped = all(
            v.get('upgrade_type') is not None
            for stat in result['stats']
            for v in stat.get('values', [])
            if v.get('base_value') is not None
        )
        any_null = any(
            v.get('upgrade_type') is None
            for stat in result['stats']
            for v in stat.get('values', [])
        )

        if all_mapped:
            ok += 1
        elif any_null:
            partial += 1
        else:
            ok += 1

        if uid in output:
            dup_uids.append(uid)
        output[uid] = result

    # ── Reporte ───────────────────────────────────────────────────────────────
    print(f'Total arcanes: {len(arcanes)}')
    print(f'  Procesados:       {len(output)}')
    print(f'  Skipped (vacíos): {skipped}')
    print(f'  Mapeados (%):     {ok}  ({ok * 100 // max(len(output),1)}%)')
    print(f'  Parciales (null): {partial}')

    print('\n─── Entradas con upgrade_type: null (requieren anotación manual) ───')
    for uid, entry in sorted(output.items(), key=lambda x: x[1]['name']):
        null_labels = [
            stat['label'][:60]
            for stat in entry['stats']
            for v in stat.get('values', [])
            if v.get('upgrade_type') is None
        ]
        if null_labels:
            print(f'  {entry["name"]:<35} | {null_labels[0]}')

    if dry_run:
        print('\n[DRY RUN] Pasa --write para escribir arcane-stats.override.json.')
        return 0

    if OUTPUT_PATH.exists():
        existing, conflicts = load_existing(OUTPUT_PATH)
        if existing is not None:
            conflicts += find_conflicts(existing, output, dup_uids)
        if conflicts:
            sys.stdout.flush()
            sys.stderr.write(f'Conflictos: {len(conflicts)} — no se escribió nada.\n')
            for c in conflicts:
                sys.stderr.write(f'  - {c}\n')
            return 1
        print(f'\nSin cambios: archivo no reescrito ({OUTPUT_PATH})')
        return 0

    conflicts = [f'{uid}: entrada duplicada en arcanes.json' for uid in dup_uids]
    for uid in sorted(output):
        _labels(output[uid]['stats'], 'generado', uid, conflicts)
    if conflicts:
        sys.stderr.write(f'Conflictos: {len(conflicts)} — no se escribió nada.\n')
        for c in conflicts:
            sys.stderr.write(f'  - {c}\n')
        return 1

    try:
        atomic_write_json(OUTPUT_PATH, output)
    except OSError as e:
        sys.stderr.write(f'Error al escribir {OUTPUT_PATH}: {e}\n')
        return 1

    print(f'\nEscrito: {OUTPUT_PATH}')
    print(f'Entradas: {len(output)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
