# Disallow shadowing native DOM properties (no-native-properties)

Declaring `className` as a reactive Lit property can shadow the browser's
accessor for the element's `class` attribute. Setting `attribute: false` or
changing the attribute name still leaves the property name in conflict.

## Rule Details

This rule checks the following DOM properties whose names differ from their
global HTML attributes. Names are case-sensitive.

- `accessKey`
- `className`
- `contentEditable`
- `enterKeyHint`
- `inputMode`
- `tabIndex`
- `virtualKeyboardPolicy`
- `writingSuggestions`

For names such as `title` that match global attribute names, see
[no-native-attributes](no-native-attributes.md).

The following patterns are considered warnings:

```ts
class MyEl extends LitElement {
  static properties = {
    className: {type: String, attribute: false}
  };

  @property() accessor tabIndex;
}
```

The following patterns are not warnings:

```ts
class MyEl extends LitElement {
  static properties = {
    containerClass: {type: String, attribute: false}
  };

  @property() accessor itemTabIndex;
}
```

## When Not To Use It

Disable this rule if your element intentionally overrides these native properties.
