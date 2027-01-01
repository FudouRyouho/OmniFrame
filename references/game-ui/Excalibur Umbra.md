// Nota: No tengo el normal y tecnicamente son lo mismo, pero no xd
# EXCALIBUR UMBRA — /Lotus/Powersuits/Excalibur/ExcaliburUmbra

##P Umbra exhibits sentience in combat without Transference control. Attacks 10% faster and deals 10% more damage while wielding swords.

## /Lotus/Powersuits/PowersuitAbilities/UmbraSlashDashNewAbility
// 1 - SLASH DASH
Drain: <ENERGY> 25 $EFFICIENCY
Range: 20m $RANGE
Chain Range: 7m $RANGE
#### SURGING DASH
Bonus Combo Hits: 8 $STRENGTH
#### PURGING SLASH
Debuff Amount: 4 $STRENGTH
Shield: <SHIELD> 70%

## /Lotus/Powersuits/PowersuitAbilities/UmbraRadialRoarAbility
// 2 - RADIAL HOWL
Drain: <ENERGY> 50 $EFFICIENCY
Radius: 25m $RANGE
Duration: 15s $DURATION
#### RADIANT FINISH
Finisher Damage: 300% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/UmbraRadialJavelinAbility
// 3 - RADIAL JAVELIN
Drain: <ENERGY> 75 $EFFICIENCY
Radius: 25m $RANGE
// Split, status chance and forced Slash from the wiki, not the UI: wiki/warframes/excalibur/radial-javelin.wikitext
Damage: <DT_SLASH> <DT_IMPACT> <DT_PUNCTURE> 1.000 $STRENGTH <split:slash=1/3,impact=1/3,puncture=1/3/> <status:0.1/> <forced:slash/>
#### FURIOUS JAVELIN
Melee Damage: 15% $STRENGTH
Duration: 16s $DURATION

## /Lotus/Powersuits/PowersuitAbilities/UmbraSwordOfDoomAbility
// 4 - EXALTED BLADE
Drain: <ENERGY> 25 $EFFICIENCY
Drain / Second: <ENERGY> 2,5 $DRAIN
Damage: <DT_SLASH> <DT_IMPACT> <DT_PUNCTURE> 250 $STRENGTH
Blind Radius: 5m $RANGE
Blind Duration: 6s $DURATION
#### CHROMATIC BLADE
Status Chance: 300% $STRENGTH
