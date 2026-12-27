// The array commands.

import { badType, COMMANDS, checked, fail, type Command } from './commands'
import type { Calculator28 } from './calculator'
import { arrayOperator, determinant, entries, fromEntries, imag, isArr, magnitudes, make, multiply, scalar, scalarOf, times, transpose, type ArrObj, type Z } from './cmatrix'
import { ArrayFault, matrix } from './matrix'
import { real, type Obj } from './objects'

const define = (name: string, command: Command) => (COMMANDS[name] = command)

// Commands.
const array = (o: Obj): ArrObj => (isArr(o) ? o : badType())
const dimensions = (o: Obj): number[] => (o.t === 'list' ? o.v.map((x) => (x.t === 'real' && x.v >= 1 && x.v <= 100 ? Math.round(x.v) : fail('Bad Argument Value'))) : o.t === 'real' && o.v >= 1 && o.v <= 1000 ? [Math.round(o.v)] : fail('Bad Argument Value'))
const count = (shape: number[]) => shape.reduce((a, b) => a * b, 1)

/** Takes an array, or a name holding one, and puts the result back where it came from. */
function inPlace(c: Calculator28, target: Obj, f: (a: ArrObj) => ArrObj): void {
  const result = f(array(c.contents(target)))
  if (target.t === 'name') c.store(target.v, result)
  else c.push(result)
}

define('→ARRY', (c) => {
  const shape = dimensions(c.pop())
  c.push(fromEntries(c.take(count(shape)), shape))
})
define('ARRY→', (c) => {
  const a = array(c.pop())
  c.push(...entries(a), { t: 'list', v: matrix.size(a.v).map(real) })
})
define('DET', (c) => c.push(determinant(array(c.pop()))))
define('TRN', (c) => inPlace(c, c.pop(), transpose))
define('RNRM', (c) => c.push(real(checked(matrix.rowNorm(magnitudes(array(c.pop())))))))
define('CNRM', (c) => c.push(real(checked(matrix.rowNorm(matrix.transpose(magnitudes(array(c.pop()))))))))
define('DOT', (c) => {
  const [a, b] = c.take(2).map(array) as [ArrObj, ArrObj]
  if (matrix.size(a.v).join() !== matrix.size(b.v).join()) throw new ArrayFault('Invalid Dimension')
  const other = entries(b).map(scalarOf)
  const sum = entries(a).map((o, i) => times(scalarOf(o), other[i]!)).reduce((s, v): Z => [s[0] + v[0], s[1] + v[1]], [0, 0])
  c.push(scalar(sum, Boolean(a.im || b.im)))
})
define('CROSS', (c) => {
  const [a, b] = c.take(2).map(array) as [ArrObj, ArrObj]
  if (a.im || b.im) return badType()
  c.push(make(matrix.cross(a.v, b.v)))
})
define('CON', (c) => {
  const [shapeOrArray, value] = c.take(2) as [Obj, Obj]
  scalarOf(value)
  const fill = (shape: number[]) => fromEntries(Array<Obj>(count(shape)).fill(value), shape)
  if (shapeOrArray.t === 'list' || shapeOrArray.t === 'real') return c.push(fill(dimensions(shapeOrArray)))
  inPlace(c, shapeOrArray, (a) => fill(matrix.size(a.v)))
})
define('IDN', (c) => {
  const o = c.pop()
  const identity = (n: number): ArrObj => make(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => Number(i === j))))
  if (o.t === 'real') return o.v >= 1 && o.v <= 100 ? c.push(identity(Math.round(o.v))) : fail('Bad Argument Value')
  inPlace(c, o, (a) => {
    const [n, m] = matrix.size(a.v)
    if (n !== m) throw new ArrayFault('Invalid Dimension')
    return identity(n!)
  })
})
define('RDM', (c) => {
  const [target, dims] = c.take(2) as [Obj, Obj]
  const shape = dimensions(dims)
  inPlace(c, target, (a) => {
    const items = entries(a)
    const nothing: Obj = a.im ? { t: 'cplx', re: 0, im: 0 } : real(0)
    return fromEntries(Array.from({ length: count(shape) }, (_, i) => items[i] ?? nothing), shape)
  })
})
define('RSD', (c) => {
  const [b, a, z] = c.take(3).map(array) as [ArrObj, ArrObj, ArrObj]
  c.push(arrayOperator('-', b, multiply(a, z)))
})

const arrays = (name: string, f: (o: Obj) => Obj | null) => {
  const before = COMMANDS[name]!
  define(name, (c) => {
    const result = c.stack.length ? f(c.peek(1)) : null
    if (result === null) return before(c)
    c.pop()
    c.push(result)
  })
}
arrays('RE', (o) => (isArr(o) ? make(o.v) : null))
arrays('IM', (o) => (isArr(o) ? make(imag(o)) : null))
const splitScalar = COMMANDS['C→R']!
define('C→R', (c) => {
  if (!c.stack.length || !isArr(c.peek(1))) return splitScalar(c)
  const a = array(c.pop())
  c.push(make(a.v), make(imag(a)))
})
const joinScalar = COMMANDS['R→C']!
define('R→C', (c) => {
  if (c.stack.length < 2 || !isArr(c.peek(1))) return joinScalar(c)
  const [a, b] = c.take(2).map(array) as [ArrObj, ArrObj]
  if (a.im || b.im || matrix.size(a.v).join() !== matrix.size(b.v).join()) return badType()
  c.push(make(a.v, b.v))
})

// GETI and PUTI step an index along; flag 46 marks its return to the start.
function advance(c: Calculator28, index: Obj, source: Obj): Obj {
  const shape = isArr(source) ? matrix.size(source.v) : source.t === 'list' ? [source.v.length] : badType()
  const parts = index.t === 'real' ? [index.v] : index.t === 'list' ? index.v.map((x) => (x.t === 'real' ? x.v : badType())) : badType()
  let at = parts.length === 1 ? Math.round(parts[0]!) : (Math.round(parts[0]!) - 1) * shape[1]! + Math.round(parts[1]!)
  const wrapped = at >= count(shape)
  if (wrapped) at = 0
  c.setFlag(46, wrapped)
  if (index.t === 'real') return real(at + 1)
  return { t: 'list', v: parts.length === 1 ? [real(at + 1)] : [real(Math.floor(at / shape[1]!) + 1), real((at % shape[1]!) + 1)] }
}
define('GETI', (c) => {
  const [o, index] = c.take(2) as [Obj, Obj]
  const source = c.contents(o)
  c.push(o, index)
  c.command('GET')
  const element = c.pop()
  c.push(o, advance(c, index, source), element)
})
define('PUTI', (c) => {
  const [o, index, value] = c.take(3) as [Obj, Obj, Obj]
  const source = c.contents(o)
  c.push(o, index, value)
  c.command('PUT')
  const result = o.t === 'name' ? o : c.pop()
  c.push(result, advance(c, index, source))
})
