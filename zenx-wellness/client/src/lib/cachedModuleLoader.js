// Share an in-flight import between navigation intent and React.lazy. A failed
// speculative import is retryable when the user later opens the page.
export function cachedModuleLoader(importModule) {
  let promise;
  return () => {
    if (!promise) promise = Promise.resolve().then(importModule).catch((error) => {
      promise = undefined;
      throw error;
    });
    return promise;
  };
}
