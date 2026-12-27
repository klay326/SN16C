// Unit conversion, with the units and values listed in the HP-28S Reference Manual.

import { badType, checked, COMMANDS, fail } from './commands'
import type { Calculator28 } from './calculator'
import { isDirectory, real, type Obj } from './objects'

/** Powers of m, kg, s, A, K, cd, mol. */
type Dims = number[]
export interface Unit { name: string; title: string; value: number; of: string }

const BASE = ['m', 'Kg', 's', 'A', 'K', 'cd', 'mol']

const TABLE = `a|Are|100|m^2
A|Ampere|1|A
acre|Acre|4046.87260987|m^2
arcmin|Minute of arc|4.62962962963E-5|
arcs|Second of arc|7.71604938272E-7|
atm|Atmosphere|101325|Kg/m*s^2
au|Astronomical unit|149597900000|m
A°|Angstrom|1E-10|m
b|Barn|1E-28|m^2
bar|Bar|100000|Kg/m*s^2
bbl|Barrel, oil|.158987294928|m^3
Bq|Becquerel|1|1/s
Btu|International Table Btu|1055.05585262|Kg*m^2/s^2
bu|Bushel|.03523907|m^3
c|Speed of light|299792458|m/s
C|Coulomb|1|A*s
cal|International Table calorie|4.1868|Kg*m^2/s^2
cd|Candela|1|cd
chain|Chain|20.1168402337|m
Ci|Curie|3.7E10|1/s
ct|Carat|.0002|Kg
cu|US cup|2.365882365E-4|m^3
d|Day|86400|s
dyn|Dyne|.00001|Kg*m/s^2
erg|Erg|.0000001|Kg*m^2/s^2
eV|Electron volt|1.60219E-19|Kg*m^2/s^2
F|Farad|1|A^2*s^4/Kg*m^2
fath|Fathom|1.82880365761|m
fbm|Board foot|.002359737216|m^3
fc|Footcandle|.856564774909|cd/m^2
Fdy|Faraday|96487|A*s
fermi|Fermi|1E-15|m
flam|Footlambert|3.42625909964|cd/m^2
ft|International foot|.3048|m
ftUS|Survey foot|.304800609601|m
g|Gram|.001|Kg
ga|Standard freefall|9.80665|m/s^2
gal|US gallon|.003785411784|m^3
galC|Canadian gallon|.00454609|m^3
galUK|UK gallon|.004546092|m^3
gf|Gram-force|.00980665|Kg*m/s^2
grad|Grade|.0025|
grain|Grain|.00006479891|Kg
Gy|Gray|1|m^2/s^2
h|Hour|3600|s
H|Henry|1|Kg*m^2/A^2*s^2
hp|Horsepower|745.699871582|Kg*m^2/s^3
Hz|Hertz|1|1/s
in|Inch|.0254|m
inHg|Inches of mercury|3386.38815789|Kg/m*s^2
inH2O|Inches of water|248.84|Kg/m*s^2
J|Joule|1|Kg*m^2/s^2
kip|Kilopound-force|4448.22161526|Kg*m/s^2
knot|Knot|.514444444444|m/s
kph|Kilometer per hour|.277777777778|m/s
l|Liter|.001|m^3
lam|Lambert|3183.09886184|cd/m^2
lb|Avoirdupois pound|.45359237|Kg
lbf|Pound-force|4.44822161526|Kg*m/s^2
lbt|Troy lb|.3732417|Kg
lm|Lumen|7.95774715459E-2|cd
lx|Lux|7.95774715459E-2|cd/m^2
lyr|Light year|9.46052840488E15|m
m|Meter|1|m
mho|Mho|1|A^2*s^3/Kg*m^2
mi|International mile|1609.344|m
mil|Mil|.0000254|m
min|Minute|60|s
miUS|US statute mile|1609.34721869|m
mmHg|Millimeter of mercury|133.322368421|Kg/m*s^2
mol|Mole|1|mol
mph|Miles per hour|.44704|m/s
N|Newton|1|Kg*m/s^2
nmi|Nautical mile|1852|m
ohm|Ohm|1|Kg*m^2/A^2*s^3
oz|Ounce|.028349523125|Kg
ozfl|US fluid oz|2.95735295625E-5|m^3
ozt|Troy oz|.031103475|Kg
ozUK|UK fluid oz|.000028413075|m^3
P|Poise|.1|Kg/m*s
Pa|Pascal|1|Kg/m*s^2
pc|Parsec|3.08567818585E16|m
pdl|Poundal|.138254954376|Kg*m/s^2
ph|Phot|795.774715459|cd/m^2
pk|Peck|.0088097675|m^3
psi|Pounds per square inch|6894.75729317|Kg/m*s^2
pt|Pint|.000473176473|m^3
qt|Quart|.000946352946|m^3
r|Radian|.159154943092|
R|Roentgen|.000258|A*s/Kg
rad|Rad|.01|m^2/s^2
rd|Rod|5.02921005842|m
rem|Rem|.01|m^2/s^2
s|Second|1|s
S|Siemens|1|A^2*s^3/Kg*m^2
sb|Stilb|10000|cd/m^2
slug|Slug|14.5939029372|Kg
sr|Steradian|7.95774715459E-2|
st|Stere|1|m^3
St|Stokes|.0001|m^2/s
Sv|Sievert|1|m^2/s^2
t|Metric ton|1000|Kg
T|Tesla|1|Kg/A*s^2
tbsp|Tablespoon|1.47867647813E-5|m^3
therm|EEC therm|105506000|Kg*m^2/s^2
ton|Short ton|907.18474|Kg
tonUK|Long ton|1016.0469088|Kg
torr|Torr|133.322368421|Kg/m*s^2
tsp|Teaspoon|4.92892159375E-6|m^3
u|Unified atomic mass|1.66057E-27|Kg
V|Volt|1|Kg*m^2/A*s^3
W|Watt|1|Kg*m^2/s^3
Wb|Weber|1|Kg*m^2/A*s^2
yd|International yard|.9144|m
yr|Year|31556925.9747|s
°|Degree|2.77777777778E-3|
°C|Degree Celsius|1|K
°F|Degree Fahrenheit|.555555555556|K
°K|Degree Kelvin|1|K
°R|Degree Rankine|.555555555556|K
µ|Micron|1E-6|m`

export const UNITS: Unit[] = TABLE.split('\n').map((line) => {
  const [name, title, value, of] = line.split('|') as [string, string, string, string]
  return { name, title, value: Number(value), of }
})

const PREFIXES: Record<string, number> = { E: 18, P: 15, T: 12, G: 9, M: 6, k: 3, K: 3, h: 2, H: 2, D: 1, d: -1, c: -2, m: -3, µ: -6, n: -9, p: -12, f: -15, a: -18 }

/** Zero of each temperature scale, in that scale's degrees above absolute zero. */
const TEMPERATURE: Record<string, [number, number]> = { '°C': [1, 273.15], '°F': [5 / 9, 459.67], '°K': [1, 0], '°R': [5 / 9, 0] }

const bad = (): never => fail('Invalid Unit String')

interface Quantity { value: number; dims: Dims }
const unity = (): Quantity => ({ value: 1, dims: BASE.map(() => 0) })

function multiply(into: Quantity, by: Quantity, power: number): void {
  into.value *= by.value ** power
  into.dims = into.dims.map((d, i) => d + by.dims[i]! * power)
}

function single(c: Calculator28 | null, name: string, depth: number): Quantity {
  if (name === '1') return unity()
  const base = BASE.indexOf(name === '°K' ? 'K' : name)
  if (base >= 0) return { value: 1, dims: BASE.map((_, i) => Number(i === base)) }
  const known = UNITS.find((u) => u.name === name)
  if (known) return { ...parse(c, known.of || '1', depth + 1, known.value) }
  // A user's unit is a variable holding { value "unit" }.
  const user = c?.lookup(name)
  if (user && !isDirectory(user) && user.t === 'list') {
    const [value, of] = user.v
    if (value?.t !== 'real' || (of?.t !== 'str' && of?.t !== 'name')) return bad()
    return parse(c, of.v, depth + 1, value.v)
  }
  const power = PREFIXES[name[0]!]
  if (power !== undefined && name.length > 1 && (UNITS.some((u) => u.name === name.slice(1)) || BASE.includes(name.slice(1)))) {
    const inner = single(c, name.slice(1), depth)
    return { value: inner.value * 10 ** power, dims: inner.dims }
  }
  return bad()
}

/** A unit string: products of powers, with at most one / before the inverse units. */
export function parse(c: Calculator28 | null, text: string, depth = 0, scale = 1): Quantity {
  if (depth > 8) return bad()
  const sides = text.trim().split('/')
  if (sides.length > 2) return bad()
  const out = unity()
  out.value = scale
  sides.forEach((side, k) => {
    for (const factor of side.split('*')) {
      const match = /^([^\s^*/]+?)(?:\^(\d))?$/.exec(factor.trim())
      if (!match) return bad()
      multiply(out, single(c, match[1]!, depth), (k ? -1 : 1) * Number(match[2] ?? 1))
    }
  })
  return out
}

export function convert(c: Calculator28 | null, x: number, from: string, to: string): number {
  const [a, b] = [TEMPERATURE[from], TEMPERATURE[to]]
  if (a && b) return ((x + a[1]) * a[0]) / b[0] - b[1]
  const source = parse(c, from)
  const target = parse(c, to)
  if (source.dims.join() !== target.dims.join()) return fail('Inconsistent Units')
  return (x * source.value) / target.value
}

const text = (o: Obj): string => (o.t === 'str' || o.t === 'name' ? o.v : o.t === 'cmd' ? o.v : badType())

COMMANDS['CONVERT'] = (c) => {
  const [x, from, to] = c.take(3) as [Obj, Obj, Obj]
  if (x.t !== 'real') return badType()
  c.push(real(checked(convert(c, x.v, text(from), text(to)))), to)
}
