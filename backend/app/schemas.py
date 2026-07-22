"""Modelli Pydantic v2 di richiesta/risposta."""
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


# ---------------------------------------------------------------------------
# Ricerca / paginazione
# ---------------------------------------------------------------------------
class SortBy(BaseModel):
    property: str | None = None
    direction: str | None = None


class SearchQuery(BaseModel):
    """Query di ricerca generica inviata dal FE (campi extra ammessi)."""
    model_config = ConfigDict(extra="allow")

    startIndex: int = 0
    limit: int = 20
    sortBy: list[SortBy] = Field(default_factory=list)


class SearchResult(BaseModel):
    """Forma standard di risposta delle ricerche."""
    items: list[Any]
    totalItemsNum: int
    pageStartIndex: int
    pageSize: int


# ---------------------------------------------------------------------------
# Task
# ---------------------------------------------------------------------------
class TaskVariable(BaseModel):
    varName: str
    varValue: Any


class TaskOut(BaseModel):
    taskId: str
    taskName: str
    typeOf: list[str]
    taskVariables: list[TaskVariable]
    taskCandidateUsers: list[str]
    taskGroupUsers: list[str]
    processKey: str
    processId: str
    instanceId: str
    status: str
    assignee: str | None
    duration: int  # secondi da created
    created: int  # epoch secondi


class CompleteTaskBody(BaseModel):
    taskId: str
    taskVariables: dict[str, Any] = Field(default_factory=dict)


class CandidatesCount(BaseModel):
    userItems: int
    siteItems: int
    roleItems: int
    totalItems: int


# ---------------------------------------------------------------------------
# Process
# ---------------------------------------------------------------------------
class ProcessOut(BaseModel):
    processId: str
    processKey: str
    processName: str
    version: int
    status: str


class ProcessHistoryOut(BaseModel):
    processId: str
    instanceId: str
    processKey: str
    processName: str
    status: str
    startTime: int
    endTime: int | None
    duration: int


class ProcessVariableOut(BaseModel):
    varName: str
    varValue: Any
    type: str
    instanceId: str


class StartProcessBody(BaseModel):
    model_config = ConfigDict(extra="allow")

    processKey: str
    startVariables: dict[str, Any] = Field(default_factory=dict)
    encounterId: str | None = None


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------
class UserSearchQuery(BaseModel):
    model_config = ConfigDict(extra="allow")

    startIndex: int = 0
    limit: int = 20
    userUsernameLike: str | None = None
    sortBy: list[SortBy] = Field(default_factory=list)


class UserOut(BaseModel):
    username: str
    displayName: str
    firstName: str
    lastName: str


class UserSearchResult(BaseModel):
    items: list[UserOut]
    totalItemsNum: int


# ---------------------------------------------------------------------------
# Registration
# ---------------------------------------------------------------------------
class ListenerOut(BaseModel):
    name: str
    className: str
    event: str


class MicroserviceOut(BaseModel):
    system: str
    component: str
    name: str
    path: str


# ---------------------------------------------------------------------------
# ADT / EMR
# ---------------------------------------------------------------------------
class PatientOut(BaseModel):
    patientId: str
    patientCentralCode: str
    name: str
    surname: str
    birthDate: str
    status: str


class PatientListResult(BaseModel):
    items: list[PatientOut]


class EncounterOut(BaseModel):
    encounterId: str
    encounterCentralCode: str
    patientCentralCode: str
