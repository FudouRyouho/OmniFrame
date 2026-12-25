# ZEPHYR — /Lotus/Powersuits/Tengu/Tengu

##P Zephyr moves faster and falls slower while airborne. Also gain 150% Critical Hit chance with weapons while airborne.

## /Lotus/Powersuits/PowersuitAbilities/TailWindAbility
// 1 - TAIL WIND
Drain: <ENERGY> 25 $EFFICIENCY
Drain / Second: <ENERGY> 5 $DRAIN
### TAIL WIND
Air Range: 2m $RANGE
Air Speed: 30m/s $DURATION
Damage: <DT_SLASH> 750 $STRENGTH
### DIVE BOMB
Radius: 7m $RANGE
Damage: <DT_IMPACT> 4.500 $STRENGTH
#### TARGET FIXATION
Damage Increase: 100%

## /Lotus/Powersuits/PowersuitAbilities/TenguBurstAbility
// 2 - AIRBURST
Drain: <ENERGY> 50 $EFFICIENCY
Damage: <DT_SLASH> <DT_IMPACT> <DT_PUNCTURE> 500 $STRENGTH
Radius: 8m $RANGE
Damage Growth / Enemy: 35%
#### AIRBURST ROUNDS
Damage Increase: 40% $STRENGTH
Duration: 14s $DURATION

## /Lotus/Powersuits/PowersuitAbilities/TurbulenceAbility
// 3 - TURBULENCE
Drain: <ENERGY> 75 $EFFICIENCY
Duration: 20s $DURATION
Shield Radius: 6m $RANGE
#### JET STREAM
Speed: 40% $STRENGTH
Projectile Flight Speed: 100% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/TornadoAbility
// 4 - TORNADO
Drain: <ENERGY> 100 $EFFICIENCY
Duration: 20s $DURATION
Tornadoes: 3
Damage / Second: <DT_SLASH> <DT_IMPACT> <DT_PUNCTURE> 160 $STRENGTH
// Captured with Funnel Clouds equipped: the panel shows 25 -> 21,88m, which is 25 x 1,75 (Range) x 0,5 (augment).
Radius: 25m $RANGE
#### FUNNEL CLOUDS
Tornadoes: 8
Radius: 50%
