import assert from 'node:assert/strict'
import test from 'node:test'

import { dropImpossibleDamage } from './impossible-damage.mjs'

const garbage = () => ({ damagePerShot: [0, 0, 0, 0, 44497785000000000], damage: { total: 0, cold: 44497785000000000 } })

test('un daño imposible se quita y el crudo de DE queda intacto', () => {
  const item = garbage()
  assert.equal(dropImpossibleDamage({ Misc: [item] }), 1)
  assert.deepEqual(item, { damagePerShot: [0, 0, 0, 0, 44497785000000000] })
})

test('también se quita en los componentes', () => {
  const weapon = { damagePerShot: [10], damage: { total: 10, impact: 10 }, components: [garbage()] }
  assert.equal(dropImpossibleDamage({ Melee: [weapon] }), 1)
  assert.deepEqual(weapon.damage, { total: 10, impact: 10 })
  assert.equal('damage' in weapon.components[0], false)
})

test('un daño real, por alto que sea, no se toca', () => {
  const item = { damagePerShot: [12000.5], damage: { total: 12000.5, impact: 12000.5 } }
  assert.equal(dropImpossibleDamage({ Primary: [item, { name: 'sin daño' }] }), 0)
  assert.equal(item.damage.impact, 12000.5)
})
