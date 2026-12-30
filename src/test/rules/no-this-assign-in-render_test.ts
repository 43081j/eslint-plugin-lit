/**
 * @fileoverview Disallows assignments to members of `this` in render methods
 * @author James Garbutt <https://github.com/43081j>
 */

//------------------------------------------------------------------------------
// Requirements
//------------------------------------------------------------------------------

import {rule} from '../../rules/no-this-assign-in-render.js';
import {RuleTester} from 'eslint';
import parser from '@babel/eslint-parser';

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

const parserOptions = {
  requireConfigFile: false,
  babelOptions: {
    plugins: [['@babel/plugin-proposal-decorators', {version: '2023-11'}]]
  }
};

ruleTester.run('no-this-assign-in-render', rule, {
  valid: [
    'const x = 808;',
    `class Foo extends LitElement {
        render() {
          return html\`<button @click=\${() => this.count++}>Add</button>\`;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          function reset() {
            this.count = 0;
          }
          const set = function(values) {
            [this.count] = values;
          };
        }
      }`,
    'class Foo { }',
    `class Foo {
        render() {
          this.prop = 5;
        }
      }`,
    `class Foo {
        render() {
          this.deep.prop = 5;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          const x = this.prop;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          const x = 5;
        }
      }`,
    `class Foo extends LitElement {
        static render() {
          this.foo = 5;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          let x;
          x = this.prop;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          let x;
          x = 5;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          let x;
          x = this.foo || 123;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          fn(this).bar = 123;
        }
      }`,
    `class Foo extends LitElement {
        render() {
          foo[this.key] = 123;
        }
      }`
  ],

  invalid: [
    {
      code: `class Foo extends LitElement {
        render() {
          const reset = () => this.count = 0;
          if (ready) {
            this.count++;
          }
        }
      }`,
      errors: [{messageId: 'noThis', line: 5}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          this.prop++;
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          --this.prop;
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          [this.prop] = x;
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          [...this.prop] = x;
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          [this.prop = 1] = x;
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          ({a: this.prop} = x);
        }
      }`,
      errors: [{messageId: 'noThis', line: 3}]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          this.prop = 'foo';
        }
      }`,
      errors: [
        {
          messageId: 'noThis',
          line: 3,
          column: 11
        }
      ]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          this.deep.prop = 'foo';
        }
      }`,
      errors: [
        {
          messageId: 'noThis',
          line: 3,
          column: 11
        }
      ]
    },
    {
      code: `const foo = class extends LitElement {
        render() {
          this.prop = 'foo';
        }
      }`,
      errors: [
        {
          messageId: 'noThis',
          line: 3,
          column: 11
        }
      ]
    },
    {
      code: `class Foo extends LitElement {
        render() {
          this['prop'] = 'foo';
        }
      }`,
      errors: [
        {
          messageId: 'noThis',
          line: 3,
          column: 11
        }
      ]
    },
    {
      code: `@customElement('foo')
      class Foo extends FooElement {
        render() {
          this['prop'] = 'foo';
        }
      }`,
      languageOptions: {
        parser,
        parserOptions
      },
      errors: [
        {
          messageId: 'noThis',
          line: 4,
          column: 11
        }
      ]
    }
  ]
});
