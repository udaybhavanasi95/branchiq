from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from database import db_session
from ml_engine import ml_engine
from models import NewBranchRequest, SimulateLoadRequest, UpdateBranchRequest
from services import (
    apply_staff_delta_to_availability,
    recompute_branch_status,
    sync_branch_queue_and_visits,
)

router = APIRouter(prefix="/api/branches", tags=["Branches"])


@router.get("")
def list_branches(
    region: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
):
    query = "SELECT * FROM branches WHERE 1=1"
    params: list = []
    if region and region != "All":
        query += " AND region = ?"
        params.append(region)
    if status and status != "All":
        query += " AND status = ?"
        params.append(status)
    query += " ORDER BY avg_wait_minutes DESC"

    with db_session() as conn:
        rows = [dict(r) for r in conn.execute(query, params).fetchall()]
    return {"simulated_data": True, "branches": rows}


@router.post("", status_code=201)
def create_branch(payload: NewBranchRequest):
    code = payload.code.strip().upper()
    with db_session() as conn:
        dup = conn.execute("SELECT id FROM branches WHERE code = ?", (code,)).fetchone()
        if dup:
            raise HTTPException(status_code=400, detail=f"Counter code {code} already exists")

        active_counters = min(payload.total_counters, max(1, payload.active_staff))
        est_wait = round(max(4.0, 12.0 - payload.active_staff * 0.55), 1)
        util = round(min(92.0, max(45.0, 78.0 - (payload.active_staff - 5) * 3.5)), 1)
        status = recompute_branch_status(est_wait, util)
        cur = conn.execute(
            """
            INSERT INTO branches (
                code, name, region, city, tier, total_counters, active_counters,
                active_staff, recommended_staff, current_queue, today_customers,
                avg_wait_minutes, avg_service_minutes, utilization_pct,
                satisfaction_score, status, is_simulated
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
            """,
            (
                code,
                payload.name.strip(),
                payload.region,
                payload.city.strip(),
                payload.tier,
                payload.total_counters,
                active_counters,
                payload.active_staff,
                max(payload.active_staff, active_counters),
                0,
                0,
                est_wait,
                7.6,
                util,
                4.5,
                status,
            ),
        )
        branch_id = cur.lastrowid

        # Provision consistent staff_availability rows
        for idx in range(payload.active_staff):
            conn.execute(
                """
                INSERT INTO staff_availability (
                    branch_id, staff_name, role, shift_window, counter_number, availability_status, is_active
                ) VALUES (?, ?, ?, '09:00-17:30', ?, 'Available', 1)
                """,
                (
                    branch_id,
                    f"Advisor {code}-{idx + 1}",
                    "Senior Teller" if idx % 2 == 0 else "Loan & Account Specialist",
                    f"Counter {(idx % active_counters) + 1}",
                ),
            )
        sync_branch_queue_and_visits(conn, branch_id)
        branch = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone())
    return {"simulated_data": True, "branch": branch}


@router.get("/compare")
def compare_branches(ids: Optional[str] = Query(default=None)):
    with db_session() as conn:
        if ids:
            try:
                id_list = [int(x.strip()) for x in ids.split(",") if x.strip()]
            except ValueError:
                raise HTTPException(status_code=400, detail="Invalid branch IDs format")
            if not id_list:
                raise HTTPException(status_code=400, detail="At least one branch ID required")
            placeholders = ",".join("?" for _ in id_list)
            rows = [
                dict(r)
                for r in conn.execute(
                    f"SELECT * FROM branches WHERE id IN ({placeholders}) ORDER BY id",
                    id_list,
                ).fetchall()
            ]
        else:
            rows = [dict(r) for r in conn.execute("SELECT * FROM branches ORDER BY id").fetchall()]

        comparison = []
        for b in rows:
            fb = conn.execute(
                "SELECT COUNT(*) AS count, AVG(rating) AS avg_rating FROM customer_feedback WHERE branch_id = ?",
                (b["id"],),
            ).fetchone()
            wait_penalty = min(45.0, b["avg_wait_minutes"] * 1.9)
            csat_bonus = b["satisfaction_score"] * 10.0
            util_balance = max(0.0, 25.0 - abs(b["utilization_pct"] - 72.0) * 0.6)
            efficiency = round(
                max(20.0, min(99.0, 30.0 + csat_bonus + util_balance - wait_penalty * 0.45)), 1
            )

            comparison.append(
                {
                    **b,
                    "efficiency_score": efficiency,
                    "feedback_count": fb["count"] or 0,
                    "avg_rating": round(float(fb["avg_rating"] or b["satisfaction_score"]), 2),
                    "customers_per_staff": round(b["today_customers"] / max(1, b["active_staff"]), 1),
                }
            )
    return {"simulated_data": True, "branches": comparison}


@router.get("/recommendations")
def list_all_branch_recommendations():
    with db_session() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ar.*, b.name AS branch_name, b.code AS branch_code
                FROM ai_recommendations ar
                JOIN branches b ON b.id = ar.branch_id
                ORDER BY CASE ar.status WHEN 'Pending' THEN 0 ELSE 1 END, ar.confidence DESC
                """
            ).fetchall()
        ]
    return {"simulated_data": True, "recommendations": rows}


@router.get("/{branch_id}")
def get_branch(branch_id: int):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        branch = dict(row)
        staff = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM staff_availability WHERE branch_id = ? ORDER BY is_active DESC, id",
                (branch_id,),
            ).fetchall()
        ]
        appointments = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM appointments WHERE branch_id = ? ORDER BY scheduled_time",
                (branch_id,),
            ).fetchall()
        ]
        recent_visits = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM customer_visits WHERE branch_id = ? ORDER BY visited_at DESC LIMIT 15",
                (branch_id,),
            ).fetchall()
        ]
    return {
        "simulated_data": True,
        "branch": branch,
        "hourly_forecast": ml_engine.predict_hourly_today(branch_id=branch_id),
        "staff_availability": staff,
        "appointments": appointments,
        "recent_visits": recent_visits,
    }


@router.patch("/{branch_id}")
def update_branch(branch_id: int, payload: UpdateBranchRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        b = dict(row)

        new_staff = payload.active_staff if payload.active_staff is not None else b["active_staff"]
        staff_delta = new_staff - b["active_staff"]
        if staff_delta != 0:
            apply_staff_delta_to_availability(conn, branch_id, staff_delta)

        new_counters = (
            min(b["total_counters"], payload.active_counters)
            if payload.active_counters is not None
            else min(b["total_counters"], max(1, new_staff))
        )
        new_rec_staff = (
            payload.recommended_staff
            if payload.recommended_staff is not None
            else b["recommended_staff"]
        )
        new_tier = payload.tier if payload.tier is not None else b["tier"]

        staff_ratio = b["active_staff"] / max(1, new_staff)
        new_wait = round(max(2.8, min(28.0, b["avg_wait_minutes"] * staff_ratio)), 1)
        new_util = round(max(30.0, min(98.0, b["utilization_pct"] * staff_ratio)), 1)
        new_status = recompute_branch_status(new_wait, new_util)

        conn.execute(
            """
            UPDATE branches
            SET active_counters = ?, active_staff = ?, recommended_staff = ?, tier = ?,
                avg_wait_minutes = ?, utilization_pct = ?, status = ?
            WHERE id = ?
            """,
            (new_counters, new_staff, new_rec_staff, new_tier, new_wait, new_util, new_status, branch_id),
        )
        updated = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone())
    return {"simulated_data": True, "branch": updated}


@router.post("/{branch_id}/simulate-load")
def simulate_branch_load(branch_id: int, payload: SimulateLoadRequest):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        b = dict(row)

        new_staff = max(2, min(b["total_counters"] + 4, b["active_staff"] + payload.staff_delta))
        actual_staff_delta = new_staff - b["active_staff"]
        if actual_staff_delta != 0:
            apply_staff_delta_to_availability(conn, branch_id, actual_staff_delta)

        # Keep queue_tokens and customer_visits consistent when surging customers
        if payload.surge_customers > 0:
            base_seq = conn.execute("SELECT COUNT(*) FROM queue_tokens").fetchone()[0] + 200
            now_iso = datetime.now().isoformat()
            for idx in range(payload.surge_customers):
                token_num = f"{b['code'].split('-')[1]}-{base_seq + idx + 1}"
                conn.execute(
                    """
                    INSERT INTO queue_tokens (
                        token_number, branch_id, customer_name, service_type, priority,
                        wait_minutes, estimated_service_minutes, counter_assigned, status, created_at
                    ) VALUES (?, ?, ?, 'Cash Deposit & Withdrawal', 'Standard', ?, ?, NULL, 'Waiting', ?)
                    """,
                    (
                        token_num,
                        branch_id,
                        f"Walk-in Guest {idx + 1}",
                        int(round(b["avg_wait_minutes"] + 2)),
                        int(round(b["avg_service_minutes"])),
                        now_iso,
                    ),
                )
                conn.execute(
                    """
                    INSERT INTO customer_visits (
                        branch_id, customer_name, service_type, visit_channel,
                        wait_minutes, service_duration_minutes, visited_at
                    ) VALUES (?, ?, 'Cash Deposit & Withdrawal', 'Walk-in', ?, ?, ?)
                    """,
                    (
                        branch_id,
                        f"Walk-in Guest {idx + 1}",
                        round(b["avg_wait_minutes"] + 2.0, 1),
                        b["avg_service_minutes"],
                        (datetime.now() + timedelta(seconds=idx)).isoformat(),
                    ),
                )
        elif payload.surge_customers < 0:
            waiting_rows = conn.execute(
                "SELECT id FROM queue_tokens WHERE branch_id = ? AND status = 'Waiting' ORDER BY id DESC LIMIT ?",
                (branch_id, abs(payload.surge_customers)),
            ).fetchall()
            for r in waiting_rows:
                conn.execute(
                    "UPDATE queue_tokens SET status = 'Completed', counter_assigned = 'Counter 1' WHERE id = ?",
                    (r["id"],),
                )

        new_counters = max(2, min(b["total_counters"], new_staff))
        waiting_count = conn.execute(
            "SELECT COUNT(*) FROM queue_tokens WHERE branch_id = ? AND status = 'Waiting'",
            (branch_id,),
        ).fetchone()[0]

        estimated_arrivals = max(8, int(waiting_count * 1.6 + 10))
        new_wait = ml_engine.predict_wait_for_branch(
            arrivals=estimated_arrivals,
            staff_on_duty=new_staff,
            total_counters=b["total_counters"],
            hour=datetime.now().hour if 9 <= datetime.now().hour <= 17 else 12,
            tier=b["tier"],
        )
        queue_pressure = waiting_count / max(1, new_staff * 1.4)
        blended_wait = round(max(2.5, new_wait * 0.5 + queue_pressure * 8.2), 1)
        new_util = round(min(99.0, max(30.0, (waiting_count * 3.8 + 26) / max(1, new_staff) * 4.5)), 1)
        new_status = recompute_branch_status(blended_wait, new_util)

        conn.execute(
            """
            UPDATE branches
            SET active_counters = ?, avg_wait_minutes = ?, utilization_pct = ?, status = ?
            WHERE id = ?
            """,
            (new_counters, blended_wait, new_util, new_status, branch_id),
        )
        sync_branch_queue_and_visits(conn, branch_id)
        updated = dict(conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone())

    return {
        "simulated_data": True,
        "message": f"Simulated load update applied to {updated['name']}",
        "branch": updated,
    }


@router.get("/{branch_id}/recommendations")
def get_branch_recommendations(branch_id: int):
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ar.*, b.name AS branch_name, b.code AS branch_code
                FROM ai_recommendations ar
                JOIN branches b ON b.id = ar.branch_id
                WHERE ar.branch_id = ?
                ORDER BY CASE ar.status WHEN 'Pending' THEN 0 ELSE 1 END, ar.confidence DESC
                """,
                (branch_id,),
            ).fetchall()
        ]
    return {"simulated_data": True, "branch_id": branch_id, "recommendations": rows}


@router.get("/{branch_id}/visits")
def get_branch_visits(branch_id: int, limit: int = Query(default=30, ge=1, le=200)):
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM customer_visits WHERE branch_id = ? ORDER BY visited_at DESC LIMIT ?",
                (branch_id, limit),
            ).fetchall()
        ]
    return {"simulated_data": True, "branch_id": branch_id, "visits": rows}


@router.get("/{branch_id}/appointments")
def get_branch_appointments(branch_id: int):
    with db_session() as conn:
        exists = conn.execute("SELECT id FROM branches WHERE id = ?", (branch_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail=f"Branch {branch_id} not found")
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM appointments WHERE branch_id = ? ORDER BY scheduled_time",
                (branch_id,),
            ).fetchall()
        ]
    return {"simulated_data": True, "branch_id": branch_id, "appointments": rows}
