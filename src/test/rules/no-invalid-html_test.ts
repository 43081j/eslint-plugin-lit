/**
 * @fileoverview Disallows invalid HTML in templates
 * @author James Garbutt <https://github.com/43081j>
 */

//------------------------------------------------------------------------------
// Requirements
//------------------------------------------------------------------------------

import {rule} from '../../rules/no-invalid-html.js';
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

ruleTester.run('no-invalid-html', rule, {
  valid: [
    'import {html, literal} from "lit/static-html.js";' +
      'const tag = literal`header`;' +
      'html`<${tag} class="classes">Content</${tag}>`',
    'import {html, literal} from "lit/static-html.js";' +
      'html`<${literal`input`} value=${value} />`',
    // Duplicate attrs rule handles this
    'html`<x-foo bar bar></x-foo>`',
    'html`foo bar`',
    'html`<x-foo bar=${true}></x-foo>`',
    'html`<hr>`',
    'html`<hr />`',
    'html`<a href="/?abc=${v}">Test</a>`',
    'html`<a some-dashed-name=${v}>Test</a>`',
    'html`<a @some-event=${v}>Test</a>`',
    'html`<DIV><SPAN>Text</span></Div>`',
    'html`<div>${html`<span>Text</span>`}</div>`',
    'html`<div><!-- </missing> --><span title="</missing>"></span></div>`',
    'html`<script>const text = "</missing>";</script><style>p::after { content: "</missing>"; }</style>`',
    'html`<svg><linearGradient></linearGradient><foreignObject><div></div></foreignObject></svg>`',
    'html`<x-${part}></x-${part}>`',
    'html`<x-${part}></x-foo>`',
    'html`<ul><li>First<li>Second</ul>`',
    'html`<table><tr><td>Cell</td></tr></tbody></table>`',
    'html`<!doctype html><html></head><body></body></html>`',
    'html`<!doctype html><html><head></head></body></html>`'
  ],

  invalid: [
    {
      code: 'html`<!doctype html><html><head></head><body></head></body></html>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 46,
          endColumn: 53
        }
      ]
    },
    {
      code: 'html`<!doctype html><html><body></body></body></html>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 40,
          endColumn: 47
        }
      ]
    },
    {
      code: 'html`<!doctype html><html></html></html>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 34,
          endColumn: 41
        }
      ]
    },
    {
      code: 'html`</div>${foo}`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 6,
          endColumn: 12
        }
      ]
    },
    {
      code: 'html`\n  </div>\n`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 2,
          column: 3,
          endColumn: 9
        }
      ]
    },
    {
      code: 'html`</html></html>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 6,
          endColumn: 13
        },
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 13,
          endColumn: 20
        }
      ]
    },
    {
      code: 'html`<div><span></p></span></div>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 17,
          endColumn: 21
        }
      ]
    },
    {
      code: 'html`<x-${part}></div></x-${part}>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 17,
          endColumn: 23
        }
      ]
    },
    {
      code: 'html`<div>${html`<span>${value}</oops></span>`}</div>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 32,
          endColumn: 39
        }
      ]
    },
    {
      code: 'html`<!doctype html><html><head></div></head><body></body></html>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-without-matching-open-element'},
          line: 1,
          column: 33,
          endColumn: 39
        }
      ]
    },
    {
      code: [
        'import {html, literal} from "lit/static-html.js";',
        'const longTagName = literal`p`;',
        'html`<${longTagName}>ok</${longTagName}><invalid />`'
      ].join('\n'),
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'non-void-html-element-start-tag-with-trailing-solidus'},
          line: 3,
          column: 41
        }
      ]
    },
    {
      code: 'html`<x-foo />`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'non-void-html-element-start-tag-with-trailing-solidus'},
          line: 1,
          column: 6
        }
      ]
    },
    {
      code: 'html`<x-foo attr=">`',
      errors: [
        {
          messageId: 'parseError',
          data: {
            err: 'eof-in-tag'
          },
          line: 1,
          column: 20
        }
      ]
    },
    {
      code: 'html`<x-foo invalid"attr=${true}></x-foo>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'unexpected-character-in-attribute-name'},
          line: 1,
          column: 20
        }
      ]
    },
    {
      code: 'html`<x-foo></x-foo attr>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'end-tag-with-attributes'},
          line: 1,
          column: 25
        }
      ]
    },
    {
      code: 'html`<x-foo attr=${true}><x-bar foo="${true}></x-bar></x-foo>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'eof-in-tag'},
          line: 1,
          column: 62
        }
      ]
    },
    {
      code: 'html`<x-foo x=5y=6></x-foo>`',
      errors: [
        {
          messageId: 'parseError',
          data: {err: 'unexpected-character-in-unquoted-attribute-value'},
          line: 1,
          column: 17
        }
      ]
    }
  ]
});
