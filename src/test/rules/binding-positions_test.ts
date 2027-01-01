/**
 * @fileoverview Disallows invalid binding positions in templates
 * @author James Garbutt <https://github.com/43081j>
 */

//------------------------------------------------------------------------------
// Requirements
//------------------------------------------------------------------------------

import {rule} from '../../rules/binding-positions.js';
import {RuleTester} from 'eslint';
import {parser as tsParser} from 'typescript-eslint';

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

ruleTester.run('binding-positions', rule, {
  valid: [
    {
      code: [
        'import {html, literal, StaticValue} from "lit/static-html.js";',
        'const tag: StaticValue = literal`header`;',
        'html`<${tag} class="classes">Content</${tag}>`'
      ].join('\n'),
      languageOptions: {parser: tsParser}
    },
    'import {html, literal as name} from "lit-html/static.js";' +
      'html`<${name`input`} title=${value}>`',
    {
      code: [
        'import {html, literal} from "lit/static-html.js";',
        'type tag = string;',
        'const tag = literal`span`;',
        'function render<tag>() { return html`<${tag}></${tag}>`; }'
      ].join('\n'),
      languageOptions: {parser: tsParser}
    },
    'html`foo bar`',
    'html`<x-foo attr=${expr}>`',
    'html`<x-foo>`',
    'html`<!-- test -->`',
    'html`<!-- \\${expr} -->`',
    'html`<!-- foo -->${something}<!-- bar -->`',
    'html`<self-closing foo=${bar} />`',
    'html`<self-closing foo="${bar}"/>`'
  ],

  invalid: [
    {
      code:
        'import {html, literal} from "lit/static-html.js";' +
        'const tag = "header"; html`<${tag}>`',
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import {html} from "lit";' +
        'import {literal} from "lit/static-html.js";' +
        'html`<${literal`header`}>`',
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import {html, literal} from "lit/static-html.js";' +
        'const tag = literal`header`;' +
        'function render(tag) { return html`<${tag}>`; }',
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import {html, literal} from "lit/static-html.js";' +
        'function render(literal) { return html`<${literal`header`}>`; }',
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import {html, literal} from "lit/static-html.js";' +
        'let tag = literal`header`; html`<${tag}>`',
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import {html, type literal} from "lit/static-html.js";' +
        'html`<${literal`header`}>`',
      languageOptions: {parser: tsParser},
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code:
        'import type {html, literal} from "lit/static-html.js";' +
        'html`<${literal`header`}>`',
      languageOptions: {parser: tsParser},
      errors: [{messageId: 'noBindingTagName'}]
    },
    {
      code: 'html`<x-foo ${expr}="foo">`',
      errors: [
        {
          messageId: 'noBindingAttributeName',
          line: 1,
          column: 15
        }
      ]
    },
    {
      code: 'html`<${expr}>`',
      errors: [
        {
          messageId: 'noBindingTagName',
          line: 1,
          column: 9
        }
      ]
    },
    {
      code: 'html`<${expr} foo="bar">`',
      errors: [
        {
          messageId: 'noBindingTagName',
          line: 1,
          column: 9
        }
      ]
    },
    {
      code: 'html`<x-foo></${expr}>`',
      errors: [
        {
          messageId: 'noBindingTagName',
          line: 1,
          column: 17
        }
      ]
    },
    {
      code: 'html`<!-- ${foo} -->`',
      errors: [
        {
          messageId: 'noBindingHTMLComment',
          line: 1,
          column: 13
        }
      ]
    },
    {
      code: 'html`<some-element foo=${bar}/>`',
      errors: [
        {
          messageId: 'noBindingSelfClosingTag',
          line: 1,
          column: 26
        }
      ]
    }
  ]
});
