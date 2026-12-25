# WUKONG — /Lotus/Powersuits/MonkeyKing/MonkeyKing

##P After taking fatal damage Wukong automatically uses one of his mastered survival techniques. These techniques can only be invoked three times per mission.

## /Lotus/Powersuits/PowersuitAbilities/MonkeyHairAbility
// 1 - CELESTIAL TWIN
Drain: <ENERGY> 25 $EFFICIENCY
Health Multiplier: 2x $STRENGTH
Boosted Damage: 3x
#### CELESTIAL STOMP
Drain: <ENERGY> 25 $EFFICIENCY
Stun Range: 20m $RANGE

## /Lotus/Powersuits/PowersuitAbilities/MonkeyCloudAbility
// 2 - CLOUD WALKER
Drain: <ENERGY> 25 $EFFICIENCY
Duration: 2s $DURATION
Stun Radius: 8m $RANGE
Health / Meter: 1% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/MonkeyDeathNewAbility
// 3 - DEFY
Drain: <ENERGY> 50 $EFFICIENCY
Time Invulnerable: 2s $DURATION
Damage Multiplier: 7,5x $STRENGTH
Radius: 12m $RANGE
Armor Duration: 25s $DURATION
Armor Multiplier: 1,5x $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/MonkeyStaffAbility
// 4 - PRIMAL FURY
Drain: <ENERGY> 10 $EFFICIENCY
Energy / Second: <ENERGY> 5 $DRAIN
Damage: <DT_IMPACT> <DT_PUNCTURE> 300 $STRENGTH
#### PRIMAL RAGE
Critical Chance: 15% $STRENGTH
//! Decay Rate: 1 shows 0,6% at Strength 154% and 267% (Duration 155% both times), so Strength is ruled out. Either inverse with Duration or a floor; no $ (inverse scaling is not parsed yet).
Decay Rate: 1%
