// Pages Functions entry: SPA deep-link fallback only.
// The API runs as a standalone Worker at api.petsmetrics.com.
export const onRequest: PagesFunction = (context) => {
  const url = new URL(context.request.url);

  const isGet = context.request.method === 'GET' || context.request.method === 'HEAD';
  const hasFileExtension = /\.[a-zA-Z0-9]+$/.test(url.pathname);
  if (isGet && !hasFileExtension) {
    return context.next('/index.html');
  }

  return context.next();
};
