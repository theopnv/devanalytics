import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import { complexityRule } from './eslint-complexity.mts';

function lint(code: string, limits: { cognitive: number; cyclomatic: number }): string[] {
  const messages = new Linter().verify(code, [{
    plugins: { local: { rules: { complexity: complexityRule } } },
    rules: { 'local/complexity': ['error', limits] },
  }]);
  return messages.map((message) => message.message);
}

describe('complexityRule', () => {
  const code = 'function f(a) { if (a) { if (a.b) { return 1; } } return 2; }';

  it('reports each score that is above its limit', () => {
    // Act
    const result = lint(code, { cognitive: 2, cyclomatic: 2 });

    // Assert
    expect(result).toEqual([
      'The cognitive complexity of this function is 3, and the limit is 2.',
      'The cyclomatic complexity of this function is 3, and the limit is 2.',
    ]);
  });

  it('accepts a score equal to the limit', () => {
    // Act
    const result = lint(code, { cognitive: 3, cyclomatic: 3 });

    // Assert
    expect(result).toEqual([]);
  });
});
