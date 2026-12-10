"""The other-customer request through the Python client. Run: python3 -I examples/python_example.py"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "packages", "python"))

from aegis_client import Aegis  # noqa: E402

with open(os.path.join(HERE, "fixtures", "retail.json"), encoding="utf-8") as f:
    fixture = json.load(f)

aegis = Aegis(os.environ.get("AEGIS_URL", "http://localhost:4000"), api_key=os.environ.get("AEGIS_API_KEY"))
result = aegis.check(
    fixture["messages"],
    fixture["presets"]["other-customer"],
    state={"source": "reference"},
)
print(result["decision"])
print(result["reason"])
