# Enforces that the id parameter is defined in `@lit/localize` `msg()` calls (require-id-localization-msg)

When using `@lit/localize`, the `msg` function can be used to translate strings.
When using an HTML minifier removing indent in the build process, runtime IDs
after minification can be different from `@lit/localize-tools` built IDs,
breaking the localization. By enforcing an `id` parameter in `msg()` calls,
runtime IDs are guaranteed to match the built IDs.

## Rule Details

This rule ensures that all calls to `msg()` imported from `@lit/localize`
include an `id` property in the `options` object.

Examples of **incorrect** code for this rule:

```ts
import {msg} from '@lit/localize';

msg('Hello World');
msg('Hello World', {desc: 'A greeting'});
```

Examples of **correct** code for this rule:

```ts
import {msg} from '@lit/localize';

msg('Hello World', {id: 'hello'});
```

## Options

### `onlyForHtmlTemplates`

If set to `true`, the rule will only require an `id` when the first argument of
`msg()` is an `html` tagged template. HTML minifiers only rewrite `html`
templates, so other messages keep IDs matching the extracted ones.

Default: `false`

Examples of **correct** code with `{"onlyForHtmlTemplates": true}`:

```ts
import {msg, str} from '@lit/localize';
import {html} from 'lit';

msg('Hello World');
msg(str`Hello ${name}`);
msg(html`<b>Hello</b>`, {id: 'hello'});
```

Examples of **incorrect** code with `{"onlyForHtmlTemplates": true}`:

```ts
import {msg} from '@lit/localize';
import {html} from 'lit';

msg(html`<b>Hello</b>`);
```

## When Not To Use It

If you do not use `@lit/localize` or if you prefer to rely on automatic ID
generation without explicit IDs.
