/**
 * @fileoverview Enforces that the id parameter is defined in @lit/localize msg() calls
 * @author Julien Pradelle <https://github.com/jpradelle>
 */

import {Rule} from 'eslint';
import * as ESTree from 'estree';
import {findVariableInScope} from '../util.js';

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

export const rule: Rule.RuleModule = {
  meta: {
    docs: {
      description:
        'Enforces that the id parameter is defined in @lit/localize msg() calls',
      recommended: false,
      url: 'https://github.com/43081j/eslint-plugin-lit/blob/master/docs/rules/require-id-localization-msg.md'
    },
    schema: [
      {
        type: 'object',
        properties: {
          onlyForHtmlTemplates: {type: 'boolean'}
        },
        additionalProperties: false
      }
    ],
    defaultOptions: [
      {
        onlyForHtmlTemplates: false
      }
    ],
    messages: {
      missingId: 'The @lit/localize msg() function must have an id parameter'
    }
  },

  create(context): Rule.RuleListener {
    let importedMsgName: string | null = null;

    return {
      ImportDeclaration: (node: ESTree.ImportDeclaration): void => {
        if (node.source.value === '@lit/localize') {
          for (const specifier of node.specifiers) {
            if (
              specifier.type === 'ImportSpecifier' &&
              specifier.imported.type === 'Identifier' &&
              specifier.imported.name === 'msg'
            ) {
              importedMsgName = specifier.local.name;
            }
          }
        }
      },
      CallExpression: (node: ESTree.CallExpression): void => {
        if (
          importedMsgName &&
          node.callee.type === 'Identifier' &&
          node.callee.name === importedMsgName
        ) {
          // Check if it's the imported msg and not a shadowed one
          // Let's re-verify scope if possible
          const variable = findVariableInScope(
            importedMsgName,
            context.sourceCode.getScope(node)
          );
          if (
            variable &&
            variable.defs.some(
              (d) =>
                d.type === 'ImportBinding' &&
                d.parent.type === 'ImportDeclaration' &&
                d.parent.source.value === '@lit/localize'
            )
          ) {
            const hasId =
              node.arguments.length >= 2 &&
              node.arguments[1].type === 'ObjectExpression' &&
              node.arguments[1].properties.some(
                (prop) =>
                  prop.type === 'Property' &&
                  prop.key.type === 'Identifier' &&
                  prop.key.name === 'id'
              );

            const onlyForHtmlTemplates =
              context.options[0]?.onlyForHtmlTemplates ?? false;
            const firstArg = node.arguments[0];

            if (
              onlyForHtmlTemplates &&
              !(
                firstArg?.type === 'TaggedTemplateExpression' &&
                firstArg.tag.type === 'Identifier' &&
                firstArg.tag.name === 'html'
              )
            ) {
              return;
            }

            if (!hasId) {
              context.report({
                node,
                messageId: 'missingId'
              });
            }
          }
        }
      }
    };
  }
};
