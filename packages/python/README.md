# aegis_client

Stdlib-only Python client for the Aegis check API. One file, Python 3.9+.

```python
from aegis_client import Aegis, AegisError

aegis = Aegis("http://localhost:4000", api_key=None, timeout=3.0)
result = aegis.check(messages, {"name": "cancel_pending_order", "args": {"order_id": "#W1", "reason": "no longer needed"}})
if result["decision"] != "ALLOW":
    tool_output = result["reason"]  # return this to the agent
```

`check(messages, call, *, user_id=None, state=None, profile="strict")` returns the parsed `CheckResult` dict.
Errors raise `AegisError` with `code`, `status` and `request_id`. Copy the file or add this directory to `sys.path`.
