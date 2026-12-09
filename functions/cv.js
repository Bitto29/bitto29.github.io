export async function onRequest(context) {
  const url = new URL(context.request.url);
  const targetPath = url.pathname.replace(/^\/cv/, "") || "/";
  const domain = "cv.bitto3626pc" + ".workers.dev";
  const targetUrl = "https://" + domain + targetPath + url.search;
  
  return fetch(targetUrl, {
    method: context.request.method,
    headers: context.request.headers,
    body: context.request.body,
    redirect: "follow"
  });
}
