# XAKU — /Lotus/Powersuits/BrokenFrame/BrokenFrame

##P 25% Damage Reduction on AOE attacks and chance to avoid incoming weapon damage.

## /Lotus/Powersuits/PowersuitAbilities/BrokenRotAbility
// 1 - XATA'S WHISPER
Drain: <ENERGY> 25 $EFFICIENCY
Extra Damage: <DT_VOID> 26% $STRENGTH <extra-hit:weapon/>
Duration: 35s $DURATION

## /Lotus/Powersuits/PowersuitAbilities/BrokenGraspAbility
// 2 - GRASP OF LOHK
Drain: <ENERGY> 50 $EFFICIENCY
Grab Range: 15m $RANGE
Duration: 12s $DURATION
Max Targets: 6 $RANGE
Range: 8m $RANGE
Damage: <DT_VOID> 50 $STRENGTH
#### VAMPIRIC GRASP
Health: 25 $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/BrokenEmbraceAbility
// 3 - THE LOST
Drain: <ENERGY> 75 $EFFICIENCY
### ACCUSE
Radius: 11m $RANGE
Duration: 16s $DURATION
Max Targets: 8 $STRENGTH
### GAZE
Range: 25m $RANGE
Radius: 12m $RANGE
//! Defense Reduction is capped at 100% (50% shows 100% at 204% Strength); the cap annotation is not parsed yet.
Defense Reduction: 50% $STRENGTH
Duration: 14s $DURATION
### DENY
Range: 40m $RANGE
Damage: <DT_VOID> 4.000 $STRENGTH
Duration: 14s $DURATION
#### THE RELENTLESS LOST
Strength: 35%
Efficiency: 15%

## /Lotus/Powersuits/PowersuitAbilities/BrokenDestructAbility
// 4 - THE VAST UNTIME
Drain: <ENERGY> 100 $EFFICIENCY
Range: 25m $RANGE
Damage: <DT_VOID> 1.200 $STRENGTH
Duration: 25s $DURATION
Damage Vulnerability: <DT_VOID> 50%
Slow: 25% $STRENGTH
Dodge Chance: 75%
#### UNTIME RIFT
Range: 15m $RANGE
