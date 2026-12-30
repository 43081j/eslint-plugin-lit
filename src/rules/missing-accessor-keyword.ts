/**
 * @fileoverview Enforces accessor keyword on lit decorated class properties
 * @author Julien Pradelle <https://github.com/jpradelle>
 */

import {Rule, SourceCode} from 'eslint';
import * as ESTree from 'estree';
import {DecoratedNode, isLitClass} from '../util.js';

const needingAccessor = new Set([
  'property',
  'state',
  'query',
  'queryAll',
  'queryAssignedElements',
  'queryAssignedNodes'
]);

type TypeScriptProperty = ESTree.PropertyDefinition & {
  declare?: boolean;
  readonly?: boolean;
  optional?: boolean;
  typeAnnotation?: {typeAnnotation: ESTree.Node & {types?: ESTree.Node[]}};
};

// Types which need parentheses to be part of a union
const nonUnionTypes = new Set<string>([
  'TSConditionalType',
  'TSConstructorType',
  'TSFunctionType'
]);

/**
 * Adds the `accessor` keyword to a property, if it can be an accessor
 *
 * @param {Rule.RuleFixer} fixer Fixer to use
 * @param {SourceCode} source Source code of the property
 * @param {TypeScriptProperty} property Property to fix
 * @return {?Rule.Fix[]}
 */
function addAccessorKeyword(
  fixer: Rule.RuleFixer,
  source: SourceCode,
  property: TypeScriptProperty
): Rule.Fix[] | null {
  if (property.computed || property.declare || property.readonly) {
    return null;
  }

  const fixes = [fixer.insertTextBefore(property.key, 'accessor ')];

  // Accessors can't be optional: `foo?: T` becomes `foo: T | undefined`
  if (property.optional) {
    fixes.push(fixer.remove(source.getTokenAfter(property.key)!));

    const type = property.typeAnnotation?.typeAnnotation;
    const allowsUndefined = type?.types?.some(
      (t) => (t.type as string) === 'TSUndefinedKeyword'
    );
    if (type && !allowsUndefined) {
      const text = source.getText(type);
      fixes.push(
        fixer.replaceText(
          type,
          nonUnionTypes.has(type.type)
            ? `(${text}) | undefined`
            : `${text} | undefined`
        )
      );
    }
  }

  return fixes;
}

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

export const rule: Rule.RuleModule = {
  meta: {
    docs: {
      description:
        'Enforces the `accessor` keyword on lit decorated class properties',
      recommended: false,
      url: 'https://github.com/43081j/eslint-plugin-lit/blob/master/docs/rules/missing-accessor-keyword.md'
    },
    fixable: 'code',
    schema: [],
    messages: {
      missingAccessorKeyword:
        'Class attribute with @{{decoratorName}} decorator should be ' +
        'preceded by accessor keyword'
    }
  },

  create(context): Rule.RuleListener {
    return {
      ClassDeclaration: (node: ESTree.Class): void => {
        if (isLitClass(node, context)) {
          for (const member of node.body.body) {
            // Members of type PropertyDefinition don't have accessor keyword,
            // it would be of type AccessorProperty instead
            if (member.type == 'PropertyDefinition') {
              const decoratedNode = member as DecoratedNode;

              if (
                decoratedNode.decorators &&
                Array.isArray(decoratedNode.decorators)
              ) {
                for (const decorator of decoratedNode.decorators) {
                  if (
                    decorator.expression.type === 'CallExpression' &&
                    decorator.expression.callee.type === 'Identifier' &&
                    needingAccessor.has(decorator.expression.callee.name)
                  ) {
                    context.report({
                      node: member.key,
                      messageId: 'missingAccessorKeyword',
                      data: {
                        decoratorName: decorator.expression.callee.name
                      },
                      fix: (fixer) =>
                        addAccessorKeyword(fixer, context.sourceCode, member)
                    });

                    break;
                  }
                }
              }
            }
          }
        }
      }
    };
  }
};
