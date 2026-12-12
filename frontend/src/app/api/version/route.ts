export function GET() {
  return Response.json({revision:process.env.VERCEL_GIT_COMMIT_SHA || 'local'}, {headers:{'Cache-Control':'no-store'}});
}
