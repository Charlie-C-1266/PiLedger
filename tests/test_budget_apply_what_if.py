"""Tests for What if's Apply to Budget (`POST /api/budget/apply-what-if`).

One atomic call adds an envelope for the purchase's monthly cost and reduces
the envelopes the user chose. Every rule is checked before anything is
written, so a refused request leaves the Budget exactly as it was.
"""

from db import db
from services.budget import Reduction, apply_what_if
from services.errors import RuleError

URL = "/api/budget/apply-what-if"


def _group(client, name: str = "Everyday") -> int:
    return client.post("/api/budget/groups", json={"name": name}).json()["id"]


def _envelope(client, gid: int, category: str, budgeted: float) -> int:
    return client.post(
        "/api/budget/envelopes",
        json={
            "group_id": gid,
            "label": category,
            "category": category,
            "budgeted": budgeted,
        },
    ).json()["id"]


def _budgeted(client) -> dict[str, float]:
    groups = client.get("/api/budget").json()["groups"]
    return {e["label"]: e["budgeted"] for g in groups for e in g["envelopes"]}


def _body(gid: int, **over) -> dict:
    return {
        "group_id": gid,
        "label": "New bike",
        "category": "Transport",
        "budgeted": 100,
        "reductions": [],
        **over,
    }


def test_requires_auth(client):
    assert client.post(URL, json=_body(1)).status_code == 401


def test_adds_the_envelope_and_reduces_the_chosen_ones(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    dining = _envelope(alice, gid, "Dining", 80.5)

    res = alice.post(
        URL,
        json=_body(
            gid,
            reductions=[
                {"envelope_id": groceries, "amount": 60},
                {"envelope_id": dining, "amount": 40.25},
            ],
        ),
    )

    assert res.status_code == 201
    body = res.json()
    assert body["envelope"] | {"id": 0, "sort_order": 0} == {
        "id": 0,
        "group_id": gid,
        "label": "New bike",
        "category": "Transport",
        "budgeted": 100.0,
        "sort_order": 0,
    }
    assert [(e["id"], e["budgeted"]) for e in body["reduced"]] == [
        (groceries, 240.0),
        (dining, 40.25),
    ]
    assert _budgeted(alice) == {"Groceries": 240.0, "Dining": 40.25, "New bike": 100.0}


def test_no_reductions_only_adds_the_envelope(alice):
    gid = _group(alice)
    res = alice.post(URL, json=_body(gid))
    assert res.status_code == 201
    assert res.json()["reduced"] == []
    assert _budgeted(alice) == {"New bike": 100.0}


def test_the_same_envelope_twice_is_reduced_by_the_sum(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    res = alice.post(
        URL,
        json=_body(
            gid,
            reductions=[
                {"envelope_id": groceries, "amount": 50},
                {"envelope_id": groceries, "amount": 25},
            ],
        ),
    )
    assert res.status_code == 201
    assert _budgeted(alice)["Groceries"] == 225.0


def test_an_envelope_can_go_to_exactly_zero(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 100)
    res = alice.post(
        URL, json=_body(gid, reductions=[{"envelope_id": groceries, "amount": 100}])
    )
    assert res.status_code == 201
    assert _budgeted(alice)["Groceries"] == 0.0


def test_a_reduction_below_zero_changes_nothing(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    dining = _envelope(alice, gid, "Dining", 30)
    res = alice.post(
        URL,
        json=_body(
            gid,
            reductions=[
                {"envelope_id": groceries, "amount": 60},
                {"envelope_id": dining, "amount": 40},
            ],
        ),
    )
    assert res.status_code == 400
    assert "Dining would go below zero" in res.json()["detail"]
    assert _budgeted(alice) == {"Groceries": 300.0, "Dining": 30.0}


def test_an_enveloped_category_is_refused(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    _envelope(alice, gid, "Transport", 50)
    res = alice.post(
        URL, json=_body(gid, reductions=[{"envelope_id": groceries, "amount": 60}])
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "Transport is already in an envelope"
    assert _budgeted(alice) == {"Groceries": 300.0, "Transport": 50.0}


def test_an_unknown_category_is_refused(alice):
    gid = _group(alice)
    res = alice.post(URL, json=_body(gid, category="Not a category"))
    assert res.status_code == 400
    assert res.json()["detail"] == "Category does not exist"


def test_a_custom_category_is_accepted(alice):
    gid = _group(alice)
    assert alice.post("/api/categories", json={"name": "Bike"}).status_code in (
        200,
        201,
    )
    res = alice.post(URL, json=_body(gid, category="Bike"))
    assert res.status_code == 201


def test_another_users_group_or_envelope_is_not_found(alice, bob):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    bob_gid = _group(bob)

    assert bob.post(URL, json=_body(gid)).status_code == 404
    res = bob.post(
        URL, json=_body(bob_gid, reductions=[{"envelope_id": groceries, "amount": 10}])
    )
    assert res.status_code == 404
    assert _budgeted(alice) == {"Groceries": 300.0}
    assert _budgeted(bob) == {}


def test_input_is_validated(alice):
    gid = _group(alice)
    for bad in (
        {"budgeted": 0},
        {"budgeted": -5},
        {"label": ""},
        {"reductions": [{"envelope_id": 1, "amount": 0}]},
        {"reductions": [{"envelope_id": 0, "amount": 5}]},
        {"unexpected": True},
    ):
        assert alice.post(URL, json=_body(gid, **bad)).status_code == 400, bad


def test_a_failure_part_way_rolls_back(alice):
    """The writes run in one transaction: if one fails after the envelope is
    inserted, the insert is rolled back too."""
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 300)
    uid = alice.get("/api/auth/me").json()["id"]
    with db() as conn:
        conn.execute(
            "CREATE TEMP TRIGGER fail_update BEFORE UPDATE ON budget_envelope"
            " BEGIN SELECT RAISE(ABORT, 'boom'); END"
        )
        try:
            apply_what_if(
                conn,
                uid,
                group_id=gid,
                label="New bike",
                category="Transport",
                budgeted_cents=10000,
                reductions=[Reduction(groceries, 6000)],
            )
        except Exception as exc:  # noqa: BLE001 - any error must roll back
            assert "boom" in str(exc)
        else:
            raise AssertionError("expected the update to fail")
    assert _budgeted(alice) == {"Groceries": 300.0}


def test_the_service_raises_a_rule_error(alice):
    gid = _group(alice)
    groceries = _envelope(alice, gid, "Groceries", 10)
    uid = alice.get("/api/auth/me").json()["id"]
    with db() as conn:
        try:
            apply_what_if(
                conn,
                uid,
                group_id=gid,
                label="X",
                category="Transport",
                budgeted_cents=100,
                reductions=[Reduction(groceries, 2000)],
            )
        except RuleError as exc:
            assert "Groceries would go below zero" in str(exc)
        else:
            raise AssertionError("expected a RuleError")
