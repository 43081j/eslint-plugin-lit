# Disallows arrow functions in templates (no-template-arrow)

Passing inline functions into templates will result in them
being created every time a render occurs, resulting in performance
loss.

Instead, pass a method directly:

```ts
class MyElement extends LitElement {
  render() {
    return html`<x-foo @event=${this._onClick}>`;
  }

  _onClick() { ... }
}
```

Lit automatically binds event listeners (`@event`) to the host element.
Other bindings (e.g. properties) are not bound, so the method should be
bound beforehand, such as in the constructor:

```ts
class MyElement extends LitElement {
  constructor() {
    super();
    this._someFunc = this._someFunc.bind(this);
  }

  render() {
    return html`<x-foo .funcProp=${this._someFunc}>`;
  }

  _someFunc() { ... }
}
```

## Rule Details

This rule disallows using inline functions in templates.

The following patterns are considered warnings:

```ts
html`<x-foo @event=${() => {}}>`;
html`<x-foo @event=${function() { }}>`;
```

The following patterns are not warnings:

```ts
html`foo ${someVar}`;
```

## When Not To Use It

If you don't care about rendering performance, then you will not need this rule.
