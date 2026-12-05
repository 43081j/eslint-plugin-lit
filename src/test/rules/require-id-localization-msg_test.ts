/**
 * @fileoverview Enforces that the id parameter is defined in @lit/localize msg() calls
 * @author Julien Pradelle <https://github.com/jpradelle>
 */

import {rule} from '../../rules/require-id-localization-msg.js';
import {RuleTester} from 'eslint';

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      sourceType: 'module',
      ecmaVersion: 2015
    }
  }
});

ruleTester.run('require-id-localization-msg', rule, {
  valid: [
    {
      code: `import {msg} from '@lit/localize';
      msg('foo', {id: 'foo'});`
    },
    {
      code: `import {msg as message} from '@lit/localize';
      message('foo', {id: 'foo'});`
    },
    {
      code: `import {msg} from '@lit/localize';
      const someOtherMsg = (a) => a;
      someOtherMsg('foo');`
    },
    {
      code: `import {msg} from 'something-else';
      msg('foo');`
    },
    {
      // Not imported from @lit/localize
      code: `msg('foo');`
    },
    {
      code: `import {msg} from '@lit/localize';
      msg('foo');`,
      options: [{onlyForHtmlTemplates: true}]
    },
    {
      code: `import {msg} from '@lit/localize';
      msg(\`hello\`);`,
      options: [{onlyForHtmlTemplates: true}]
    },
    {
      code: `import {msg, str} from '@lit/localize';
      msg(str\`hello \${name}\`);`,
      options: [{onlyForHtmlTemplates: true}]
    },
    {
      code: `import {msg} from '@lit/localize';
      msg();`,
      options: [{onlyForHtmlTemplates: true}]
    },
    {
      code: `import {msg} from '@lit/localize';
      import {html} from 'lit';
      msg(html\`<b>hello</b>\`, {id: 'hello'});`,
      options: [{onlyForHtmlTemplates: true}]
    }
  ],

  invalid: [
    {
      code: `import {msg} from '@lit/localize';
      msg('foo');`,
      errors: [
        {
          line: 2,
          column: 7,
          messageId: 'missingId'
        }
      ]
    },
    {
      code: `import {msg} from '@lit/localize';
      export class Test {
        __testFunc() {
          return msg('foo');
        }
      }`,
      errors: [
        {
          line: 4,
          column: 18,
          messageId: 'missingId'
        }
      ]
    },
    {
      code: `import {msg} from '@lit/localize';
      msg('foo', {notId: 'bar'});`,
      errors: [
        {
          line: 2,
          column: 7,
          messageId: 'missingId'
        }
      ]
    },
    {
      code: `import {msg as message} from '@lit/localize';
      message('foo');`,
      errors: [
        {
          line: 2,
          column: 7,
          messageId: 'missingId'
        }
      ]
    },
    {
      code: `import {msg} from '@lit/localize';
      msg('foo', {});`,
      errors: [
        {
          line: 2,
          column: 7,
          messageId: 'missingId'
        }
      ]
    },
    {
      code: `import {msg} from '@lit/localize';
      import {html} from 'lit';
      msg(html\`<b>hello</b>\`);`,
      options: [{onlyForHtmlTemplates: true}],
      errors: [
        {
          line: 3,
          column: 7,
          messageId: 'missingId'
        }
      ]
    }
  ]
});
