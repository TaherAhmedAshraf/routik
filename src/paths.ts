/**
 * Converts an Express route path to OpenAPI paths. OpenAPI has no optional path
 * parameters, so a path with optional parts yields one entry per variant.
 * Handles both Express 4 (`:id?`, `:id(\\d+)`) and Express 5 (`{.:ext}`, `*rest`).
 */
export function toOpenApiPaths(path: string): string[] {
  // Parameter patterns, which may contain one level of nested groups
  const plain = path.replace(/(:\w+)\((?:[^()]|\([^()]*\))*\)/g, '$1');

  const expand = (value: string): string[] => {
    const group = /\{([^{}]*)\}/.exec(value);
    const optional = group ?? /[/.]?:\w+\?/.exec(value);
    if (!optional) return [value];
    const before = value.slice(0, optional.index);
    const after = value.slice(optional.index + optional[0].length);
    const kept = group ? group[1] : optional[0].slice(0, -1);
    return [...expand(before + after), ...expand(before + kept + after)];
  };

  const variants = expand(plain).map(variant =>
    variant.replace(/\*(\w+)/g, ':$1').replace(/:(\w+)[+*]?/g, '{$1}') || '/'
  );
  return [...new Set(variants)];
}
