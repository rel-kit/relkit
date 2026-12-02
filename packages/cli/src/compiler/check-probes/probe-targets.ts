/** Decides which expressions a probe can be placed at, and how. */
import ts from "../../typescript-parser.js";

/** How a probe of a node is written into a copy of its file. */
export type ProbePlacement = "wrap" | "shorthand" | "declaration" | "body" | undefined;

/**
 * Tells whether a node can hold an event function and a probe can read its type.
 * @param node - Expression without assertions and parentheses.
 * @returns True when {@link probePlacement} places it.
 */
export function isProbed(node: ts.Expression): boolean {
  return probePlacement(node) !== undefined;
}

/**
 * Chooses how to read a node's type in place.
 * @param node - Expression without assertions and parentheses.
 * @returns `wrap` for a value, `shorthand` for a shorthand property, `declaration` for a name a
 * variable declares, `body` for a name a parameter declares, and undefined for everything else.
 */
export function probePlacement(node: ts.Expression): ProbePlacement {
  if (ts.isIdentifier(node)) return identifierPlacement(node);
  if (!(
    ts.isPropertyAccessExpression(node) ||
    ts.isElementAccessExpression(node) ||
    ts.isCallExpression(node) ||
    ts.isNewExpression(node) ||
    ts.isConditionalExpression(node) ||
    ts.isAwaitExpression(node) ||
    node.kind === ts.SyntaxKind.ThisKeyword ||
    (ts.isBinaryExpression(node) && !isAssignment(node))
  ))
    return undefined;
  return isValue(node) ? "wrap" : undefined;
}

function identifierPlacement(node: ts.Identifier): ProbePlacement {
  const { parent } = node;
  if (ts.isShorthandPropertyAssignment(parent))
    return isDestructured(parent.parent) ? undefined : "shorthand";
  if (ts.isVariableDeclaration(parent) && parent.name === node) return declarationPlacement(parent);
  if (ts.isParameter(parent) && parent.name === node) return bodyPlacement(parent.parent);
  if (ts.isBindingElement(parent)) {
    if (parent.name !== node) return parent.initializer === node ? "wrap" : undefined;
    let owner: ts.Node = parent;
    while (ts.isBindingElement(owner) || ts.isBindingName(owner)) owner = owner.parent;
    if (ts.isVariableDeclaration(owner)) return declarationPlacement(owner);
    return ts.isParameter(owner) ? bodyPlacement(owner.parent) : undefined;
  }
  // A name that declares, labels or selects is not a value of its own.
  if (
    (ts.isPropertyAccessExpression(parent) && parent.name === node) ||
    (isDeclarationWithName(parent) && parent.name === node) ||
    ts.isBreakOrContinueStatement(parent) ||
    ts.isLabeledStatement(parent) ||
    ts.isMetaProperty(parent) ||
    ts.isJsxAttribute(parent) ||
    ts.isJsxOpeningLikeElement(parent) ||
    ts.isJsxClosingElement(parent) ||
    ts.isQualifiedName(parent)
  )
    return undefined;
  return isValue(node) ? "wrap" : undefined;
}

/** True where `(probe(node), node)` can replace the node. */
function isValue(node: ts.Expression): boolean {
  let outer: ts.Node = node;
  while (
    ts.isParenthesizedExpression(outer.parent) ||
    ts.isAsExpression(outer.parent) ||
    ts.isNonNullExpression(outer.parent) ||
    ts.isSatisfiesExpression(outer.parent)
  )
    outer = outer.parent;
  const { parent } = outer;
  if (ts.isBinaryExpression(parent) && parent.left === outer && isAssignment(parent)) return false;
  if (ts.isPrefixUnaryExpression(parent) || ts.isPostfixUnaryExpression(parent))
    return parent.operator === ts.SyntaxKind.ExclamationToken;
  if (ts.isDeleteExpression(parent) || ts.isExpressionWithTypeArguments(parent)) return false;
  if ((ts.isForOfStatement(parent) || ts.isForInStatement(parent)) && parent.initializer === outer)
    return false;
  // A wrapped callee would lose `asserts` narrowing, and no event function can be called.
  if (ts.isCallExpression(parent) && parent.expression === outer) return false;
  if (ts.isTaggedTemplateExpression(parent) || ts.isDecorator(parent)) return false;
  return !isAssignmentPattern(outer);
}

function declarationPlacement(declaration: ts.VariableDeclaration): ProbePlacement {
  const list = declaration.parent;
  if (!ts.isVariableDeclarationList(list)) return undefined;
  if (ts.isVariableStatement(list.parent)) return "declaration";
  return (ts.isForOfStatement(list.parent) || ts.isForInStatement(list.parent)) &&
    ts.isBlock(list.parent.statement)
    ? "body"
    : undefined;
}

function bodyPlacement(owner: ts.Node): ProbePlacement {
  return ((ts.isFunctionLike(owner) && "body" in owner && owner.body !== undefined) as boolean)
    ? "body"
    : undefined;
}

/** True inside the target of a destructuring assignment. */
function isAssignmentPattern(node: ts.Node): boolean {
  for (let child = node; ; child = child.parent) {
    const { parent } = child;
    if (ts.isBinaryExpression(parent)) return isAssignment(parent) && parent.left === child;
    if (!(
      ts.isArrayLiteralExpression(parent) ||
      ts.isObjectLiteralExpression(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isSpreadElement(parent) ||
      ts.isSpreadAssignment(parent)
    ))
      return false;
  }
}

const isDestructured = (object: ts.Node) => isAssignmentPattern(object);

function isAssignment(node: ts.BinaryExpression): boolean {
  const { kind } = node.operatorToken;
  return kind >= ts.SyntaxKind.FirstAssignment && kind <= ts.SyntaxKind.LastAssignment;
}

function isDeclarationWithName(node: ts.Node): node is ts.NamedDeclaration {
  return (
    ts.isMethodDeclaration(node) ||
    ts.isPropertyDeclaration(node) ||
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isClassDeclaration(node) ||
    ts.isClassExpression(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node) ||
    ts.isPropertyAssignment(node) ||
    ts.isEnumDeclaration(node) ||
    ts.isEnumMember(node) ||
    ts.isTypeParameterDeclaration(node) ||
    ts.isTypeAliasDeclaration(node) ||
    ts.isInterfaceDeclaration(node)
  );
}
