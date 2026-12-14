import { parse } from '@typescript-eslint/typescript-estree';
import { describe, expect, it } from 'vitest';
import { nameFunctions } from './naming.ts';
import { scoreFunction } from './score.ts';

function scoresOf(code: string) {
  const functions = nameFunctions(parse(code, { loc: true, range: true, jsx: true }));
  return Object.fromEntries(functions.map((fn) => [fn.qualifiedName, scoreFunction(fn.node)]));
}

const scoreBody = (body: string) => scoresOf(`async function f(a, b, c, d) { ${body} }`)['f'];

describe('cognitive score', () => {
  it.each([
    ['straight code', 'g(a); return b;', 0],
    ['if', 'if (a) { g(); }', 1],
    ['if and else', 'if (a) { g(); } else { h(); }', 2],
    ['else if adds 1 with no nesting', 'if (a) { g(); } else if (b) { h(); } else { i(); }', 3],
    ['an if inside an else block is nested', 'if (a) { g(); } else { if (b) { h(); } }', 4],
    ['an if inside an else if is nested once', 'if (a) { g(); } else if (b) { if (c) { h(); } }', 4],
    ['nested ifs', 'if (a) { if (b) { if (c) { g(); } } }', 6],
    ['ternary', 'return a ? b : c;', 1],
    ['nested ternary', 'return a ? b : c ? d : 0;', 3],
    ['a ternary in a condition is not nested', 'if (a ? b : c) { g(); }', 2],
    ['a switch counts once for all cases', 'switch (a) { case 1: g(); break; case 2: h(); break; default: i(); }', 1],
    ['an if in a case is nested', 'switch (a) { case 1: if (b) { g(); } }', 3],
    ['for', 'for (let i = 0; i < a; i++) { if (b) { g(); } }', 3],
    ['for in', 'for (const k in a) { if (b) { g(); } }', 3],
    ['for of', 'for (const k of a) { if (b) { g(); } }', 3],
    ['while', 'while (a) { if (b) { g(); } }', 3],
    ['do while', 'do { if (b) { g(); } } while (a)', 3],
    ['try and finally add nothing, catch nests', 'try { if (a) { g(); } } catch { if (b) { h(); } } finally { i(); }', 4],
    ['break and continue without a label', 'for (const k of a) { if (b) { continue; } break; }', 3],
    ['break and continue with a label', 'x: for (const k of a) { for (const l of k) { if (b) { continue x; } break x; } }', 8],
    ['one sequence of like operators', 'return a && b && c && d;', 1],
    ['a change of operator', 'return a && b || c && d;', 3],
    ['brackets around like operators', 'return a && (b && c);', 1],
    ['a negated group is a new sequence', 'return a && !(b && c);', 2],
    ['nullish coalescing is a shorthand', 'return a ?? b ?? c;', 0],
    ['logical operators below a nullish operator', 'return (a && b) ?? (c || d);', 2],
    ['optional chaining is a shorthand', 'return a?.b?.c;', 0],
    ['logical operators do not add nesting', 'if (a) { if (b && c) { g(); } }', 4],
  ])('%s', (_name, body, expected) => {
    // Act
    const result = scoreBody(body);

    // Assert
    expect(result?.cognitive).toBe(expected);
  });

  // The two worked examples in the specification: "Cognitive Complexity", G. Ann Campbell.
  it('scores the sumOfPrimes example as 7', () => {
    // Act
    const result = scoresOf(`function sumOfPrimes(max) {
      let total = 0;
      OUT: for (let i = 1; i <= max; ++i) {
        for (let j = 2; j < i; ++j) {
          if (i % j === 0) {
            continue OUT;
          }
        }
        total += i;
      }
      return total;
    }`);

    // Assert
    expect(result['sumOfPrimes']).toEqual({ cognitive: 7, cyclomatic: 4 });
  });

  it('scores the getWords example as 1', () => {
    // Act
    const result = scoresOf(`function getWords(number) {
      switch (number) {
        case 1: return 'one';
        case 2: return 'a couple';
        case 3: return 'a few';
        default: return 'lots';
      }
    }`);

    // Assert
    expect(result['getWords']).toEqual({ cognitive: 1, cyclomatic: 4 });
  });
});

describe('cyclomatic score', () => {
  it.each([
    ['straight code', 'return a;', 1],
    ['if and else', 'if (a) { g(); } else { h(); }', 2],
    ['else if', 'if (a) { g(); } else if (b) { h(); }', 3],
    ['ternary', 'return a ? b : c;', 2],
    ['each case except default', 'switch (a) { case 1: g(); break; case 2: h(); break; default: i(); }', 3],
    ['each loop', 'for (;;) { g(); } for (const k in a) { g(); } for (const k of a) { g(); } while (a) { g(); } do { g(); } while (a)', 6],
    ['each logical operator', 'return (a && b && c || d) ?? a;', 5],
    ['try and catch', 'try { g(); } catch { h(); }', 1],
    ['optional chaining', 'return a?.b?.c;', 1],
  ])('%s', (_name, body, expected) => {
    // Act
    const result = scoreBody(body);

    // Assert
    expect(result?.cyclomatic).toBe(expected);
  });
});

describe('scoreFunction', () => {
  it('scores a nested function alone, from nesting 0', () => {
    // Act
    const result = scoresOf('function outer(a) { if (a) { const inner = (b) => { if (b) { g(); } }; } }');

    // Assert
    expect(result).toEqual({
      outer: { cognitive: 1, cyclomatic: 2 },
      'outer > inner': { cognitive: 1, cyclomatic: 2 },
    });
  });

  it('counts a branch in a parameter default and in an arrow expression body', () => {
    // Act
    const result = scoresOf('const f = (a, b = a ? 1 : 2) => a && b;');

    // Assert
    expect(result['f']).toEqual({ cognitive: 2, cyclomatic: 3 });
  });

  it('scores 0 for an arrow function that returns a function', () => {
    // Act
    const result = scoresOf('const f = (a) => (b) => a && b;');

    // Assert
    expect(Object.values(result)).toEqual([{ cognitive: 0, cyclomatic: 1 }, { cognitive: 1, cyclomatic: 2 }]);
  });

  it('counts the branches in JSX', () => {
    // Act
    const result = scoresOf('function View({ a, b }) { return <p title={a ? "x" : "y"}>{b && <i />}</p>; }');

    // Assert
    expect(result['View']).toEqual({ cognitive: 2, cyclomatic: 3 });
  });
});
