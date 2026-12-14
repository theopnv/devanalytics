import { AST_NODE_TYPES, type TSESTree } from '@typescript-eslint/typescript-estree';
import { childNodes, isFunctionNode } from './naming.ts';
import type { FunctionNode } from './naming.ts';

export interface Scores {
  cognitive: number;
  cyclomatic: number;
}

type Walk = (node: TSESTree.Node | null, nesting: number) => number;

const LOOPS = new Set<string>([
  AST_NODE_TYPES.ForStatement,
  AST_NODE_TYPES.ForInStatement,
  AST_NODE_TYPES.ForOfStatement,
  AST_NODE_TYPES.WhileStatement,
  AST_NODE_TYPES.DoWhileStatement,
]);
const BRANCHES = new Set<string>([...LOOPS, AST_NODE_TYPES.IfStatement, AST_NODE_TYPES.ConditionalExpression, AST_NODE_TYPES.LogicalExpression]);

type Loop = TSESTree.ForStatement | TSESTree.ForInStatement | TSESTree.ForOfStatement | TSESTree.WhileStatement | TSESTree.DoWhileStatement;

function isLoop(node: TSESTree.Node): node is Loop {
  return LOOPS.has(node.type);
}

function cyclomaticOf(node: TSESTree.Node): number {
  const isBranch = BRANCHES.has(node.type) || (node.type === AST_NODE_TYPES.SwitchCase && node.test !== null);
  return childNodes(node).filter((child) => !isFunctionNode(child)).reduce((sum, child) => sum + cyclomaticOf(child), isBranch ? 1 : 0);
}

/** Lists the `&&` and `||` of one condition in source order, and the operands between them. */
function flattenLogical(node: TSESTree.Node): { operators: string[]; operands: TSESTree.Node[] } {
  if (node.type !== AST_NODE_TYPES.LogicalExpression || node.operator === '??') {
    return { operators: [], operands: [node] };
  }
  const left = flattenLogical(node.left);
  const right = flattenLogical(node.right);
  return { operators: [...left.operators, node.operator, ...right.operators], operands: [...left.operands, ...right.operands] };
}

function scoreLogical(node: TSESTree.LogicalExpression, nesting: number, walk: Walk): number {
  if (node.operator === '??') {
    return walk(node.left, nesting) + walk(node.right, nesting);
  }
  const { operators, operands } = flattenLogical(node);
  const sequences = operators.filter((operator, index) => operator !== operators[index - 1]).length;
  return operands.reduce((sum, operand) => sum + walk(operand, nesting), sequences);
}

function scoreElse(node: TSESTree.Statement | null, nesting: number, walk: Walk): number {
  if (node === null) {
    return 0;
  }
  if (node.type === AST_NODE_TYPES.IfStatement) {
    return 1 + walk(node.test, nesting) + walk(node.consequent, nesting + 1) + scoreElse(node.alternate, nesting, walk);
  }
  return 1 + walk(node, nesting + 1);
}

function scoreIf(node: TSESTree.IfStatement, nesting: number, walk: Walk): number {
  return 1 + nesting + walk(node.test, nesting) + walk(node.consequent, nesting + 1) + scoreElse(node.alternate, nesting, walk);
}

function scoreJump(node: TSESTree.BreakStatement | TSESTree.ContinueStatement): number {
  return node.label ? 1 : 0;
}

/** Lists the children that a structure nests, such as the body of a loop and not its condition. Null for a node that nests nothing. */
function nestedChildren(node: TSESTree.Node): TSESTree.Node[] | null {
  if (node.type === AST_NODE_TYPES.ConditionalExpression) {
    return [node.consequent, node.alternate];
  }
  if (node.type === AST_NODE_TYPES.SwitchStatement) {
    return node.cases;
  }
  if (node.type === AST_NODE_TYPES.CatchClause || isLoop(node)) {
    return [node.body];
  }
  return null;
}

function scoreChildren(node: TSESTree.Node, nesting: number, walk: Walk): number {
  const nested = nestedChildren(node);
  const own = nested ? 1 + nesting : 0;
  return childNodes(node).reduce((sum, child) => sum + walk(child, nested?.includes(child) ? nesting + 1 : nesting), own);
}

const walkCognitive: Walk = (node, nesting) => {
  if (node === null || isFunctionNode(node)) {
    return 0;
  }
  switch (node.type) {
    case AST_NODE_TYPES.IfStatement:
      return scoreIf(node, nesting, walkCognitive);
    case AST_NODE_TYPES.LogicalExpression:
      return scoreLogical(node, nesting, walkCognitive);
    case AST_NODE_TYPES.BreakStatement:
    case AST_NODE_TYPES.ContinueStatement:
      return scoreJump(node);
    default:
      return scoreChildren(node, nesting, walkCognitive);
  }
};

/** Scores one function. A function inside it has its own score and adds nothing here, so a sum over functions counts each branch once. */
export function scoreFunction(fn: FunctionNode): Scores {
  const parts = childNodes(fn).filter((child) => !isFunctionNode(child));
  return {
    cognitive: parts.reduce((sum, part) => sum + walkCognitive(part, 0), 0),
    cyclomatic: parts.reduce((sum, part) => sum + cyclomaticOf(part), 1),
  };
}
