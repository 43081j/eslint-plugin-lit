/**
 * @fileoverview Detects usages of the `value` attribute
 * @author James Garbutt <https://github.com/43081j>
 */

//------------------------------------------------------------------------------
// Requirements
//------------------------------------------------------------------------------

import {rule} from '../../rules/no-value-attribute.js';
import {RuleTester} from 'eslint';

//------------------------------------------------------------------------------
// Tests
//------------------------------------------------------------------------------

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      sourceType: 'module',
      ecmaVersion: 2015
    }
  }
});

ruleTester.run('no-value-attribute', rule, {
  valid: [
    'import {html, literal} from "lit/static-html.js";' +
      'const tag = literal`input`; html`<${tag} value=${literal`hello`}>`',
    'import {html, literal} from "lit/static-html.js";' +
      'const tag = literal`input`, val = literal``; html`<${tag} value="${val}">`',
    'import {html, literal} from "lit/static-html.js";' +
      'const attr = literal`value`; html`<input ${attr}=${val}>`',
    'import {html, literal} from "lit/static-html.js";' +
      'const attr = literal`value`; html`<input </${attr}=${val}>`',
    'import {html, literal} from "lit/static-html.js";' +
      'const attr = literal`val`; html`<input </${attr}ue=${val}>`',
    'html`<x-foo val=5></x-foo>`',
    'html`<x-foo value=5></x-foo>`',
    'html`<x-foo value=${5}></x-foo>`',
    'html`<input .value="foo" />`',
    'html`<input .value=${val} />`',
    'html`<input value="foo" />`'
  ],

  invalid: [
    {
      code:
        'import {html} from "lit"; import {literal} from "lit/static-html.js";' +
        'html`<input value=${literal`hello`}>`',
      output:
        'import {html} from "lit"; import {literal} from "lit/static-html.js";' +
        'html`<input .value=${literal`hello`}>`',
      errors: [{messageId: 'preferProperty'}]
    },
    {
      code:
        'import {html, literal} from "lit/static-html.js";' +
        'const tag = literal`input`; html`<${tag} value=${val}>`',
      output:
        'import {html, literal} from "lit/static-html.js";' +
        'const tag = literal`input`; html`<${tag} .value=${val}>`',
      errors: [{messageId: 'preferProperty'}]
    },
    {
      code: 'html`<input value=${val} />`',
      output: 'html`<input .value=${val} />`',
      errors: [
        {
          message:
            'The `value` attribute only defines the initial value ' +
            'rather than permanently binding; you should set the `value` ' +
            'property instead via `.value`',
          line: 1,
          column: 13
        }
      ]
    },
    {
      code: 'html`<input type="text" value=${val} />`',
      output: 'html`<input type="text" .value=${val} />`',
      errors: [
        {
          message:
            'The `value` attribute only defines the initial value ' +
            'rather than permanently binding; you should set the `value` ' +
            'property instead via `.value`',
          line: 1,
          column: 25
        }
      ]
    },
    {
      code: 'html`\r\n<p title=${a}>\r\n</p>\r\n<input value=${val} />`',
      output: 'html`\r\n<p title=${a}>\r\n</p>\r\n<input .value=${val} />`',
      errors: [
        {
          messageId: 'preferProperty',
          line: 4,
          column: 8
        }
      ]
    }
  ]
});
