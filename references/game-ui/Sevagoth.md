# SEVAGOTH — /Lotus/Powersuits/Wraith/Wraith

##P On death, become Sevagoth's Shadow and fight to resurrect him by collecting the souls needed to rebuild his tombstone.

## /Lotus/Powersuits/PowersuitAbilities/WraithReapAbility
// 1 - REAP
Drain: <ENERGY> 25 $EFFICIENCY
Duration: 6s $DURATION
Radius: 8m $RANGE
Damage: <DT_RADIATION> 250 $STRENGTH
Debuff Duration: 10s $DURATION
Damage Vulnerability: 50% $STRENGTH
#### SHADOW HAZE
Critical Chance: 50% $STRENGTH
Shadows Limit: 3

## /Lotus/Powersuits/PowersuitAbilities/WraithSowAbility
// 2 - SOW
Drain: <ENERGY> 50 $EFFICIENCY
Range: 16m $RANGE
Duration: 10s $DURATION
Damage / Second: <DT_TRUE> 250 $STRENGTH
#### DARK PROPAGATION
Radius: 15m $RANGE

## /Lotus/Powersuits/PowersuitAbilities/WraithGloomAbility
// 3 - GLOOM
Drain: <ENERGY> 50 $EFFICIENCY
Energy / Enemy: <ENERGY> 0,75 - 7,5 $DRAIN
Range: 4 - 16m $RANGE
Range Increase: 2m/s $DURATION
Slow: 35% $STRENGTH
Life Steal: 5% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/WraithReaperAbility
// 4 - EXALTED SHADOW
Damage: <DT_SLASH> <DT_IMPACT> <DT_PUNCTURE> 250 $STRENGTH

// SEVAGOTH'S SHADOW. Internal ability paths not found in the project datasets, so these blocks use ##! (skipped by the parser).

##! EMBRACE
// Shadow 1
Drain: <ENERGY> 25 $EFFICIENCY
Range: 20m $RANGE
Angle: 80°
Duration: 8s $DURATION

##! CONSUME
// Shadow 2
Drain: <ENERGY> 25 $EFFICIENCY
Range: 14m $RANGE
Damage: <DT_RADIATION> 2.500 $STRENGTH
Life Steal: 25% $STRENGTH

##! DEATH'S HARVEST
// Shadow 3
Drain: <ENERGY> 75 $EFFICIENCY
Range: 12m $RANGE
Debuff Duration: 10s $DURATION
Damage Vulnerability: 50% $STRENGTH

##! REUNITE
// Shadow 4. No stats: Sevagoth and his Shadow become one.
