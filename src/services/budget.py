"""Budget changes that span more than one row, kept apart from HTTP.

``apply_what_if`` is What if's Apply to Budget: it adds an envelope for a
purchase's monthly cost and reduces the envelopes the user chose to take it
from, in one write transaction, so a failure part-way can't leave the Budget
half-changed. Every rule is checked before anything is written.
"""

from collections import OrderedDict
from dataclasses import dataclass
import sqlite3

from constants import DEFAULT_CATEGORIES
from db import write_transaction
from services.errors import NotFoundError, RuleError


@dataclass(frozen=True)
class Reduction:
    """Take ``amount_cents`` off one envelope's monthly budget."""

    envelope_id: int
    amount_cents: int


@dataclass(frozen=True)
class AppliedWhatIf:
    envelope_id: int
    reduced_ids: list[int]


def _category_exists(conn: sqlite3.Connection, uid: int, category: str) -> bool:
    if category in DEFAULT_CATEGORIES:
        return True
    return (
        conn.execute(
            "SELECT 1 FROM user_categories WHERE user_id=? AND name=?", (uid, category)
        ).fetchone()
        is not None
    )


def apply_what_if(
    conn: sqlite3.Connection,
    uid: int,
    *,
    group_id: int,
    label: str,
    category: str,
    budgeted_cents: int,
    reductions: list[Reduction],
) -> AppliedWhatIf:
    """Add the What if envelope and reduce the chosen ones, all or nothing.

    Raises ``NotFoundError`` when the group or an envelope isn't the user's,
    and ``RuleError`` when the category doesn't exist or already has an
    envelope, or a reduction is more than its envelope holds (an envelope's
    budget can't go below zero). The same envelope named twice is reduced by
    the sum.
    """
    totals: OrderedDict[int, int] = OrderedDict()
    for r in reductions:
        totals[r.envelope_id] = totals.get(r.envelope_id, 0) + r.amount_cents

    with write_transaction(conn):
        if not conn.execute(
            "SELECT 1 FROM budget_group WHERE id=? AND user_id=?", (group_id, uid)
        ).fetchone():
            raise NotFoundError("Group not found")
        if not _category_exists(conn, uid, category):
            raise RuleError("Category does not exist")
        if conn.execute(
            "SELECT 1 FROM budget_envelope WHERE user_id=? AND category=?",
            (uid, category),
        ).fetchone():
            raise RuleError(f"{category} is already in an envelope")

        for eid, cut in totals.items():
            row = conn.execute(
                "SELECT label, budgeted_cents FROM budget_envelope"
                " WHERE id=? AND user_id=?",
                (eid, uid),
            ).fetchone()
            if row is None:
                raise NotFoundError("Envelope not found")
            if cut > row["budgeted_cents"]:
                raise RuleError(
                    f"{row['label']} would go below zero: an envelope's budget"
                    " can't be negative"
                )

        sort_order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM budget_envelope"
            " WHERE user_id=?",
            (uid,),
        ).fetchone()[0]
        cur = conn.execute(
            "INSERT INTO budget_envelope(user_id, group_id, label, category,"
            " budgeted_cents, sort_order) VALUES(?, ?, ?, ?, ?, ?)",
            (uid, group_id, label, category, budgeted_cents, sort_order),
        )
        for eid, cut in totals.items():
            conn.execute(
                "UPDATE budget_envelope SET budgeted_cents = budgeted_cents - ?"
                " WHERE id=? AND user_id=?",
                (cut, eid, uid),
            )
    assert cur.lastrowid is not None
    return AppliedWhatIf(envelope_id=cur.lastrowid, reduced_ids=list(totals))
