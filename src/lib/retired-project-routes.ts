export function redirectToProjects(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang");
  const location = lang === "en" || lang === "sl" ? "/projects?lang=" + lang : "/projects";
  return new Response(null, { status: 307, headers: { Location: location } });
}
