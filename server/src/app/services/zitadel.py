"""Minimal, explicit OIDC client for server-side login.

The app is a PKCE public client and the code exchange happens on the server, so
the verifier never leaves the process. Access tokens are not stored: the API
authenticates with its own session cookie after the callback.
"""

from dataclasses import dataclass, field
from urllib.parse import urlencode

import httpx
import jwt

SCOPE = "openid profile email"

# Zitadel puts a user's project roles in this ID-token claim as
# {"role-key": {"<org-id>": "<org-name>"}}.
ROLES_CLAIM = "urn:zitadel:iam:org:project:roles"
ORG_ROLES_CLAIM = "urn:zitadel:iam:org:roles"

# The IdP's clock is never exactly ours: a token minted "now" can arrive with
# an iat a second or two in the future and would otherwise fail validation.
CLOCK_SKEW_SECONDS = 60


class ZitadelError(RuntimeError):
    pass


def role_keys(claims: dict) -> set[str]:
    """Role keys from the ID token's roles claims (empty when absent)."""
    roles: set[str] = set()
    for claim_name in (ROLES_CLAIM, ORG_ROLES_CLAIM):
        claim = claims.get(claim_name)
        if isinstance(claim, dict):
            roles.update(str(key) for key in claim)
    return roles


@dataclass
class ZitadelClient:
    issuer: str
    client_id: str
    http: httpx.Client
    project_id: str = ""
    org_id: str = ""
    jwks: dict | None = None  # test seam: skip fetching the key set
    _discovery: dict | None = field(default=None, init=False, repr=False)

    def scopes(self) -> str:
        scopes = [SCOPE]
        project_id = self.project_id.strip()
        if project_id:
            # Puts the project's role keys in the ID token.
            scopes.append(f"urn:zitadel:iam:org:project:id:{project_id}:aud")
        org_id = self.org_id.strip()
        if org_id:
            # Restricts login to this organization and triggers its branding.
            scopes.append(f"urn:zitadel:iam:org:id:{org_id}")
        return " ".join(scopes)

    def discovery(self) -> dict:
        if self._discovery is None:
            url = f"{self.issuer.rstrip('/')}/.well-known/openid-configuration"
            response = self.http.get(url)
            response.raise_for_status()
            self._discovery = dict(response.json())
        return self._discovery

    def authorize_url(self, *, state: str, nonce: str, code_challenge: str, redirect_uri: str) -> str:
        params = {
            "client_id": self.client_id,
            "response_type": "code",
            "scope": self.scopes(),
            "redirect_uri": redirect_uri,
            "state": state,
            "nonce": nonce,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            # Request Malay from the hosted login. Zitadel falls back to its
            # default language until Malay custom texts are configured.
            "ui_locales": "ms",
        }
        return f"{self.discovery()['authorization_endpoint']}?{urlencode(params)}"

    def exchange_code(self, *, code: str, code_verifier: str, redirect_uri: str) -> dict:
        payload = {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": redirect_uri,
            "client_id": self.client_id,
            "code_verifier": code_verifier,
        }
        response = self.http.post(self.discovery()["token_endpoint"], data=payload)
        if response.status_code >= 400:
            raise ZitadelError(f"token exchange failed ({response.status_code}): {response.text}")
        return response.json()

    def _signing_key(self, token: str):
        key_set = self.jwks if self.jwks is not None else self._fetch_jwks()
        try:
            kid = jwt.get_unverified_header(token).get("kid")
        except jwt.PyJWTError as exc:
            raise ZitadelError(f"malformed token: {exc}") from exc
        try:
            parsed = jwt.PyJWKSet.from_dict(key_set)
            return parsed[kid] if kid else parsed.keys[0]
        except (jwt.PyJWTError, KeyError, IndexError) as exc:
            raise ZitadelError(f"unknown signing key: {exc}") from exc

    def _decode(self, token: str, *, verify_audience: bool) -> dict:
        key = self._signing_key(token)
        algorithms = self.discovery().get("id_token_signing_alg_values_supported") or ["RS256"]
        options = {"require": ["exp", "iat", "sub", "iss"], "verify_aud": verify_audience}
        try:
            return jwt.decode(
                token,
                key.key,
                algorithms=[alg for alg in algorithms if alg != "none"],
                audience=self.client_id if verify_audience else None,
                issuer=self.issuer.rstrip("/"),
                options=options,
                leeway=CLOCK_SKEW_SECONDS,
            )
        except jwt.PyJWTError as exc:
            raise ZitadelError(f"token rejected: {exc}") from exc

    def verify_id_token(self, id_token: str, *, nonce: str) -> dict:
        claims = self._decode(id_token, verify_audience=True)
        if claims.get("nonce") != nonce:
            raise ZitadelError("nonce mismatch")
        return claims

    def verify_access_token(self, access_token: str) -> dict:
        """Fallback for apps that put project roles in the access token only.

        Signature, issuer and expiry are verified; audience is not required
        because Zitadel may scope it to the project instead of the client.
        """
        return self._decode(access_token, verify_audience=False)

    def end_session_url(self, *, post_logout_redirect_uri: str | None = None) -> str:
        endpoint = self.discovery()["end_session_endpoint"]
        params = {"client_id": self.client_id}
        if post_logout_redirect_uri:
            params["post_logout_redirect_uri"] = post_logout_redirect_uri
        return f"{endpoint}?{urlencode(params)}"

    def _fetch_jwks(self) -> dict:
        response = self.http.get(self.discovery()["jwks_uri"])
        response.raise_for_status()
        return response.json()
