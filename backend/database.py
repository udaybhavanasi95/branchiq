import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(__file__).parent / "branchiq.db"


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS branches (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                code TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                region TEXT NOT NULL,
                city TEXT NOT NULL,
                tier TEXT NOT NULL,
                total_counters INTEGER NOT NULL,
                active_counters INTEGER NOT NULL,
                active_staff INTEGER NOT NULL,
                recommended_staff INTEGER NOT NULL,
                current_queue INTEGER NOT NULL,
                today_customers INTEGER NOT NULL,
                avg_wait_minutes REAL NOT NULL,
                avg_service_minutes REAL NOT NULL,
                utilization_pct REAL NOT NULL,
                satisfaction_score REAL NOT NULL,
                status TEXT NOT NULL,
                is_simulated INTEGER NOT NULL DEFAULT 1
            );

            CREATE TABLE IF NOT EXISTS traffic_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                timestamp TEXT NOT NULL,
                date_str TEXT NOT NULL,
                hour INTEGER NOT NULL,
                day_of_week INTEGER NOT NULL,
                is_weekend INTEGER NOT NULL,
                is_payday INTEGER NOT NULL,
                customer_arrivals INTEGER NOT NULL,
                wait_minutes REAL NOT NULL,
                staff_on_duty INTEGER NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS customer_visits (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                customer_name TEXT NOT NULL,
                service_type TEXT NOT NULL,
                visit_channel TEXT NOT NULL,
                wait_minutes REAL NOT NULL,
                service_duration_minutes REAL NOT NULL,
                visited_at TEXT NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS queue_tokens (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                token_number TEXT UNIQUE NOT NULL,
                branch_id INTEGER NOT NULL,
                customer_name TEXT NOT NULL,
                service_type TEXT NOT NULL,
                priority TEXT NOT NULL,
                wait_minutes INTEGER NOT NULL,
                estimated_service_minutes INTEGER NOT NULL,
                counter_assigned TEXT,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS staff_availability (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                staff_name TEXT NOT NULL,
                role TEXT NOT NULL,
                shift_window TEXT NOT NULL,
                counter_number TEXT,
                availability_status TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS staff_allocations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                role TEXT NOT NULL,
                current_count INTEGER NOT NULL,
                recommended_count INTEGER NOT NULL,
                delta INTEGER NOT NULL,
                projected_wait_reduction_pct REAL NOT NULL,
                reason TEXT NOT NULL,
                priority TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'Pending',
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS customer_feedback (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                customer_name TEXT NOT NULL,
                service_type TEXT NOT NULL,
                rating INTEGER NOT NULL,
                sentiment TEXT NOT NULL,
                sentiment_score REAL NOT NULL,
                topic TEXT NOT NULL,
                comment TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS appointments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                appointment_code TEXT UNIQUE NOT NULL,
                branch_id INTEGER NOT NULL,
                customer_name TEXT NOT NULL,
                service_type TEXT NOT NULL,
                scheduled_time TEXT NOT NULL,
                advisor_name TEXT NOT NULL,
                status TEXT NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS ai_recommendations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                impact_summary TEXT NOT NULL,
                confidence INTEGER NOT NULL,
                urgency TEXT NOT NULL,
                staff_delta INTEGER NOT NULL DEFAULT 0,
                wait_reduction_minutes REAL NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'Pending',
                created_at TEXT NOT NULL,
                FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS real_dataset_registry (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_name TEXT UNIQUE NOT NULL,
                mapped_module TEXT NOT NULL,
                raw_records INTEGER NOT NULL,
                imported_records INTEGER NOT NULL,
                duplicates_removed INTEGER NOT NULL,
                invalid_removed INTEGER NOT NULL,
                notes TEXT NOT NULL,
                imported_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_branches_directory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                institution_name TEXT NOT NULL,
                main_office INTEGER NOT NULL,
                branch_name TEXT NOT NULL,
                branch_number INTEGER NOT NULL,
                established_date TEXT,
                city TEXT NOT NULL,
                county TEXT NOT NULL,
                state TEXT NOT NULL,
                zipcode INTEGER NOT NULL,
                deposits_2015 REAL NOT NULL,
                deposits_2016 INTEGER NOT NULL,
                yoy_growth_pct REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_transaction_hourly (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tx_date TEXT NOT NULL,
                hour INTEGER NOT NULL,
                day_of_week INTEGER NOT NULL,
                is_weekend INTEGER NOT NULL,
                day_of_month INTEGER NOT NULL,
                month INTEGER NOT NULL,
                tx_count INTEGER NOT NULL,
                total_amount_inr REAL NOT NULL,
                avg_amount_inr REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_transaction_locations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                location TEXT UNIQUE NOT NULL,
                tx_count INTEGER NOT NULL,
                total_amount_inr REAL NOT NULL,
                avg_balance_inr REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_queue_records (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                arrival_time TEXT NOT NULL,
                start_time TEXT NOT NULL,
                finish_time TEXT NOT NULL,
                arrival_hour INTEGER NOT NULL,
                arrival_minute INTEGER NOT NULL,
                wait_time REAL NOT NULL,
                queue_length INTEGER NOT NULL,
                service_duration_min REAL NOT NULL,
                sla_breached INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_bank_reviews (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                reviewer_anon_id TEXT NOT NULL,
                review_date TEXT NOT NULL,
                city TEXT NOT NULL,
                bank_name TEXT NOT NULL,
                rating REAL NOT NULL,
                review_title TEXT NOT NULL,
                review_text TEXT NOT NULL,
                rating_label TEXT NOT NULL,
                sentiment TEXT NOT NULL,
                sentiment_score REAL NOT NULL,
                useful_count INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_hr_workforce (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                emp_anon_id TEXT UNIQUE NOT NULL,
                age INTEGER NOT NULL,
                age_group TEXT NOT NULL,
                department TEXT NOT NULL,
                job_role TEXT NOT NULL,
                attrition TEXT NOT NULL,
                overtime TEXT NOT NULL,
                monthly_income INTEGER NOT NULL,
                job_satisfaction INTEGER NOT NULL,
                work_life_balance INTEGER NOT NULL,
                environment_satisfaction INTEGER NOT NULL,
                performance_rating INTEGER NOT NULL,
                years_at_company INTEGER NOT NULL,
                years_with_curr_manager REAL NOT NULL,
                distance_from_home INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_employee_attendance (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                work_date TEXT NOT NULL,
                login_time TEXT NOT NULL,
                logout_time TEXT NOT NULL,
                total_hours_str TEXT NOT NULL,
                worked_hours REAL NOT NULL,
                login_hour INTEGER,
                is_holiday_weekend INTEGER NOT NULL,
                is_overtime INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS real_marketing_summary (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                total_records INTEGER NOT NULL,
                deposit_yes_count INTEGER NOT NULL,
                deposit_rate_pct REAL NOT NULL,
                housing_loan_count INTEGER NOT NULL,
                personal_loan_count INTEGER NOT NULL,
                avg_balance REAL NOT NULL,
                avg_age REAL NOT NULL
            );
            """
        )
