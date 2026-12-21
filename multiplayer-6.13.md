# Multiplayer foundation 6.13

Singleplayer game modules, trainer control, audio and storage remain unchanged.
FTP-test opens directly; local test lobbies remain available. No online gameplay yet.

## Next patch: online lobby
The SupabaseLobby adapter is deliberately not wired into the app. It requires a new
server RPC `gtb_lobby_v1(p_version, p_code, p_game, p_command)` returning a JSON
object `{room, now, error?}`. This RPC is not deployed or assumed to exist in Wanted Ride.
Use authenticated anonymous users, derive player identity from auth.uid(), enforce
membership, two-player limit, host permissions and atomic room updates server-side.
Use server epoch milliseconds for now and startsAt. Restrict reads to members;
apply rate limits and room expiry. Do not expose service-role keys. Use a separate
namespace from Wanted Ride. Verify the existing project and policies before deployment.
Polling in the adapter is for lobby testing only; realtime gameplay/chat comes later.

## Match requirements
Sprint 8: exactly two human players, fixed FTP per match, same phase timeline,
relative power distance, existing `prijzen` function for both players, highest
accumulated virtual dollars wins (equal total is a draw, proposed). No real money.
Rematch requires both players to agree; new match ID and fresh scores.
Vluchten: one police player and one fugitive, no AI. Route: later, no AI.
Chat: presets and free text up to 60 characters; server validates sender and limits.
Server owns match timing/results; trainer commands remain local. No changes to
singleplayer modules. The existing offline tests remain mandatory.
