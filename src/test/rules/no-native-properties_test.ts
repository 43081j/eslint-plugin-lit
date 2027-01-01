import {rule} from '../../rules/no-native-properties.js';
import {RuleTester} from 'eslint';
import parser from '@babel/eslint-parser';

const ruleTester = new RuleTester();

ruleTester.run('no-native-properties', rule, {
  valid: [
    'class Foo { static properties = {className: {type: String}}; }',
    `class Foo extends LitElement {
      static properties = {
        class: {}, title: {}, classname: {}, cssClass: {}, [className]: {}
      };
    }`,
    'class Foo extends LitElement { render() { return this.className; } }'
  ],
  invalid: [
    {
      code: `class Foo extends LitElement {
        static properties = {
          className: {type: String, attribute: false}
        };
      }`,
      errors: [
        {
          line: 3,
          column: 11,
          messageId: 'noNativeProperties',
          data: {prop: 'className'}
        }
      ]
    },
    {
      code: `const Foo = class extends Base {
        static get properties() {
          return {tabIndex: {type: Number}, 'accessKey': {type: String}};
        }
      };`,
      settings: {lit: {elementBaseClasses: ['Base']}},
      errors: [
        {messageId: 'noNativeProperties', data: {prop: 'tabIndex'}},
        {messageId: 'noNativeProperties', data: {prop: 'accessKey'}}
      ]
    },
    {
      code: `class Foo extends LitElement {
        @property({attribute: 'custom-mode'}) accessor inputMode;
      }`,
      languageOptions: {
        parser,
        parserOptions: {
          requireConfigFile: false,
          babelOptions: {
            plugins: [
              ['@babel/plugin-proposal-decorators', {version: '2023-11'}]
            ]
          }
        }
      },
      errors: [{messageId: 'noNativeProperties', data: {prop: 'inputMode'}}]
    }
  ]
});
