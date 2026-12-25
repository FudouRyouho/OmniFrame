# FOLLIE — /Lotus/Powersuits/Inkblot/Inkblot

##P INKBLOT: Follie's abilities coat enemies in ink that slows their movement by 50% for 10s. Afflicted enemies have a 20% chance to drop Health and Energy Orbs.

## /Lotus/Powersuits/PowersuitAbilities/InkFieldAbility
// 1 - FORCED PERSPECTIVE
Drain: <ENERGY> 15 $EFFICIENCY
Damage: <DT_CORROSIVE> 750 $STRENGTH
Radius: 5m $RANGE

## /Lotus/Powersuits/PowersuitAbilities/InkSketchAbility
// 2 - SHADOWGRAPH
Drain: <ENERGY> 25 $EFFICIENCY
Damage: <DT_CORROSIVE> 250 $STRENGTH
Radius: 4m $RANGE
Duration: 20s $DURATION

## /Lotus/Powersuits/PowersuitAbilities/InkCloneAbility
// 3 - SELF PORTRAIT
Drain: <ENERGY> 50 $EFFICIENCY
Damage: <DT_CORROSIVE> 550 $STRENGTH
Duration: 30s $DURATION
Radius: 8 - 20m $RANGE
//! Damage Reduction: only the max scales with Strength (10 - 50% -> 10 - 84% at 168%). No $ until a per-value annotation exists.
Damage Reduction: 10 - 50%
Duration / Kill: 3s $DURATION

## /Lotus/Powersuits/PowersuitAbilities/InkBalloonAbility
// 4 - PLEIN AIR
Drain: <ENERGY> 75 $EFFICIENCY
Damage: <DT_CORROSIVE> 250 - 25.000 $STRENGTH
Radius: 18m $RANGE
Duration: 25s $DURATION
Splash Radius: 4m $RANGE
Defense Reduction: 50% $STRENGTH
