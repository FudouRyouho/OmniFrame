# SIRIUS & ORION — /Lotus/Powersuits/SiriusOrion/SiriusSuit

##P Swapping between them grants 45% Ability Efficiency for the next 2 casts. When below 50 energy, Sirius & Orion will steal energy from each other.

## /Lotus/Powersuits/PowersuitAbilities/SiriusScytheAbility
// 1 - CORONAL EJECTION (Sirius)
Drain: <ENERGY> 15 $EFFICIENCY
Damage: <DT_HEAT> 1.500 $STRENGTH
Radius: 5m $RANGE
Status Chance: 100% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/SiriusBuffAbility
// 2 - JADE STARS (Sirius)
Drain: <ENERGY> 50 $EFFICIENCY
Damage: <DT_HEAT> 500 $STRENGTH
Duration: 35s $DURATION
Radius: 4m $RANGE
Status Chance: 100% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/SiriusFieldAbility
// 3 - LIGHT'S SANCTUARY (Sirius)
Drain: <ENERGY> 50 $EFFICIENCY
Duration: 30s $DURATION
Radius: 5 - 10m $RANGE
Heal Rate: <HEALTH> 25 - 55 $STRENGTH
//! Damage Reduction is capped at 75% (15 - 45% shows 33.45 - 75% at 223% Strength); the cap annotation is not parsed yet.
Damage Reduction: 15 - 45% $STRENGTH
Revive Cooldown: <TIMER> 60s

## /Lotus/Powersuits/PowersuitAbilities/OrionScytheAbility
// 1 - GRAVITIC SLASH (Orion)
Drain: <ENERGY> 15 $EFFICIENCY
Damage: <DT_SLASH> 2.000 $STRENGTH
Radius: 8m $RANGE
Angle: 67,5°
Defense Reduction: 50% $STRENGTH
Status Chance: 100% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/OrionBuffAbility
// 2 - ASTRAL SHELL (Orion)
Drain: <ENERGY> 50 $EFFICIENCY
Damage: <DT_BLAST> 200 $STRENGTH
Duration: 35s $DURATION
Radius: 5m $RANGE
Clone Duration: 5s $DURATION
Clone Cooldown: <TIMER> 5s

## /Lotus/Powersuits/PowersuitAbilities/OrionVortexAbility
// 3 - EVENT HORIZON (Orion)
Drain: <ENERGY> 50 $EFFICIENCY
Duration: 18s $DURATION
Damage: <DT_HEAT> 750 $STRENGTH
Radius: 8m $RANGE
Duration Bonus: 5s $DURATION
Explosion Radius: 12m $RANGE

## /Lotus/Powersuits/PowersuitAbilities/SiriusOrionUltimateAbility
// 4 - CELESTIAL CLASH (compartida)
Drain: <ENERGY> 100 $EFFICIENCY
Radius: 26m $RANGE
Critical Chance / Clashes: 50%
### SIRIUS
Damage: <DT_HEAT> 10.000 $STRENGTH
### ORION
Damage: <DT_SLASH> 10.000 $STRENGTH
