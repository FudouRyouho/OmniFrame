# JADE — /Lotus/Powersuits/Choir/Choir

##P Jade's profound understanding of the relationship between life and death grants her two Aura Mod Slots. Some of her Abilities apply Judgments, increasing enemy damage vulnerability by 50% for 10s.

## /Lotus/Powersuits/PowersuitAbilities/ChoirPoolAbility
// 1 - LIGHT'S JUDGMENT
Drain: <ENERGY> 25 $EFFICIENCY
Radius: 6m $RANGE
Duration: 10s $DURATION
Damage / Second: <DT_HEAT> 500 $STRENGTH
Health / Second: 8% $STRENGTH
Max Light's Judgment: 5
#### JADE'S JUDGMENT
Chance To Damage: 5% $STRENGTH
// Shows 3s -> 4s at Duration 155% (3 x 1,55 = 4,65, displayed without decimals).
Duration: 3s $DURATION
Max Jade Lights: 8

## /Lotus/Powersuits/PowersuitAbilities/ChoirChorusAbility
// 2 - SYMPHONY OF MERCY
Drain: <ENERGY> 50 $EFFICIENCY
Duration: 30s $DURATION
Duration Increase / Judgment: 2s
### POWER OF THE SEVEN
Strength: 25% $STRENGTH
### DEATHBRINGER
Damage Increase: 100% $STRENGTH
### SPIRIT OF RESILIENCE
Shields / Second: <SHIELD> 10% $STRENGTH
Shield Recharge Delay: -10% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/ChoirEyesAbility
// 3 - OPHANIM EYES
Drain: <ENERGY> 50 $EFFICIENCY
Range: 20m $RANGE
Duration: 30s $DURATION
Damage: <DT_HEAT> 50 $STRENGTH
Defense Reduction / Second: 10% $STRENGTH
Slow / Second: 15%
Slow Cap: 90%
Angle: 70°

## /Lotus/Powersuits/PowersuitAbilities/ChoirEruptAbility
// 4 - GLORY ON HIGH
Drain: <ENERGY> 25 $EFFICIENCY
Drain / Second: <ENERGY> 5 $DRAIN
Alternate Fire Drain: <ENERGY> 25 $EFFICIENCY
Radius: 2m $RANGE
Damage: <DT_HEAT> 150 $STRENGTH
Alternate Fire: <DT_HEAT> 1.500 $STRENGTH
Alternate Fire Radius: 4m $RANGE
Empowered Range Multiplier: 1,5x
Judgment Chance: 10%
//! Damage Reduction is capped at 50% (35% shows 50% at 199% Strength); the cap annotation is not parsed yet.
Damage Reduction: 35% $STRENGTH
