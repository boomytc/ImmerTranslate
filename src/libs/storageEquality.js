/** Compare JSON storage values without depending on object property order. */
export function isSameStorageValue(a, b) {
  if (a === b) return true;
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Date || b instanceof Date) {
    if (!(a instanceof Date) || !(b instanceof Date)) return false;
    const t1 = a.getTime();
    const t2 = b.getTime();
    return t1 === t2 || (Number.isNaN(t1) && Number.isNaN(t2));
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    if (!(a instanceof RegExp) || !(b instanceof RegExp)) return false;
    return a.source === b.source && a.flags === b.flags;
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!isSameStorageValue(a[i], b[i])) return false;
    }
    return true;
  }
  const firstKeys = Object.keys(a).filter((key) => a[key] !== undefined);
  const secondKeys = Object.keys(b).filter((key) => b[key] !== undefined);
  if (firstKeys.length !== secondKeys.length) return false;
  for (let i = 0; i < firstKeys.length; i += 1) {
    const key = firstKeys[i];
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      b[key] === undefined ||
      !isSameStorageValue(a[key], b[key])
    ) {
      return false;
    }
  }
  return true;
}

/** Isolate captured edits and updater inputs using the storage JSON format. */
export function cloneStorageValue(value) {
  if (value === undefined) return undefined;
  return JSON.parse(JSON.stringify(value));
}
