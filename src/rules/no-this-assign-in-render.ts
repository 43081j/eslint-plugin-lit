/**
 * @fileoverview Disallows assignments to members of `this` in render methods
 * @author James Garbutt <https://github.com/43081j>
 */

import {Rule} from 'eslint';
import * as ESTree from 'estree';
import {isLitClass} from '../util.js';

//------------------------------------------------------------------------------
// Rule Definition
//------------------------------------------------------------------------------

export const rule: Rule.RuleModule = {
  meta: {
    docs: {
      description:
        'Disallows assignments to members of `this` in render methods',
      recommended: false,
      url: 'https://github.com/43081j/eslint-plugin-lit/blob/master/docs/rules/no-this-assign-in-render.md'
    },
    schema: [],
    messages: {
      noThis:
        'Members of `this` should not be assigned to in the render ' +
        'method. It is likely you should do this elsewhere instead ' +
        '(e.g. in `updated`)'
    }
  },

  create(context): Rule.RuleListener {
    let renderFunction: ESTree.FunctionExpression | undefined;
    let inComponent = false;

    /**
     * Class entered
     *
     * @param {ESTree.Class} node Node entered
     * @return {void}
     */
    function classEnter(node: ESTree.Class): void {
      if (!isLitClass(node, context)) {
        return;
      }

      inComponent = true;
    }

    /**
     * Class exited
     *
     * @return {void}
     */
    function classExit(): void {
      inComponent = false;
    }

    /**
     * Method entered
     *
     * @param {ESTree.MethodDefinition} node Node entered
     * @return {void}
     */
    function methodEnter(node: ESTree.MethodDefinition): void {
      if (
        !inComponent ||
        node.kind !== 'method' ||
        node.static === true ||
        node.key.type !== 'Identifier' ||
        node.key.name !== 'render'
      ) {
        return;
      }

      renderFunction = node.value;
    }

    /**
     * Method exited
     *
     * @return {void}
     */
    function methodExit(): void {
      renderFunction = undefined;
    }

    /**
     * Check a possible write to a member of `this`
     *
     * @param {Rule.Node} node Node entered
     * @return {void}
     */
    function assignmentFound(
      node: ESTree.MemberExpression & Rule.NodeParentExtension
    ): void {
      if (
        !renderFunction ||
        context.sourceCode.getScope(node).variableScope.block !== renderFunction
      ) {
        return;
      }

      let root: ESTree.Node = node;

      while (root.type === 'MemberExpression') {
        root = root.object;
      }

      if (root.type !== 'ThisExpression') {
        return;
      }

      context.report({
        node: node.parent,
        messageId: 'noThis'
      });
    }

    return {
      ClassExpression: (node: ESTree.Node): void =>
        classEnter(node as ESTree.Class),
      ClassDeclaration: (node: ESTree.Node): void =>
        classEnter(node as ESTree.Class),
      'ClassExpression:exit': classExit,
      'ClassDeclaration:exit': classExit,
      MethodDefinition: (node: ESTree.Node): void =>
        methodEnter(node as ESTree.MethodDefinition),
      'MethodDefinition:exit': methodExit,
      'AssignmentExpression > MemberExpression.left': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node),
      'UpdateExpression > MemberExpression.argument': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node),
      'ArrayPattern > MemberExpression': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node),
      'ObjectPattern > Property > MemberExpression.value': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node),
      'RestElement > MemberExpression.argument': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node),
      'AssignmentPattern > MemberExpression.left': (
        node: ESTree.MemberExpression & Rule.NodeParentExtension
      ): void => assignmentFound(node)
    };
  }
};
