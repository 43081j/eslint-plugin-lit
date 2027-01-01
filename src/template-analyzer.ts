import * as ESTree from 'estree';
import * as parse5 from 'parse5';
import {SourceCode} from 'eslint';
import {
  adapter as treeAdapter,
  type Htmlparser2TreeAdapterMap
} from 'parse5-htmlparser2-tree-adapter';
import {
  getExpressionPlaceholder,
  getQuasiText,
  type Parse5Node,
  type Parse5Document,
  type Parse5DocumentFragment,
  type Parse5Element,
  type Parse5CommentNode,
  type Parse5TextNode,
  type AttributeLocation
} from './util.js';

export interface RawAttribute {
  name: string;
  value?: string;
  quotedValue?: string;
}

const isRootNode = (
  node: Parse5Node
): node is Parse5Document | Parse5DocumentFragment => node.type === 'root';

export interface Visitor {
  enter: (node: Parse5Node, parent: Parse5Node | null) => void;
  exit: (node: Parse5Node, parent: Parse5Node | null) => void;
  enterElement: (node: Parse5Element, parent: Parse5Node | null) => void;
  enterDocumentFragment: (
    node: Parse5DocumentFragment,
    parent: Parse5Node | null
  ) => void;
  enterCommentNode: (
    node: Parse5CommentNode,
    parent: Parse5Node | null
  ) => void;
  enterTextNode: (node: Parse5TextNode, parent: Parse5Node | null) => void;
}

export interface ParseError extends parse5.Token.Location {
  code: string;
}

type ParserOptionsWithError =
  parse5.ParserOptions<Htmlparser2TreeAdapterMap> & {
    onParseError?: (err: ParseError) => void;
  };

const unmatchedEndTag = parse5.ErrorCodes.endTagWithoutMatchingOpenElement;
// The tokenizer lowercases attribute and tag names, including placeholders.
const tagNamePlaceholder = /\{\{__q:\d+__\}\}/;

class TemplateParser extends parse5.Parser<Htmlparser2TreeAdapterMap> {
  // parse5 keeps body and html on the stack after their closing tags.
  // Recovery can also process the same token more than once.
  private readonly documentEnds = new Map<
    parse5.html.TAG_ID,
    parse5.Token.TagToken
  >();

  public override onEndTag(token: parse5.Token.TagToken): void {
    // parse5 recovers from stray end tags without reporting every case. Check
    // its stack before recovery, which may insert an element for the tag.
    if (this.currentNotInHTML || tagNamePlaceholder.test(token.tagName)) {
      super.onEndTag(token);
      return;
    }
    const {HTML, HEAD, BODY} = parse5.html.TAG_ID;
    if (
      !this.fragmentContext &&
      (token.tagID === HTML || token.tagID === BODY)
    ) {
      const previous = this.documentEnds.get(token.tagID);
      if (previous && previous !== token) {
        this._err(token, unmatchedEndTag);
      }
      this.documentEnds.set(token.tagID, token);
    } else if (
      this.fragmentContext ||
      token.tagID !== HEAD ||
      this.headElement
    ) {
      const index = this.openElements.indexOfTopmostByName(
        parse5.html.NS.HTML,
        token.tagName
      );
      // The bottom of a fragment's stack is a synthetic <html> element.
      const firstElement = this.fragmentContext ? 1 : 0;
      if (
        index < firstElement &&
        !this.hasPossibleDynamicOpener(token.tagName)
      ) {
        this._err(token, unmatchedEndTag);
      }
    }
    super.onEndTag(token);
  }

  private hasPossibleDynamicOpener(tagName: string): boolean {
    const stack = this.openElements;
    for (let i = stack.stackTop; i >= 0; i = stack.slotBelow(i)) {
      const element = stack.items[i];
      if (this.treeAdapter.isElementNode(element)) {
        const parts = this.treeAdapter
          .getTagName(element)
          .split(tagNamePlaceholder);
        if (
          parts.length > 1 &&
          tagName.startsWith(parts[0]) &&
          tagName.endsWith(parts[parts.length - 1])
        ) {
          return true;
        }
      }
    }
    return false;
  }
}

const analyzerCache = new WeakMap<
  ESTree.TaggedTemplateExpression,
  TemplateAnalyzer
>();

/**
 * Analyzes a given template expression for traversing its contained
 * HTML tree.
 */
export class TemplateAnalyzer {
  public errors: ReadonlyArray<ParseError> = [];
  public source: string = '';
  protected _node: ESTree.TaggedTemplateExpression;
  protected _ast: Parse5DocumentFragment;
  private readonly _placeholderLengths: number[] = [];

  /**
   * Create an analyzer instance for a given node
   *
   * @param {ESTree.TaggedTemplateExpression} node Node to use
   * @param {SourceCode} source Source code from ESLint
   * @return {!TemplateAnalyzer}
   */
  public static create(
    node: ESTree.TaggedTemplateExpression,
    source: SourceCode
  ): TemplateAnalyzer {
    let cached = analyzerCache.get(node);
    if (!cached) {
      cached = new TemplateAnalyzer(node, source);
      analyzerCache.set(node, cached);
    }
    return cached;
  }

  /**
   * Constructor
   *
   * @param {ESTree.TaggedTemplateExpression} node Node to analyze
   * @param {SourceCode} source Source code from ESLint
   */
  public constructor(
    node: ESTree.TaggedTemplateExpression,
    source: SourceCode
  ) {
    this._node = node;

    const {quasis, expressions} = node.quasi;
    for (let i = 0; i < quasis.length; i++) {
      this.source += getQuasiText(quasis[i], source);
      if (expressions[i]) {
        const placeholder = getExpressionPlaceholder(node, i, source);
        this.source += placeholder;
        this._placeholderLengths[i] = placeholder.length;
      }
    }

    const unmatchedEndTagOffsets = new Set<number>();
    const opts: ParserOptionsWithError = {
      treeAdapter: treeAdapter,
      sourceCodeLocationInfo: true,
      onParseError: (err): void => {
        if (err.code === unmatchedEndTag) {
          if (unmatchedEndTagOffsets.has(err.startOffset)) {
            return;
          }
          unmatchedEndTagOffsets.add(err.startOffset);
        }
        (this.errors as ParseError[]).push(err);
      }
    };

    if (/<html/i.test(this.source)) {
      this._ast = TemplateParser.parse(this.source, opts);
    } else {
      const parser = TemplateParser.getFragmentParser(null, opts);
      parser.tokenizer.write(this.source, true);
      this._ast = parser.getFragment();
    }
  }

  /**
   * Returns the ESTree location equivalent of a given attribute
   *
   * @param {Parse5Element} element Element which owns this attribute
   * @param {string} attr Attribute name to retrieve
   * @param {SourceCode} source Source code from ESLint
   * @return {?ESTree.SourceLocation}
   */
  public getLocationForAttribute(
    element: Parse5Element,
    attr: string,
    source: SourceCode
  ): ESTree.SourceLocation | null | undefined {
    if (
      !element.sourceCodeLocation ||
      !(element.sourceCodeLocation as AttributeLocation).attrs
    ) {
      return null;
    }

    const loc = (element.sourceCodeLocation as AttributeLocation).attrs[
      attr.toLowerCase()
    ];

    return loc ? this.resolveLocation(loc, source) : null;
  }

  /**
   * Returns the value of the specified attribute.
   * If this is an expression, the expression will be returned. Otherwise,
   * the raw value will be returned.
   * NOTE: if an attribute has multiple expressions in its value, this will
   * return the *first* expression.
   * @param {Parse5Element} element Element which owns this attribute
   * @param {string} attr Attribute name to retrieve
   * @param {SourceCode} source Source code from ESLint
   * @return {?ESTree.Expression|string}
   */
  public getAttributeValue(
    element: Parse5Element,
    attr: string,
    source: SourceCode
  ): ESTree.Expression | string | null {
    const value = element.attribs[attr];

    if (value === undefined) {
      return null;
    }

    const loc = this.getLocationForAttribute(element, attr, source);

    if (!loc) {
      return value;
    }

    // We add the attribute name length so we only pick up expressions
    // inside the value part
    const start = source.getIndexFromLoc(loc.start) + attr.length;
    const end = source.getIndexFromLoc(loc.end);

    const containedExpr = this._node.quasi.expressions.find((expr) => {
      if (!expr.loc) {
        return false;
      }

      const exprStart = source.getIndexFromLoc(expr.loc.start);
      const exprEnd = source.getIndexFromLoc(expr.loc.end);

      return exprStart >= start && exprEnd <= end;
    });

    if (containedExpr !== undefined) {
      return containedExpr;
    }

    return value;
  }

  /**
   * Returns the raw attribute source of a given attribute
   *
   * @param {Parse5Element} element Element which owns this attribute
   * @param {string} attr Attribute name to retrieve
   * @return {string}
   */
  public getRawAttributeValue(
    element: Parse5Element,
    attr: string
  ): RawAttribute | null {
    if (!element.sourceCodeLocation) {
      return null;
    }

    const xAttribs = element['x-attribsPrefix'];
    let originalAttr = attr.toLowerCase();

    if (xAttribs && xAttribs[attr]) {
      originalAttr = `${xAttribs[attr]}:${attr}`;
    }

    const loc = (element.sourceCodeLocation as AttributeLocation).attrs[
      originalAttr
    ];
    const source = this.source.substring(
      loc?.startOffset ?? 0,
      loc?.endOffset ?? 0
    );
    const firstEq = source.indexOf('=');
    const left = firstEq === -1 ? source : source.substr(0, firstEq);
    const right = firstEq === -1 ? undefined : source.substr(firstEq + 1);
    let unquotedValue = right;

    if (right) {
      if (right.startsWith('"') && right.endsWith('"')) {
        unquotedValue = right.replace(/(^"|"$)/g, '');
      } else if (right.startsWith("'") && right.endsWith("'")) {
        unquotedValue = right.replace(/(^'|'$)/g, '');
      }
    }

    return {
      name: left,
      value: unquotedValue,
      quotedValue: right
    };
  }

  /**
   * Resolves a Parse5 location into an ESTree range
   *
   * @param {parse5.Location} loc Location to convert
   * @param {SourceCode} source ESLint source code object
   * @return {ESTree.SourceLocation}
   */
  public resolveLocation(
    loc: parse5.Token.Location,
    source: SourceCode
  ): ESTree.SourceLocation | null {
    if (!this._node.loc || !this._node.quasi.loc) {
      return null;
    }

    let currentOffset = 0;
    // Initial correction is the offset of the overall template literal
    let endCorrection = (this._node.quasi.range?.[0] ?? 0) + 1;
    let startCorrection = endCorrection;
    let startCorrected = false;

    for (let i = 0; i < this._node.quasi.quasis.length; i++) {
      const quasi = this._node.quasi.quasis[i];
      const expr = this._node.quasi.expressions[i];
      const nextQuasi = this._node.quasi.quasis[i + 1];

      currentOffset += getQuasiText(quasi, source).length;

      // If we haven't already found the quasi containing the start offset
      // and this quasi ends after it, set the start offset's correction
      // value and leave it from now on.
      if (!startCorrected && loc.startOffset < currentOffset) {
        startCorrection = endCorrection;
        startCorrected = true;
      }

      // The end is exclusive. A token just before an expression still
      // belongs to the quasi, but a point at the boundary can be in the expression.
      if (
        loc.endOffset < currentOffset ||
        (loc.endOffset === currentOffset && loc.startOffset < currentOffset)
      ) {
        break;
      }

      // If there's no range, something's really messed up so just fall back
      // to the template literal's location
      if (!quasi.range) {
        return this._node.quasi.loc ?? null;
      }

      if (expr) {
        const placeholderLength = this._placeholderLengths[i];
        const oldOffset = currentOffset;

        // If there's an expression, increment the offset by its placeholder's
        // length (e.g. ${v} may actually be {{__Q:0__}} in HTML)
        currentOffset += placeholderLength;

        // If the offset fits inside the placeholder range, there's nothing
        // smart we can do, so return the expression's location
        if (
          (loc.startOffset >= oldOffset && loc.startOffset < currentOffset) ||
          (loc.endOffset >= oldOffset && loc.endOffset < currentOffset)
        ) {
          return expr.loc ?? null;
        }

        // If the expression has no range, it won't be the only problem
        // so lets just fall back to the template literal's location
        if (!expr.range) {
          return this._node.quasi.loc ?? null;
        }

        // Increment the correction value by the size of the expression.
        // Given an expression ${foo}, its range only covers "foo", not any
        // whitespace or the brackets.
        // To work around this, we use the end of the previous quasi and the
        // start of the next quasi as our [start, end] rather than the
        // expression's own [start, end].
        const exprEnd = nextQuasi?.range?.[0] ?? expr.range[1];
        const exprStart = quasi.range[1];
        endCorrection -= placeholderLength;
        endCorrection += exprEnd - exprStart + 3;
      }
    }

    // If the start never got corrected, parse5 is trying to give us a bad day
    // and probably gave us an offset after the end of the string (it does
    // this). So we should fall back to whatever the current end correction is
    if (!startCorrected) {
      startCorrection = endCorrection;
    }

    try {
      const start = source.getLocFromIndex(loc.startOffset + startCorrection);
      const end = source.getLocFromIndex(loc.endOffset + endCorrection);

      return {
        start,
        end
      };
    } catch (_err) {
      return this._node.quasi.loc ?? null;
    }
  }

  /**
   * Traverse the inner HTML tree with a given visitor
   *
   * @param {Visitor} visitor Visitor to apply
   * @return {void}
   */
  public traverse(visitor: Partial<Visitor>): void {
    const visit = (node: Parse5Node, parent: Parse5Node | null): void => {
      if (!node) {
        return;
      }

      if (visitor.enter) {
        visitor.enter(node, parent);
      }

      if (isRootNode(node)) {
        if (visitor.enterDocumentFragment) {
          visitor.enterDocumentFragment(node, parent);
        }
      } else if (treeAdapter.isCommentNode(node)) {
        if (visitor.enterCommentNode) {
          visitor.enterCommentNode(node, parent);
        }
      } else if (treeAdapter.isTextNode(node)) {
        if (visitor.enterTextNode) {
          visitor.enterTextNode(node, parent);
        }
      } else if (treeAdapter.isElementNode(node)) {
        if (visitor.enterElement) {
          visitor.enterElement(node, parent);
        }
      }

      if (treeAdapter.isElementNode(node) || isRootNode(node)) {
        const children = node.childNodes;

        if (children && children.length > 0) {
          children.forEach((child): void => {
            visit(child, node);
          });
        }
      }

      if (visitor.exit) {
        visitor.exit(node, parent);
      }
    };

    visit(this._ast, null);
  }
}
