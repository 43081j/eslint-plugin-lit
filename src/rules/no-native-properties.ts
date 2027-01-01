/**
 * @fileoverview Disallows shadowing native DOM properties in Lit elements
 */

import {Rule} from 'eslint';
import * as ESTree from 'estree';
import {getPropertyMap, isLitClass} from '../util.js';

// DOM properties whose names differ from the corresponding global HTML
// attributes. The matching names are covered by no-native-attributes.
const NATIVE_PROPERTIES = new Set([
  'accessKey',
  'className',
  'contentEditable',
  'enterKeyHint',
  'inputMode',
  'tabIndex',
  'virtualKeyboardPolicy',
  'writingSuggestions'
]);

export const rule: Rule.RuleModule = {
  meta: {
    docs: {
      description: 'Disallows shadowing native DOM properties in Lit elements',
      recommended: false,
      url: 'https://github.com/43081j/eslint-plugin-lit/blob/master/docs/rules/no-native-properties.md'
    },
    schema: [],
    messages: {
      noNativeProperties:
        'The {{ prop }} property shadows a native DOM property.'
    }
  },

  create(context): Rule.RuleListener {
    return {
      'ClassExpression,ClassDeclaration': (node: ESTree.Class): void => {
        if (!isLitClass(node, context)) {
          return;
        }

        for (const [name, {key}] of getPropertyMap(node)) {
          const prop = key.type === 'Literal' ? key.value : name;
          if (typeof prop !== 'string' || !NATIVE_PROPERTIES.has(prop)) {
            continue;
          }

          const {parent} = key as ESTree.Node & Rule.NodeParentExtension;
          if (
            key.type === 'Identifier' &&
            'computed' in parent &&
            parent.computed
          ) {
            continue;
          }

          context.report({
            node: key,
            messageId: 'noNativeProperties',
            data: {prop}
          });
        }
      }
    };
  }
};
