# vg_care_sign_fe

Frontend for the `vg_care_sign` backend plug: sign a questionnaire response or a discharge
summary by re-authenticating at the SSO provider, co-sign, and list records pending
co-signature. A [care_fe](https://github.com/ohcnetwork/care_fe) plugin loaded through Vite
Module Federation; it never imports from `care_fe` or another plugin.

## What it adds

| Where | What |
| --- | --- |
| `components.QuestionnaireResponseActions` | Signature badges, Sign / Co-sign, addenda on a response's read view |
| `components.FileActions` | The same on a generated discharge summary in the encounter's Reports list |
| route `/facility/:facilityId/pending-cosign` + sidebar link | Records the user can co-sign |
| route `/sign/callback` | Where the sign pop-up returns (a signed-in route: public routes bounce signed-in users); relays the code to the opener and closes |

The two component slots do not exist in an unmodified care_fe: see "Host changes" below.

## How signing works

1. `POST challenge/` returns a server nonce bound to the record's content hash.
2. A pop-up (opened synchronously in the click) goes to the IdP authorize URL with PKCE,
   `acr_values=<the challenge's acr_values>` (in Keycloak, the authenticator-app code only; the
   sign-in password is reused) and `nonce=<server nonce>`. If the server requires no `acr`, it
   forces a fresh login instead (`prompt=login`, `max_age=0`). The IdP endpoints and client id come
   from `vg_care_sso`'s `config/`.
3. The pop-up lands on `/sign/callback`, which sends `code` and `state` to the opener
   over a same-origin `BroadcastChannel`. The opener checks `state`, exchanges the code at the
   token endpoint (public client, PKCE verifier from memory) and posts the `id_token` to
   `sign/`. The id_token and verifier live in local variables and are never stored.

## Keycloak

The client (`vg-care-local`) must list `<app origin>/sign/callback` as a valid redirect
URI, next to `/public/sso/callback`. `ohc_plans/dev/seed_vg_sso_care.sh` sets both.

## Host changes (care_fe)

- `src/pluginTypes.ts`: slot types `QuestionnaireResponseActions` and `FileActions`.
- `QuestionnaireResponseView.tsx` and `ReportSubTab.tsx`: one `<PLUGIN_Component>` each.

## Develop

```bash
npm install
npm run dev        # build, preview on :5275, rebuild on change
npm test           # node --test (pure logic)
npx tsc --noEmit
```

Enable in the host: add `ohcnetwork/vg_care_sign_fe@localhost:5275/assets/remoteEntry.js` to
`REACT_ENABLED_APPS` (comma-separated). Hard-reload care_fe after a rebuild.

Translations are `sign__*` keys in `public/locale/en.json`. The sidebar link name is a literal
string because the host does not translate plugin nav names.

## Not done

Printing signatures: CARE's questionnaire-response print template has no signatures block and
the print data cannot reach plugin data without a core hook. The generated discharge summary
is a backend report template and would need the attestation list in its context.
