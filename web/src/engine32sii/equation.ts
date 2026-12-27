// HP-32SII-style equations: a list of tokens with the calculator's operator precedence
// (parentheses and functions, powers, unary minus, × ÷, + −, then =).

export type Token = string

export interface Functions {
  call(name: string, value: number): number
  apply(op: string, a: number, b: number): number
  variable(name: string): number
  invalid(): never
}

export function evaluate(tokens: Token[], f: Functions): number {
  let at = 0
  const peek = () => tokens[at]
  const eat = (t: Token) => (peek() === t ? (at++, true) : false)

  const atom = (): number => {
    const t = tokens[at++]
    if (t === undefined) return f.invalid()
    if (/^[\d.]+(E-?\d+)?$/.test(t)) {
      const v = Number(t)
      return Number.isNaN(v) ? f.invalid() : v
    }
    if (/^[A-Z]$|^i$/.test(t)) return f.variable(t)
    if (t === 'π') return Math.PI
    if (t.endsWith('(')) {
      const v = equality()
      // The closing parenthesis at the end of an equation is optional.
      if (!eat(')') && at < tokens.length) return f.invalid()
      return t === '(' ? v : f.call(t.slice(0, -1), v)
    }
    return f.invalid()
  }
  const power = (): number => {
    let v = atom()
    while (eat('^')) v = f.apply('^', v, peek() === '-' ? (at++, -atom()) : atom())
    return v
  }
  const unary = (): number => (eat('-') ? -unary() : power())
  const product = (): number => {
    let v = unary()
    while (peek() === '×' || peek() === '÷') v = f.apply(tokens[at++]!, v, unary())
    return v
  }
  const sum = (): number => {
    let v = product()
    while (peek() === '+' || peek() === '-') v = f.apply(tokens[at++]!, v, product())
    return v
  }
  // Inside an equation "=" is a subtraction: the value is the left side less the right.
  const equality = (): number => {
    const v = sum()
    return eat('=') ? f.apply('-', v, sum()) : v
  }

  const value = equality()
  return at === tokens.length ? value : f.invalid()
}

export const variablesIn = (tokens: Token[]): string[] => [...new Set(tokens.filter((t) => /^[A-Z]$|^i$/.test(t)))]
