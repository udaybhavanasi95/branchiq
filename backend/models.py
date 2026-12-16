from typing import Literal, Optional
from pydantic import BaseModel, Field


RegionType = Literal["Northeast", "West", "Midwest", "South"]
TierType = Literal["Flagship", "Urban", "Suburban", "Commercial"]
BranchStatusType = Literal["Optimal", "Busy", "Overloaded"]
PriorityType = Literal["Standard", "Priority", "Senior"]
QueueStatusType = Literal["Waiting", "Serving", "Completed"]
AppointmentStatusType = Literal["Scheduled", "Checked-In", "Completed", "Cancelled"]


class SimulateLoadRequest(BaseModel):
    surge_customers: int = Field(default=12, ge=-20, le=60)
    staff_delta: int = Field(default=0, ge=-5, le=8)


class NewBranchRequest(BaseModel):
    code: str = Field(min_length=3, max_length=16)
    name: str = Field(min_length=3, max_length=80)
    region: RegionType
    city: str = Field(min_length=2, max_length=60)
    tier: TierType
    total_counters: int = Field(default=8, ge=2, le=24)
    active_staff: int = Field(default=6, ge=1, le=24)


class UpdateBranchRequest(BaseModel):
    active_counters: Optional[int] = Field(default=None, ge=1, le=24)
    active_staff: Optional[int] = Field(default=None, ge=1, le=30)
    recommended_staff: Optional[int] = Field(default=None, ge=1, le=30)
    tier: Optional[TierType] = None


class NewTicketRequest(BaseModel):
    branch_id: int = Field(ge=1)
    customer_name: str = Field(min_length=2, max_length=80)
    service_type: str = Field(min_length=2, max_length=80)
    priority: PriorityType = "Standard"


class UpdateTicketRequest(BaseModel):
    status: QueueStatusType
    counter_assigned: Optional[str] = Field(default=None, max_length=40)


class RecommendationActionRequest(BaseModel):
    action: Literal["apply", "dismiss"]


class NewFeedbackRequest(BaseModel):
    branch_id: int = Field(ge=1)
    customer_name: str = Field(min_length=2, max_length=80)
    service_type: str = Field(min_length=2, max_length=80)
    rating: int = Field(ge=1, le=5)
    topic: str = Field(min_length=2, max_length=60)
    comment: str = Field(min_length=5, max_length=500)


class NewAppointmentRequest(BaseModel):
    branch_id: int = Field(ge=1)
    customer_name: str = Field(min_length=2, max_length=80)
    service_type: str = Field(min_length=2, max_length=80)
    scheduled_time: str = Field(min_length=5, max_length=40)
    advisor_name: str = Field(default="Assigned Branch Advisor", min_length=2, max_length=80)


class UpdateAppointmentRequest(BaseModel):
    status: AppointmentStatusType


class StaffAvailabilityUpdateRequest(BaseModel):
    availability_status: Literal["Available", "On Break", "Off Duty", "Float Standby"]
