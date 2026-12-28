import type { Scope } from '@babel/traverse';
import type { FunctionParameter, Identifier, TSType } from '@babel/types';

const renderTypes = new Set(['ForwardRefRenderFunction', 'FunctionComponent', 'FC']);

// A render function can be exported and passed to forwardRef in a different file.
// Type-only imports are useful here even though they cannot be called at runtime.
export function isReactRenderType(type: TSType, scope: Scope): boolean {
  if (type.type === 'TSParenthesizedType') return isReactRenderType(type.typeAnnotation, scope);
  if (type.type !== 'TSTypeReference') return false;
  const name = type.typeName;
  if (name.type === 'Identifier') {
    const binding = scope.getBinding(name.name)?.path;
    if (
      !binding?.isImportSpecifier() ||
      !binding.parentPath.isImportDeclaration() ||
      binding.parentPath.node.source.value !== 'react'
    )
      return false;
    const imported = binding.node.imported;
    return renderTypes.has(imported.type === 'Identifier' ? imported.name : imported.value);
  }
  if (name.left.type !== 'Identifier' || !renderTypes.has(name.right.name)) return false;
  const binding = scope.getBinding(name.left.name)?.path;
  if (!binding) return name.left.name === 'React';
  return (
    (binding.isImportNamespaceSpecifier() || binding.isImportDefaultSpecifier()) &&
    binding.parentPath.isImportDeclaration() &&
    binding.parentPath.node.source.value === 'react'
  );
}

// React passes a props object. Be conservative about unknown types: a type
// reference, generic or union with an object branch might describe props.
function excludesProps(type: TSType): boolean {
  switch (type.type) {
    case 'TSParenthesizedType':
      return excludesProps(type.typeAnnotation);
    case 'TSTypeOperator':
      return type.operator === 'readonly' && excludesProps(type.typeAnnotation);
    case 'TSUnionType':
      return type.types.every(excludesProps);
    case 'TSIntersectionType':
      return type.types.some(excludesProps);
    case 'TSStringKeyword':
    case 'TSNumberKeyword':
    case 'TSBooleanKeyword':
    case 'TSBigIntKeyword':
    case 'TSSymbolKeyword':
    case 'TSNullKeyword':
    case 'TSUndefinedKeyword':
    case 'TSVoidKeyword':
    case 'TSNeverKeyword':
    case 'TSLiteralType':
    case 'TSTemplateLiteralType':
    case 'TSFunctionType':
    case 'TSArrayType':
    case 'TSTupleType':
      return true;
    default:
      return false;
  }
}

function annotation(id: Identifier) {
  const type = id.typeAnnotation;
  if (type?.type === 'TSTypeAnnotation') return type.typeAnnotation;
}

function positionalParameters(params: FunctionParameter[]): boolean {
  // A TypeScript `this` parameter is erased before the function is called.
  const first = params[0]?.type === 'Identifier' && params[0].name === 'this' ? 1 : 0;
  if (params.length > first + 1) return true;
  const param = params[first];
  if (!param) return false;
  const target = param.type === 'AssignmentPattern' ? param.left : param;
  if (target.type === 'ArrayPattern' || target.type === 'RestElement') return true;
  if (target.type !== 'Identifier') return false;
  const type = annotation(target);
  if (type) return excludesProps(type);
  return (
    param.type === 'AssignmentPattern' &&
    ['StringLiteral', 'NumericLiteral', 'BigIntLiteral', 'BooleanLiteral'].includes(
      param.right.type,
    )
  );
}

export function hasHelperSignature(params: FunctionParameter[], id?: Identifier): boolean {
  if (positionalParameters(params)) return true;
  const signature = id && annotation(id);
  return signature?.type === 'TSFunctionType' && positionalParameters(signature.parameters);
}
