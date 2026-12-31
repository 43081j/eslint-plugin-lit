import * as ESTree from 'estree';
import {Rule, Scope, SourceCode} from 'eslint';
import {type Htmlparser2TreeAdapterMap} from 'parse5-htmlparser2-tree-adapter';

export type Parse5Node = Htmlparser2TreeAdapterMap['node'];
export type Parse5Element = Htmlparser2TreeAdapterMap['element'];
export type Parse5Document = Htmlparser2TreeAdapterMap['document'];
export type Parse5DocumentFragment =
  Htmlparser2TreeAdapterMap['documentFragment'];
export type Parse5CommentNode = Htmlparser2TreeAdapterMap['commentNode'];
export type Parse5TextNode = Htmlparser2TreeAdapterMap['textNode'];

export type AttributeLocation = NonNullable<
  Parse5Element['sourceCodeLocation']
> & {
  attrs: Record<string, Parse5Node['sourceCodeLocation']>;
};

export interface BabelDecorator extends ESTree.BaseNode {
  type: 'Decorator';
  expression: ESTree.Expression;
}

export interface BabelProperty extends ESTree.MethodDefinition {
  decorators?: BabelDecorator[];
}

export type DecoratedNode = ESTree.Node & {
  decorators?: BabelDecorator[];
};

// As defined in https://github.com/estree/estree/blob/master/stage3/decorators.md
export interface BabelAccessorProperty extends ESTree.BaseNode {
  type: 'AccessorProperty';
  key: ESTree.Expression | ESTree.PrivateIdentifier;
  value: ESTree.Expression | null;
  computed: boolean;
  static: boolean;
  decorators: [BabelDecorator] | null;
}

function isAccessorProperty(
  node: ESTree.Node | BabelAccessorProperty
): node is BabelAccessorProperty {
  return node.type === 'AccessorProperty';
}

/**
 * Returns if given node has a customElement decorator
 * @param {ESTree.Class} node
 * @return {boolean}
 */
function hasCustomElementDecorator(node: ESTree.Class): boolean {
  const decoratedNode = node as DecoratedNode;

  if (!decoratedNode.decorators || !Array.isArray(decoratedNode.decorators)) {
    return false;
  }

  for (const decorator of decoratedNode.decorators) {
    if (
      decorator.expression.type === 'CallExpression' &&
      decorator.expression.callee.type === 'Identifier' &&
      decorator.expression.callee.name === 'customElement'
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Returns if given node has a lit identifier
 * @param {ESTree.Node} node
 * @param {Set<string>} customElementBases
 * @return {boolean}
 */
function hasLitIdentifier(
  node: ESTree.Node,
  customElementBases: Set<string>
): boolean {
  return node.type === 'Identifier' && customElementBases.has(node.name);
}

/**
 * Returns if the given node is a lit element by expression
 * @param {ESTree.Node} node
 * @param {Set<string>} customElementBases
 * @return {boolean}
 */
function isLitByExpression(
  node: ESTree.Node,
  customElementBases: Set<string>
): boolean {
  if (node) {
    if (hasLitIdentifier(node, customElementBases)) {
      return true;
    }
    if (node.type === 'CallExpression') {
      return node.arguments.some((n) =>
        isLitByExpression(n, customElementBases)
      );
    }
  }
  return false;
}

/**
 * Returns if the given node is a lit class
 * @param {ESTree.Class} clazz
 * @param {Rule.RuleContext} context
 * @return { boolean }
 */
export function isLitClass(
  clazz: ESTree.Class,
  context: Rule.RuleContext
): boolean {
  if (hasCustomElementDecorator(clazz)) {
    return true;
  }
  const customElementBases = getElementBaseClasses(context);
  if (clazz.superClass) {
    return (
      hasLitIdentifier(clazz.superClass, customElementBases) ||
      isLitByExpression(clazz.superClass, customElementBases)
    );
  }
  return hasLitIdentifier(clazz, customElementBases);
}

/**
 * Get the name of a node
 *
 * @param {ESTree.Node} node Node to retrieve name of
 * @return {?string}
 */
export function getIdentifierName(node: ESTree.Node): string | undefined {
  if (node.type === 'Identifier') {
    return node.name;
  }
  if (node.type === 'Literal') {
    return node.raw;
  }
  return undefined;
}

export interface PropertyMapEntry {
  key: ESTree.Node;
  expr: ESTree.ObjectExpression | null;
  state: boolean;
  attribute: boolean;
  attributeName?: string;
  propertyType?: string;
  defaultValueResolver?: (() => ESTree.Expression | null) | undefined;
}

/**
 * Extracts property metadata from a given property object
 * @param {ESTree.Node} key Node to extract from
 * @param {ESTree.ObjectExpression} value Node to extract from
 * @return {object}
 */
export function extractPropertyEntry(
  key: ESTree.Node,
  value: ESTree.ObjectExpression
): PropertyMapEntry {
  let state = false;
  let attribute = true;
  let attributeName: string | undefined = undefined;
  let propertyType: string | undefined = undefined;

  for (const prop of value.properties) {
    if (prop.type === 'Property' && prop.key.type === 'Identifier') {
      if (prop.value.type === 'Literal') {
        if (prop.key.name === 'state' && prop.value.value === true) {
          state = true;
        }

        if (prop.key.name === 'attribute') {
          if (prop.value.value === false) {
            attribute = false;
          } else if (typeof prop.value.value === 'string') {
            attributeName = prop.value.value;
          }
        }
      }

      if (prop.key.name === 'type' && prop.value.type === 'Identifier') {
        propertyType = prop.value.name;
      }
    }
  }

  return {
    expr: value,
    key,
    state,
    attribute,
    attributeName,
    propertyType
  };
}

/**
 * Returns the class fields of a class
 * @param {ESTree.Class} node Class to retrieve class fields for
 * @return {ReadonlyMap<string, ESTreeObjectExpression>}
 */
export function getClassFields(
  node: ESTree.Class
): ReadonlyMap<string, ESTree.PropertyDefinition> {
  const result = new Map<string, ESTree.PropertyDefinition>();

  for (const member of node.body.body) {
    if (
      member.type === 'PropertyDefinition' &&
      member.key.type === 'Identifier' &&
      // TODO: we should cast as the equivalent tsestree PropertyDefinition
      !(member as ESTree.PropertyDefinition & {declare?: boolean}).declare
    ) {
      result.set(member.key.name, member);
    }
  }
  return result;
}

const propertyDecorators = ['state', 'property', 'internalProperty'];
const internalDecorators = ['state', 'internalProperty'];

/**
 * Get the properties object of an element class
 *
 * @param {ESTree.Class} node Class to retrieve map from
 * @return {ReadonlyMap<string, ESTreeObjectExpression>}
 */
export function getPropertyMap(
  node: ESTree.Class
): ReadonlyMap<string, PropertyMapEntry> {
  const result = new Map<string, PropertyMapEntry>();

  for (const member of node.body.body) {
    if (
      member.type === 'PropertyDefinition' &&
      member.static &&
      member.key.type === 'Identifier' &&
      member.key.name === 'properties' &&
      member.value?.type === 'ObjectExpression'
    ) {
      for (const prop of member.value.properties) {
        if (prop.type === 'Property') {
          const name = getIdentifierName(prop.key);

          if (name && prop.value.type === 'ObjectExpression') {
            const entry = extractPropertyEntry(prop.key, prop.value);
            entry.defaultValueResolver = () =>
              findPropertyInitInConstructor(node, name);
            result.set(name, entry);
          }
        }
      }
    }

    if (
      member.type === 'MethodDefinition' &&
      member.static &&
      member.kind === 'get' &&
      member.key.type === 'Identifier' &&
      member.key.name === 'properties' &&
      member.value.body
    ) {
      const ret = member.value.body.body.find(
        (m): boolean =>
          m.type === 'ReturnStatement' &&
          m.argument?.type === 'ObjectExpression'
      ) as ESTree.ReturnStatement;
      if (ret) {
        const arg = ret.argument as ESTree.ObjectExpression;
        for (const prop of arg.properties) {
          if (prop.type === 'Property') {
            const name = getIdentifierName(prop.key);

            if (name && prop.value.type === 'ObjectExpression') {
              const entry = extractPropertyEntry(prop.key, prop.value);
              entry.defaultValueResolver = () =>
                findPropertyInitInConstructor(node, name);
              result.set(name, entry);
            }
          }
        }
      }
    }

    const isProperty =
      member.type === 'PropertyDefinition' || isAccessorProperty(member);
    if (member.type === 'MethodDefinition' || isProperty) {
      const babelProp = member as BabelProperty;
      const key = member.key;
      const memberName = getIdentifierName(key);

      if (memberName && babelProp.decorators) {
        for (const decorator of babelProp.decorators) {
          if (
            decorator.expression.type === 'CallExpression' &&
            decorator.expression.callee.type === 'Identifier' &&
            propertyDecorators.includes(decorator.expression.callee.name)
          ) {
            const defaultValueResolver = isProperty
              ? () => member.value ?? null
              : undefined;

            const dArg = decorator.expression.arguments[0];
            if (dArg?.type === 'ObjectExpression') {
              const state = internalDecorators.includes(
                decorator.expression.callee.name
              );
              const entry = extractPropertyEntry(key, dArg);
              if (state) {
                entry.state = true;
              }
              entry.defaultValueResolver = defaultValueResolver;
              result.set(memberName, entry);
            } else {
              const state = internalDecorators.includes(
                decorator.expression.callee.name
              );
              result.set(memberName, {
                key,
                expr: null,
                state,
                attribute: true,
                defaultValueResolver
              });
            }
          }
        }
      }
    }
  }

  return result;
}

/**
 * Find property initialization in constructor
 * @param {ESTree.Node} node Class to extract from
 * @param {ESTree.ObjectExpression} propertyName Name of property to find
 * initilization
 * @return {ESTree.Expression | null}
 */
function findPropertyInitInConstructor(
  node: ESTree.Class,
  propertyName: string
): ESTree.Expression | null {
  for (const bodyItem of node.body.body) {
    if (
      bodyItem.type === 'MethodDefinition' &&
      bodyItem.kind === 'constructor'
    ) {
      for (const statement of bodyItem.value.body.body) {
        if (
          statement.type === 'ExpressionStatement' &&
          statement.expression.type === 'AssignmentExpression' &&
          statement.expression.left.type === 'MemberExpression' &&
          statement.expression.left.object.type === 'ThisExpression' &&
          statement.expression.left.property.type === 'Identifier' &&
          statement.expression.left.property.name === propertyName
        ) {
          return statement.expression.right;
        }
      }
    }
  }

  return null;
}

/**
 * Determines if a node has a lit property decorator
 * @param {ESTree.Node} node Node to test
 * @return {boolean}
 */
export function hasLitPropertyDecorator(node: ESTree.Node): boolean {
  const decoratedNode = node as DecoratedNode;

  if (!decoratedNode.decorators || !Array.isArray(decoratedNode.decorators)) {
    return false;
  }

  for (const decorator of decoratedNode.decorators) {
    if (
      decorator.expression.type === 'CallExpression' &&
      decorator.expression.callee.type === 'Identifier' &&
      propertyDecorators.includes(decorator.expression.callee.name)
    ) {
      return true;
    }
  }

  return false;
}

// Resolve the reference itself so TypeScript type names do not hide values.
function valueDefinition(id: ESTree.Identifier, source: SourceCode) {
  const ref = source.getScope(id).references.find((r) => r.identifier === id);
  const defs = ref?.resolved?.defs.filter(
    (d) => !('isVariableDefinition' in d) || d.isVariableDefinition
  );
  return defs?.length === 1 ? defs[0] : undefined;
}

function isStaticImport(
  node: ESTree.Expression,
  name: string,
  source: SourceCode
): boolean {
  if (node.type !== 'Identifier') {
    return false;
  }

  const def = valueDefinition(node, source);
  return (
    def?.type === 'ImportBinding' &&
    def.node.type === 'ImportSpecifier' &&
    def.node.imported.type === 'Identifier' &&
    def.node.imported.name === name &&
    !('importKind' in def.node && def.node.importKind === 'type') &&
    !('importKind' in def.parent && def.parent.importKind === 'type') &&
    (def.parent.source.value === 'lit/static-html.js' ||
      def.parent.source.value === 'lit-html/static.js')
  );
}

/**
 * Lit folds static literals into the template before parsing the HTML.
 * Only resolve tag names we can prove are static without type information.
 */
export function getStaticTagName(
  node: ESTree.TaggedTemplateExpression,
  index: number,
  source: SourceCode
): string | undefined {
  const {quasis} = node.quasi;
  const next = quasis[index + 1];
  if (
    !next ||
    !/<\/?$/.test(quasis[index].value.raw) ||
    // Avoid exposing all or part of an attribute name to autofixes when
    // the HTML parser recovers from a malformed tag.
    /^[^\s/>]*\s*=/.test(next.value.raw)
  ) {
    return;
  }

  const name = getStaticLiteral(node, index, source);
  return name && /^[a-zA-Z][\w.:-]*$/.test(name) ? name : undefined;
}

/** Resolve a direct or const-bound literal in a static HTML template. */
export function getStaticLiteral(
  node: ESTree.TaggedTemplateExpression,
  index: number,
  source: SourceCode
): string | undefined {
  let value = node.quasi.expressions[index];
  if (
    !value ||
    !source?.scopeManager ||
    !isStaticImport(node.tag, 'html', source)
  ) {
    return;
  }

  if (value.type === 'Identifier') {
    const def = valueDefinition(value, source);
    if (
      def?.type !== 'Variable' ||
      def.parent.kind !== 'const' ||
      def.node.id.type !== 'Identifier' ||
      !def.node.init
    ) {
      return;
    }
    value = def.node.init;
  }

  if (
    value.type !== 'TaggedTemplateExpression' ||
    value.quasi.expressions.length ||
    !isStaticImport(value.tag, 'literal', source)
  ) {
    return;
  }

  return value.quasi.quasis[0].value.cooked ?? undefined;
}

/**
 * Generates a placeholder string for a given quasi
 *
 * @param {ESTree.TaggedTemplateExpression} node Root node
 * @param {ESTree.TemplateElement} quasi Quasi to generate placeholder
 * for
 * @param {SourceCode} source ESLint source code object
 * @return {string}
 */
export function getExpressionPlaceholder(
  node: ESTree.TaggedTemplateExpression,
  quasi: ESTree.TemplateElement,
  source?: SourceCode
): string {
  const i = node.quasi.quasis.indexOf(quasi);
  const name = source && getStaticTagName(node, i, source);
  if (name) {
    return name;
  }

  // Just a rough guess at if this might be an attribute binding or not
  const possibleAttr = /\s[^\s/>"'=]+=$/;

  if (possibleAttr.test(quasi.value.raw)) {
    return `"{{__Q:${i}__}}"`;
  }
  return `{{__Q:${i}__}}`;
}

/**
 * Tests whether a string is a placeholder or not
 *
 * @param {string} value Value to test
 * @return {boolean}
 */
export function isExpressionPlaceholder(value: string): boolean {
  return getExpressionIndex(value) !== undefined;
}

const expressionPlaceholderRegex = /^\{\{__Q:(\d+)__\}\}$/;

/** Return the expression index encoded in a placeholder. */
export function getExpressionIndex(value: string): number | undefined {
  const match = expressionPlaceholderRegex.exec(value);
  return match ? Number(match[1]) : undefined;
}

/**
 * Retrieves the source text of a quasi accounting for backticks and parens.
 * Uses `source.text` rather than `quasi.value.raw` to preserve CRLF
 *
 * @param {ESTree.TemplateElement} quasi Quasi to retrieve text of
 * @param {SourceCode} source ESLint source code object
 * @return {string}
 */
export function getQuasiText(
  quasi: ESTree.TemplateElement,
  source: SourceCode
): string {
  if (!quasi.range) {
    return quasi.value.raw;
  }

  // Skip the leading "`" or "}", and the trailing "`" or "${"
  return source.text.slice(
    quasi.range[0] + 1,
    quasi.range[1] - (quasi.tail ? 1 : 2)
  );
}

/**
 * Converts a template expression into HTML
 *
 * @param {ESTree.TaggedTemplateExpression} node Node to convert
 * @param {SourceCode} source ESLint source code object
 * @return {string}
 */
export function templateExpressionToHtml(
  node: ESTree.TaggedTemplateExpression,
  source: SourceCode
): string {
  let html = '';

  for (let i = 0; i < node.quasi.quasis.length; i++) {
    const quasi = node.quasi.quasis[i];
    const expr = node.quasi.expressions[i];
    html += getQuasiText(quasi, source);
    if (expr) {
      html += getExpressionPlaceholder(node, quasi, source);
    }
  }

  return html;
}

/**
 * Converts a camelCase string to snake_case string
 *
 * @param {string} camelCaseStr String to convert
 * @return {string}
 */
export function toSnakeCase(camelCaseStr: string): string {
  return camelCaseStr.replace(/[A-Z]/g, (m) => '_' + m.toLowerCase());
}

/**
 * Converts a camelCase string to kebab-case string
 *
 * @param {string} camelCaseStr String to convert
 * @return {string}
 */
export function toKebabCase(camelCaseStr: string): string {
  return camelCaseStr.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
}

/**
 * Retrieves the configured element base class list
 *
 * @param {Rule.RuleContext} context ESLint rule context
 * @return {string[]}
 */
export function getElementBaseClasses(context: Rule.RuleContext): Set<string> {
  const bases = new Set<string>(['LitElement']);
  const settings = context.settings.lit as
    {elementBaseClasses?: string[]} | undefined;

  if (Array.isArray(settings?.elementBaseClasses)) {
    const configuredBases = settings.elementBaseClasses;
    for (const base of configuredBases) {
      bases.add(base);
    }
  }

  return bases;
}

/**
 * Finds a variable by name in the given ESLint scope or one of its parent
 * scopes.
 *
 * @param name - The name of the variable to find.
 * @param scope - The ESLint scope where the lookup should start.
 * @returns The matching ESLint variable if found; otherwise `null`.
 */
export function findVariableInScope(
  name: string,
  scope: Scope.Scope
): Scope.Variable | null {
  let currentScope: Scope.Scope | null = scope;

  while (currentScope) {
    if (currentScope.set.has(name)) {
      return currentScope.set.get(name) ?? null;
    }

    currentScope = currentScope.upper;
  }

  return null;
}
