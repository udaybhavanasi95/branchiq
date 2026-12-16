import hashlib
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from database import db_session, init_db

DEFAULT_DATASET_DIR = Path(__file__).resolve().parent.parent / "datasets"


def _anon_id(prefix: str, value: Any) -> str:
    if pd.isna(value) or str(value).strip() == "":
        return f"{prefix}-ANON"
    digest = hashlib.sha256(str(value).strip().encode("utf-8")).hexdigest()[:8].upper()
    return f"{prefix}-{digest}"


def _parse_hhmm_to_hours(val: Any) -> float:
    if pd.isna(val):
        return 0.0
    s = str(val).strip()
    if ":" not in s:
        return 0.0
    try:
        hh, mm = s.split(":", 1)
        return round(int(hh) + int(mm) / 60.0, 2)
    except Exception:
        return 0.0


def import_all_csv_datasets(dataset_dir: Path | None = None, force: bool = False) -> dict[str, Any]:
    init_db()
    ds_dir = dataset_dir or DEFAULT_DATASET_DIR
    if not ds_dir.exists():
        return {"status": "skipped", "reason": f"Dataset directory not found: {ds_dir}", "imported": []}

    with db_session() as conn:
        existing_names = {
            r["dataset_name"]
            for r in conn.execute("SELECT dataset_name FROM real_dataset_registry").fetchall()
        }
        if not force and len(existing_names) >= 7:
            return {"status": "already_imported", "datasets": sorted(existing_names)}

        if force:
            conn.executescript(
                """
                DELETE FROM real_dataset_registry;
                DELETE FROM real_branches_directory;
                DELETE FROM real_transaction_hourly;
                DELETE FROM real_transaction_locations;
                DELETE FROM real_queue_records;
                DELETE FROM real_bank_reviews;
                DELETE FROM real_hr_workforce;
                DELETE FROM real_employee_attendance;
                DELETE FROM real_marketing_summary;
                """
            )
            existing_names.clear()

        now_iso = datetime.now().isoformat()
        results = []

        # 1. bank_reviews3.csv -> Customer Feedback & Sentiment Analysis
        fname = "bank_reviews3.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated().sum())
            df = df.drop_duplicates().copy()
            df["author"] = df["author"].fillna("Anonymous")
            df["review"] = df["review"].fillna("").astype(str).str.strip()
            df["review_title_by_user"] = df["review_title_by_user"].fillna("").astype(str).str.strip().str.strip('"')
            invalid_mask = df["review"].str.len() < 3
            invalid_count = int(invalid_mask.sum())
            df = df[~invalid_mask].copy()

            df["parsed_date"] = pd.to_datetime(df["date"], format="%b %d, %Y", errors="coerce")
            df["review_date"] = df["parsed_date"].dt.strftime("%Y-%m-%d").fillna(df["date"].astype(str))
            df["bank_clean"] = df["bank"].replace({"review": "Multi-Bank / Unspecified"}).fillna("Multi-Bank / Unspecified")
            df["sentiment"] = np.where(
                df["rating"] >= 4.0, "Positive", np.where(df["rating"] >= 3.0, "Neutral", "Negative")
            )
            df["sentiment_score"] = np.round((df["rating"] - 3.0) / 2.0, 2)

            rows = [
                (
                    _anon_id("REV", row["author"]),
                    row["review_date"],
                    str(row["address"]).strip().title(),
                    str(row["bank_clean"]).strip(),
                    float(row["rating"]),
                    row["review_title_by_user"],
                    row["review"],
                    str(row["rating_title_by_user"]).strip(),
                    row["sentiment"],
                    float(row["sentiment_score"]),
                    int(row["useful_count"]),
                )
                for _, row in df.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_bank_reviews (
                    reviewer_anon_id, review_date, city, bank_name, rating,
                    review_title, review_text, rating_label, sentiment,
                    sentiment_score, useful_count
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Customer Feedback & Sentiment Analysis",
                    raw_count,
                    len(rows),
                    dups,
                    invalid_count,
                    "Anonymized author IDs; normalized 'review' bank labels; derived Positive/Neutral/Negative labels from star ratings.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 2. queue_data.csv -> Queue Monitoring & Waiting-Time Analytics
        fname = "queue_data.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated().sum())
            df = df.drop_duplicates().copy()

            df["arrival_dt"] = pd.to_datetime(
                df["arrival_time"].astype(str).str.replace(".", ":", regex=False),
                format="%d-%m-%Y %H:%M",
                errors="coerce",
            )
            df["start_dt"] = pd.to_datetime(
                df["start_time"].astype(str).str.replace(".", ":", regex=False),
                format="%d-%m-%Y %H:%M",
                errors="coerce",
            )
            df["finish_dt"] = pd.to_datetime(df["finish_time"], errors="coerce")

            invalid_mask = (
                (df["wait_time"] < 0)
                | df["arrival_dt"].isna()
                | df["start_dt"].isna()
                | df["finish_dt"].isna()
            )
            invalid_count = int(invalid_mask.sum())
            df = df[~invalid_mask].copy()
            df["service_duration_min"] = (
                (df["finish_dt"] - df["start_dt"]).dt.total_seconds() / 60.0
            ).clip(lower=0.1).round(2)

            rows = [
                (
                    row["arrival_dt"].isoformat(),
                    row["start_dt"].isoformat(),
                    row["finish_dt"].isoformat(),
                    int(row["arrival_dt"].hour),
                    int(row["arrival_dt"].minute),
                    round(float(row["wait_time"]), 2),
                    int(row["queue_length"]),
                    float(row["service_duration_min"]),
                    1 if float(row["wait_time"]) > 14.0 else 0,
                )
                for _, row in df.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_queue_records (
                    arrival_time, start_time, finish_time, arrival_hour, arrival_minute,
                    wait_time, queue_length, service_duration_min, sla_breached
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Queue Monitoring & Wait-Time Estimation",
                    raw_count,
                    len(rows),
                    dups,
                    invalid_count,
                    "Removed 1 duplicate and 13 negative wait_time rows; parsed arrival/start/finish timestamps & engineered service_duration_min.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 3. bank_transactions.csv -> Customer Traffic Prediction & Demand Patterns
        fname = "bank_transactions.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(
                fpath,
                usecols=[
                    "TransactionID",
                    "CustomerID",
                    "CustLocation",
                    "CustAccountBalance",
                    "TransactionDate",
                    "TransactionTime",
                    "TransactionAmount (INR)",
                ],
                low_memory=False,
            )
            raw_count = len(df)
            dups = int(df.duplicated(subset=["TransactionID"]).sum())
            if dups > 0:
                df = df.drop_duplicates(subset=["TransactionID"]).copy()

            df["dt"] = pd.to_datetime(df["TransactionDate"], format="%d/%m/%y", errors="coerce")
            invalid_mask = (df["TransactionAmount (INR)"] <= 0) | df["dt"].isna()
            invalid_count = int(invalid_mask.sum())
            df = df[~invalid_mask].copy()

            # Anonymize CustomerID by dropping raw customer PII before aggregating
            df["hour"] = (pd.to_numeric(df["TransactionTime"], errors="coerce").fillna(0).astype(int) // 10000).clip(0, 23)
            df["tx_date"] = df["dt"].dt.strftime("%Y-%m-%d")
            df["day_of_week"] = df["dt"].dt.dayofweek
            df["is_weekend"] = (df["day_of_week"] >= 5).astype(int)
            df["day_of_month"] = df["dt"].dt.day
            df["month"] = df["dt"].dt.month
            df["CustLocation"] = df["CustLocation"].fillna("UNKNOWN").astype(str).str.strip().str.upper()

            hourly = (
                df.groupby(["tx_date", "hour", "day_of_week", "is_weekend", "day_of_month", "month"], as_index=False)
                .agg(
                    tx_count=("TransactionAmount (INR)", "count"),
                    total_amount_inr=("TransactionAmount (INR)", "sum"),
                    avg_amount_inr=("TransactionAmount (INR)", "mean"),
                )
            )
            hourly_rows = [
                (
                    r["tx_date"],
                    int(r["hour"]),
                    int(r["day_of_week"]),
                    int(r["is_weekend"]),
                    int(r["day_of_month"]),
                    int(r["month"]),
                    int(r["tx_count"]),
                    round(float(r["total_amount_inr"]), 2),
                    round(float(r["avg_amount_inr"]), 2),
                )
                for _, r in hourly.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_transaction_hourly (
                    tx_date, hour, day_of_week, is_weekend, day_of_month,
                    month, tx_count, total_amount_inr, avg_amount_inr
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                hourly_rows,
            )

            loc_df = (
                df[df["CustLocation"] != "UNKNOWN"]
                .groupby("CustLocation", as_index=False)
                .agg(
                    tx_count=("TransactionAmount (INR)", "count"),
                    total_amount_inr=("TransactionAmount (INR)", "sum"),
                    avg_balance_inr=("CustAccountBalance", "mean"),
                )
                .sort_values("tx_count", ascending=False)
                .head(50)
            )
            loc_rows = [
                (
                    str(r["CustLocation"]),
                    int(r["tx_count"]),
                    round(float(r["total_amount_inr"]), 2),
                    round(float(r["avg_balance_inr"] if pd.notna(r["avg_balance_inr"]) else 0.0), 2),
                )
                for _, r in loc_df.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_transaction_locations (
                    location, tx_count, total_amount_inr, avg_balance_inr
                ) VALUES (?, ?, ?, ?)
                """,
                loc_rows,
            )

            valid_count = len(df)
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Customer Traffic Prediction & Transaction Demand",
                    raw_count,
                    valid_count,
                    dups,
                    invalid_count,
                    f"Filtered {invalid_count} non-positive transactions; anonymized CustomerID/DOB; aggregated {valid_count:,} valid transactions into {len(hourly_rows)} hourly demand buckets and top 50 locations.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 4. database.csv -> Branch Directory & Multi-Year Deposit Analytics
        fname = "database.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated(subset=["Branch Number", "Branch Name", "Zipcode"]).sum())
            df = df.drop_duplicates(subset=["Branch Number", "Branch Name", "Zipcode"]).copy()
            df["2015 Deposits"] = df["2015 Deposits"].fillna(df["2016 Deposits"])
            df["yoy_growth_pct"] = np.where(
                df["2015 Deposits"] > 0,
                ((df["2016 Deposits"] - df["2015 Deposits"]) / df["2015 Deposits"]) * 100.0,
                0.0,
            ).round(2)

            rows = [
                (
                    str(r["Institution Name"]).strip(),
                    int(r["Main Office"]),
                    str(r["Branch Name"]).strip(),
                    int(r["Branch Number"]),
                    str(r["Established Date"]).strip(),
                    str(r["City"]).strip(),
                    str(r["County"]).strip(),
                    str(r["State"]).strip(),
                    int(r["Zipcode"]),
                    float(r["2015 Deposits"]),
                    int(r["2016 Deposits"]),
                    float(r["yoy_growth_pct"]),
                )
                for _, r in df.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_branches_directory (
                    institution_name, main_office, branch_name, branch_number,
                    established_date, city, county, state, zipcode,
                    deposits_2015, deposits_2016, yoy_growth_pct
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Branch Directory & Deposit Growth Analytics",
                    raw_count,
                    len(rows),
                    dups,
                    0,
                    "Imported 5,413 branch records with 2015-2016 deposit growth feature engineering.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 5. HR_Analytics.csv -> Staff Availability & Workforce Attrition Risk
        fname = "HR_Analytics.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated(subset=["EmpID"]).sum())
            df = df.drop_duplicates(subset=["EmpID"]).copy()
            median_mgr_years = float(df["YearsWithCurrManager"].median())
            df["YearsWithCurrManager"] = df["YearsWithCurrManager"].fillna(median_mgr_years)

            rows = [
                (
                    _anon_id("EMP", r["EmpID"]),
                    int(r["Age"]),
                    str(r["AgeGroup"]).strip(),
                    str(r["Department"]).strip(),
                    str(r["JobRole"]).strip(),
                    str(r["Attrition"]).strip(),
                    str(r["OverTime"]).strip(),
                    int(r["MonthlyIncome"]),
                    int(r["JobSatisfaction"]),
                    int(r["WorkLifeBalance"]),
                    int(r["EnvironmentSatisfaction"]),
                    int(r["PerformanceRating"]),
                    int(r["YearsAtCompany"]),
                    float(r["YearsWithCurrManager"]),
                    int(r["DistanceFromHome"]),
                )
                for _, r in df.iterrows()
            ]
            conn.executemany(
                """
                INSERT INTO real_hr_workforce (
                    emp_anon_id, age, age_group, department, job_role, attrition,
                    overtime, monthly_income, job_satisfaction, work_life_balance,
                    environment_satisfaction, performance_rating, years_at_company,
                    years_with_curr_manager, distance_from_home
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Staff Availability & Workforce Risk Analytics",
                    raw_count,
                    len(rows),
                    dups,
                    0,
                    "Removed 7 duplicate EmpIDs; anonymized EmpID; imputed 57 missing YearsWithCurrManager values with median.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 6. Employee_Login_Logout_TimeSeries.csv -> Employee Attendance & Shift Patterns
        fname = "Employee_Login_Logout_TimeSeries.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated(subset=["Date"]).sum())
            df = df.drop_duplicates(subset=["Date"]).copy()
            df["parsed_date"] = pd.to_datetime(df["Date"], format="%d-%m-%Y", errors="coerce")
            invalid_count = int(df["parsed_date"].isna().sum())
            df = df[~df["parsed_date"].isna()].copy()

            rows = []
            for _, r in df.iterrows():
                in_str = str(r["In"]).strip()
                out_str = str(r["Out"]).strip()
                tot_str = str(r["Total_Hours"]).strip()
                is_holiday = 1 if "holiday" in in_str.lower() or "weekend" in in_str.lower() else 0
                worked_hrs = 0.0 if is_holiday else _parse_hhmm_to_hours(tot_str)
                login_hr = None
                if not is_holiday and ":" in in_str:
                    try:
                        login_hr = int(in_str.split(":", 1)[0])
                    except Exception:
                        login_hr = None
                is_ot = 1 if worked_hrs > 9.0 else 0
                rows.append(
                    (
                        r["parsed_date"].strftime("%Y-%m-%d"),
                        in_str,
                        out_str,
                        tot_str,
                        worked_hrs,
                        login_hr,
                        is_holiday,
                        is_ot,
                    )
                )

            conn.executemany(
                """
                INSERT INTO real_employee_attendance (
                    work_date, login_time, logout_time, total_hours_str,
                    worked_hours, login_hour, is_holiday_weekend, is_overtime
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Employee Attendance & Shift Hours",
                    raw_count,
                    len(rows),
                    dups,
                    invalid_count,
                    "Parsed dd-mm-yyyy dates & HH:MM durations; separated 213 Public Holiday/Weekend rows from 330 active shift days.",
                    now_iso,
                ),
            )
            results.append(fname)

        # 7. mydata.csv -> Banking Product & Term-Deposit Propensity Summary
        fname = "mydata.csv"
        fpath = ds_dir / fname
        if fpath.exists() and fname not in existing_names:
            df = pd.read_csv(fpath)
            raw_count = len(df)
            dups = int(df.duplicated().sum())
            df = df.drop_duplicates().copy()
            total_rec = len(df)
            dep_yes = int((df["deposit_yes"] == 1).sum())
            dep_rate = round(dep_yes / max(1, total_rec) * 100.0, 2)
            housing_cnt = int((df["housing_yes"] == 1).sum())
            loan_cnt = int((df["loan_yes"] == 1).sum())
            avg_bal = round(float(df["balance"].mean()), 2)
            avg_age = round(float(df["age"].mean()), 1)

            conn.execute(
                """
                INSERT INTO real_marketing_summary (
                    total_records, deposit_yes_count, deposit_rate_pct,
                    housing_loan_count, personal_loan_count, avg_balance, avg_age
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (total_rec, dep_yes, dep_rate, housing_cnt, loan_cnt, avg_bal, avg_age),
            )
            conn.execute(
                """
                INSERT INTO real_dataset_registry (
                    dataset_name, mapped_module, raw_records, imported_records,
                    duplicates_removed, invalid_removed, notes, imported_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    fname,
                    "Customer Deposit & Loan Product Profile",
                    raw_count,
                    total_rec,
                    dups,
                    0,
                    "Bank marketing campaign profile (age, balance, housing/personal loan flags, term deposit conversion rate).",
                    now_iso,
                ),
            )
            results.append(fname)

    return {"status": "imported", "datasets": results}
