# BANSHEE — /Lotus/Powersuits/Banshee/Banshee

##P Banshee pierces the ears of enemies within a 20m radius when casting Abilities, applying max <DT_PUNCTURE_COLOR> Puncture Status Effect. Additionally, Banshee's weapon noise is hushed.

## /Lotus/Powersuits/PowersuitAbilities/PushAbility
// 1 - SONIC BOOM
Drain: <ENERGY> 25 $EFFICIENCY
Range: 15m $RANGE
Damage: <DT_IMPACT> 250 $STRENGTH
Push Force: 5 $STRENGTH
Armor Reduction: 70% $STRENGTH
#### SONIC SIPHON
Duration: 20s $DURATION
Armor / Enemy: 50 $STRENGTH
Max Armor: 1.500

## /Lotus/Powersuits/PowersuitAbilities/SonarAbility
// 2 - SONAR
Drain: <ENERGY> 50 $EFFICIENCY
Radius: 35m $RANGE
Duration: 30s $DURATION
Damage Multiplier: 5x $STRENGTH
#### RESONANCE
Duration: 100%

## /Lotus/Powersuits/PowersuitAbilities/SilenceAbility
// 3 - SILENCE
Drain: <ENERGY> 75 $EFFICIENCY
Radius: 20m $RANGE
Duration: 30s $DURATION
#### SAVAGE SILENCE
// Sin confirmar: con 199% de Strength la pantalla marca 697% y no 796% (parece escalar al 75%).
Finisher Damage: 400% $STRENGTH

## /Lotus/Powersuits/PowersuitAbilities/SonicEarthQuakeAbility
// 4 - SOUND QUAKE
// Capturada con Gaseous Quake puesto: falta ver el panel sin el augment.
Drain: <ENERGY> 100 $EFFICIENCY
// Sin confirmar qué la escala: con 215% de Duration y 45% de Efficiency marca 13,44s.
Duration: 25s
Radius: 20m $RANGE
Damage / Second: <DT_BLAST> 200 $STRENGTH
#### GASEOUS QUAKE
Drain / Second: <ENERGY> 16 $DRAIN
Drain Increase / Second: <ENERGY> 1,2x
Damage Increase / Second: 2,75x
Max Damage Iterations: 10
