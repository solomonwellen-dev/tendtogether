/** Lets invite and password links open in the iPhone app when it's installed. */
export const dynamic = "force-dynamic";
export function GET() {
  const { APPLE_TEAM_ID: team, IOS_BUNDLE_ID: bundle } = process.env;
  if (!team || !bundle) return new Response("Not found", { status: 404 });
  return Response.json({ applinks: { details: [{ appIDs: [`${team}.${bundle}`], components: [{ "/": "/join/*" }, { "/": "/reset/*" }] }] } });
}
