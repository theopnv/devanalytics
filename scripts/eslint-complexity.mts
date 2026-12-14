import type { Rule } from 'eslint';
import type { FunctionNode } from '../metrics/complexity/naming.ts';
import { scoreFunction } from '../metrics/complexity/score.ts';

interface Limits {
  cognitive: number;
  cyclomatic: number;
}

/** Reports a function above a limit, with the scores that the `complexity` metric stores. */
export const complexityRule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    schema: [{
      type: 'object',
      properties: { cognitive: { type: 'integer', minimum: 0 }, cyclomatic: { type: 'integer', minimum: 0 } },
      required: ['cognitive', 'cyclomatic'],
      additionalProperties: false,
    }],
    messages: { above: 'The {{name}} complexity of this function is {{score}}, and the limit is {{limit}}.' },
  },
  create(context) {
    const limits = context.options[0] as Limits;
    const check = (node: Rule.Node) => {
      const scores = scoreFunction(node as unknown as FunctionNode);
      for (const name of ['cognitive', 'cyclomatic'] as const) {
        if (scores[name] > limits[name]) {
          context.report({ node, messageId: 'above', data: { name, score: String(scores[name]), limit: String(limits[name]) } });
        }
      }
    };
    return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check };
  },
};
