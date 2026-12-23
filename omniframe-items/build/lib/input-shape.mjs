// Measures the shape and volume of every pipeline input. It only reports: nothing is rejected here.
// The report is the evidence the failure contract (#121) needs before it can require a shape.
import { mkdir, writeFile } from 'node:fs/promises'

const typeOf = (value) => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value)

export function describeInput(input) {
  const type = typeOf(input)
  const rows = type === 'array' ? input : type === 'object' ? Object.values(input) : []
  const records = {}
  const seen = new Map()
  for (const row of rows) {
    const rowType = typeOf(row)
    records[rowType] = (records[rowType] ?? 0) + 1
    if (rowType !== 'object') continue
    for (const [key, value] of Object.entries(row)) {
      const field = seen.get(key) ?? { present: 0, types: new Set() }
      field.present += 1
      field.types.add(typeOf(value))
      seen.set(key, field)
    }
  }
  const fields = Object.fromEntries(
    [...seen.keys()].sort().map((key) => [key, { present: seen.get(key).present, types: [...seen.get(key).types].sort() }]),
  )
  return { type, count: rows.length, records, fields }
}

export async function writeInputReport(file, inputs, limitations = {}, log = console.log) {
  const report = {}
  for (const name of Object.keys(inputs).sort()) {
    const limitation = limitations[name]
    report[name] = { ...describeInput(inputs[name]), ...(limitation && { limitation }) }
    log(`· input ${name}: ${report[name].count} records${limitation ? ` — limitation: ${limitation}` : ''}`)
  }
  await mkdir(new URL('./', file), { recursive: true })
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`)
}
