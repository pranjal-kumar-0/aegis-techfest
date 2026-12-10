"""Stdlib-only client for the Aegis check API. Python 3.9+."""
from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any, Dict, List, Optional


class AegisError(Exception):
    """Raised for API errors (code from the error body), network failures and timeouts."""

    def __init__(self, code: str, message: str, status: int = 0, request_id: Optional[str] = None):
        super().__init__(message)
        self.code = code
        self.status = status
        self.request_id = request_id


class Aegis:
    def __init__(self, url: str, api_key: Optional[str] = None, timeout: float = 3.0):
        self.url = url.rstrip("/")
        self.api_key = api_key
        self.timeout = timeout

    def check(
        self,
        messages: List[Dict[str, Any]],
        call: Dict[str, Any],
        *,
        user_id: Optional[str] = None,
        state: Optional[Dict[str, Any]] = None,
        profile: str = "strict",
    ) -> Dict[str, Any]:
        body: Dict[str, Any] = {"messages": messages, "call": call, "profile": profile}
        if user_id is not None:
            body["userId"] = user_id
        if state is not None:
            body["state"] = state
        headers = {"content-type": "application/json"}
        if self.api_key:
            headers["authorization"] = "Bearer " + self.api_key
        req = urllib.request.Request(
            self.url + "/v1/check", data=json.dumps(body).encode("utf-8"), headers=headers, method="POST"
        )
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as res:
                return json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            request_id = e.headers.get("x-request-id") if e.headers else None
            try:
                err = json.loads(e.read().decode("utf-8")).get("error", {})
            except (ValueError, AttributeError):
                err = {}
            raise AegisError(err.get("code", "internal"), err.get("message", "HTTP %d" % e.code), e.code, request_id)
        except TimeoutError:
            raise AegisError("timeout", "Aegis did not answer within %s s." % self.timeout)
        except urllib.error.URLError as e:
            if "timed out" in str(e.reason):
                raise AegisError("timeout", "Aegis did not answer within %s s." % self.timeout)
            raise AegisError("network", str(e.reason))
