import sqlite3


def recompute_branch_status(wait_minutes: float, utilization_pct: float) -> str:
    if wait_minutes >= 14.0 or utilization_pct >= 88.0:
        return "Overloaded"
    if wait_minutes >= 9.0 or utilization_pct >= 75.0:
        return "Busy"
    return "Optimal"


def sync_branch_queue_and_visits(conn: sqlite3.Connection, branch_id: int) -> None:
    waiting_count = conn.execute(
        "SELECT COUNT(*) FROM queue_tokens WHERE branch_id = ? AND status = 'Waiting'",
        (branch_id,),
    ).fetchone()[0]
    today_visits = conn.execute(
        "SELECT COUNT(*) FROM customer_visits WHERE branch_id = ?",
        (branch_id,),
    ).fetchone()[0]
    active_staff = conn.execute(
        "SELECT COUNT(*) FROM staff_availability WHERE branch_id = ? AND is_active = 1",
        (branch_id,),
    ).fetchone()[0]
    conn.execute(
        """
        UPDATE branches
        SET current_queue = ?,
            today_customers = CASE WHEN ? > 0 THEN ? ELSE today_customers END,
            active_staff = CASE WHEN ? > 0 THEN ? ELSE active_staff END
        WHERE id = ?
        """,
        (waiting_count, today_visits, today_visits, active_staff, active_staff, branch_id),
    )


def apply_staff_delta_to_availability(
    conn: sqlite3.Connection, branch_id: int, delta: int, role_hint: str = "Senior Teller"
) -> None:
    if delta > 0:
        # Activate standby/break staff first, then provision float staff if needed
        standby_rows = conn.execute(
            """
            SELECT id FROM staff_availability
            WHERE branch_id = ? AND is_active = 0
            ORDER BY id LIMIT ?
            """,
            (branch_id, delta),
        ).fetchall()
        activated = 0
        for idx, r in enumerate(standby_rows):
            conn.execute(
                """
                UPDATE staff_availability
                SET is_active = 1, availability_status = 'Available', counter_number = ?
                WHERE id = ?
                """,
                (f"Float Counter {idx + 1}", r["id"]),
            )
            activated += 1
        for i in range(delta - activated):
            conn.execute(
                """
                INSERT INTO staff_availability (
                    branch_id, staff_name, role, shift_window, counter_number, availability_status, is_active
                ) VALUES (?, ?, ?, '10:00-18:00', ?, 'Available', 1)
                """,
                (branch_id, f"Float Specialist {i + 1}", role_hint, f"Float Desk {i + 1}"),
            )
    elif delta < 0:
        active_rows = conn.execute(
            """
            SELECT id FROM staff_availability
            WHERE branch_id = ? AND is_active = 1
            ORDER BY id DESC LIMIT ?
            """,
            (branch_id, abs(delta)),
        ).fetchall()
        for r in active_rows:
            conn.execute(
                """
                UPDATE staff_availability
                SET is_active = 0, availability_status = 'On Break', counter_number = NULL
                WHERE id = ?
                """,
                (r["id"],),
            )
