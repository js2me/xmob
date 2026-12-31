import type { Scope } from '@babel/traverse';
import type {
  FunctionParameter,
  Identifier,
  Program,
  TSType,
  FunctionDeclaration,
} from '@babel/types';

const renderTypes = new Set(['ForwardRefRenderFunction', 'FunctionComponent', 'FC']);

// An exported render may be used by forwardRef elsewhere; include type-only imports.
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

// Unknown references, generics and union members may represent React props.
type Lookup = (name: string) => boolean;

function excludesProps(type: TSType, lookup: Lookup): boolean {
  switch (type.type) {
    case 'TSTypeReference':
      return type.typeName.type === 'Identifier' && lookup(type.typeName.name);
    case 'TSParenthesizedType':
      return excludesProps(type.typeAnnotation, lookup);
    case 'TSTypeOperator':
      return type.operator === 'readonly' && excludesProps(type.typeAnnotation, lookup);
    case 'TSUnionType':
      return type.types.every((t) => excludesProps(t, lookup));
    case 'TSIntersectionType':
      return type.types.some((t) => excludesProps(t, lookup));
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

function positionalParameters(params: FunctionParameter[], lookup: Lookup): boolean {
  // Ignore erased TypeScript this parameters.
  const first = params[0]?.type === 'Identifier' && params[0].name === 'this' ? 1 : 0;
  if (params.length > first + 1) return true;
  const param = params[first];
  if (!param) return false;
  const target = param.type === 'AssignmentPattern' ? param.left : param;
  if (target.type === 'ArrayPattern' || target.type === 'RestElement') return true;
  if (target.type !== 'Identifier') return false;
  const type = annotation(target);
  if (type) return excludesProps(type, lookup);
  return (
    param.type === 'AssignmentPattern' &&
    ['StringLiteral', 'NumericLiteral', 'BigIntLiteral', 'BooleanLiteral'].includes(
      param.right.type,
    )
  );
}

export function hasHelperSignature(
  params: FunctionParameter[],
  id: Identifier | undefined,
  lookup: Lookup,
): boolean {
  if (positionalParameters(params, lookup)) return true;
  const signature = id && annotation(id);
  return (
    signature?.type === 'TSFunctionType' &&
    positionalParameters(signature.parameters, signature.typeParameters ? () => false : lookup)
  );
}

// Resolve only unambiguous module-local TS aliases; never load a TS program.
export function helperSignatures(program: Program) {
  let aliases: Map<string, TSType | boolean> | undefined;
  function resolve(name: string): boolean {
    if (!aliases) {
      aliases = new Map();
      for (const statement of program.body) {
        const node =
          statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
        if (node?.type === 'TSTypeAliasDeclaration')
          aliases.set(node.id.name, node.typeParameters ? false : node.typeAnnotation);
        if (node?.type === 'TSInterfaceDeclaration') aliases.set(node.id.name, false);
        if (node?.type === 'ImportDeclaration') {
          for (const specifier of node.specifiers) aliases.set(specifier.local.name, false);
        }
      }
    }
    const type = aliases.get(name);
    if (type === undefined) return name === 'Array' || name === 'ReadonlyArray';
    if (typeof type === 'boolean') return type;
    aliases.set(name, false);
    const result = excludesProps(type, resolve);
    aliases.set(name, result);
    return result;
  }
  return (
    scope: Scope,
    fn: Pick<FunctionDeclaration, 'params' | 'typeParameters'>,
    id?: Identifier,
  ) => {
    const params = fn.typeParameters;
    return hasHelperSignature(fn.params, id, (name) => {
      const parameter =
        params?.type === 'TSTypeParameterDeclaration' &&
        params.params.find((p) => p.name === name);
      if (parameter)
        return !!parameter.constraint && excludesProps(parameter.constraint, () => false);
      return scope.block === program && !scope.getBinding(name) && resolve(name);
    });
  };
}
